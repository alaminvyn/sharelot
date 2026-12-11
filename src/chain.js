import { createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';
import { TransactionHashVariant, transactionResultNumberToName, executionResultNumberToName, transactionsStatusNumberToName } from 'genlayer-js/types';

export const contract = '0xD759A2C77bfD5307718dA9F86E27Bb5d0f99cc0b';
export const chain = studionet;
export const address = /^0x[0-9a-f]{40}$/i;
export const hashPattern = /^0x[0-9a-f]{64}$/i;
export const roundID = /^[a-z0-9][a-z0-9_-]{0,47}$/;
export const successHash = '0x2c69e699d492f0da8f16e8f64b69278b79eae6e11740037fc0842352a7c9642f';
export const failureHash = '0x56da6148d55536a867603e282d4009601e36e8916e8b434c3f4a6bc23eed9104';
export const txLink = hash => `${chain.blockExplorers.default.url.replace(/\/$/, '')}/tx/${hash}`;
const readClient = createClient({ chain });

export function bounded(promise, ms, message) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  })]).finally(() => clearTimeout(timer));
}

export async function readRound(id) {
  if (!roundID.test(id)) throw new Error('Enter a valid round ID.');
  const record = await bounded(readClient.readContract({
    address: contract, functionName: 'get_round', args: [id],
    transactionHashVariant: TransactionHashVariant.LATEST_FINAL,
  }), 15_000, 'Finalized read timed out.');
  if (!record?.inventory || !record?.requests || !Array.isArray(record.eligible) || !record.policy || !Object.hasOwn(record, 'result')) {
    throw new Error('Unexpected round data from Studionet.');
  }
  return record;
}

export const readTx = hash => bounded(readClient.getTransaction({ hash }), 15_000, 'Receipt lookup timed out.');
const name = (value, codes) => {
  if (value == null || value === '') return '';
  if (/^\d+$/.test(String(value))) return codes?.[String(value)] || '';
  return String(value).replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase();
};

export function outcome(tx) {
  const status = name(tx.statusName ?? tx.status_name ?? tx.status, transactionsStatusNumberToName);
  const consensus = name(tx.resultName ?? tx.result_name ?? tx.result, transactionResultNumberToName);
  const leader = tx.consensus_data?.leader_receipt;
  const last = Array.isArray(leader) ? leader.at(-1) : leader;
  const execution = name(tx.txExecutionResultName ?? tx.tx_execution_result_name ?? tx.txExecutionResult
    ?? tx.tx_execution_result ?? last?.execution_result, executionResultNumberToName);
  // Studio may describe a successful leader return as SUCCESS in its receipt.
  const returned = execution === 'FINISHED_WITH_RETURN' || execution === 'SUCCESS';
  const agreed = consensus === 'MAJORITY_AGREE' || consensus === 'AGREE';
  const final = status === 'FINALIZED';
  return {status, consensus, execution, final, agreed, returned,
    canceled: status === 'CANCELED' || status === 'CANCELLED'};
}

export async function coordinatorAddress() {
  const tx = await readTx(successHash);
  const receipt = outcome(tx);
  const sender = tx.sender ?? tx.from_address;
  const target = tx.recipient ?? tx.to_address;
  if (!receipt.final || !receipt.agreed || !receipt.returned || !address.test(sender)
    || target?.toLowerCase() !== contract.toLowerCase()) throw new Error('Coordinator proof unavailable.');
  return sender.toLowerCase();
}

export async function walletAccount(provider, expected) {
  const [accounts, chainId] = await Promise.all([
    provider.request({ method: 'eth_accounts' }),
    provider.request({ method: 'eth_chainId' }),
  ]);
  const account = accounts?.[0]?.toLowerCase();
  if (Number(chainId) !== chain.id) throw new Error('Switch your wallet to Hosted Studionet (61999).');
  if (!address.test(account) || (expected && account !== expected)) throw new Error('The active wallet account changed or disconnected.');
  return account;
}

const sameMap = (a, b) => Object.keys(a ?? {}).length === Object.keys(b ?? {}).length
  && Object.entries(b ?? {}).every(([k, v]) => a?.[k] === v);

export function committed(action, round) {
  const { method, args, sender } = action;
  if (method === 'open_round') {
    const [, lots, eligible, high, priority] = args;
    const list = JSON.parse(lots);
    return round.policy.high_priority === high && round.policy.priority === priority
      && round.eligible.length === eligible.length && eligible.every(a => round.eligible.includes(a))
      && Object.keys(round.inventory).length === list.length
      && list.every(({id, label, units}) => round.inventory[id]?.label === label && round.inventory[id]?.units === units);
  }
  if (method === 'submit_request') {
    const request = round.requests[sender];
    const demand = Object.fromEntries(JSON.parse(args[1]).map(({id, units}) => [id, units]));
    return request?.evidence === args[2] && sameMap(request.demand, demand);
  }
  if (method !== 'allocate' || !round.result) return false;
  const { allocations, unallocated } = round.result;
  const people = Object.keys(round.requests);
  if (!people.length || Object.keys(allocations ?? {}).length !== people.length) return false;
  if (!people.every(person => [0, 1, 2].includes(allocations[person]?.tier))) return false;
  const remaining = Object.fromEntries(Object.entries(round.inventory).map(([id, lot]) => [id, lot.units]));
  people.sort((a, b) => allocations[b].tier - allocations[a].tier || (a < b ? -1 : 1));
  for (const person of people) {
    const expected = {};
    for (const [id, demand] of Object.entries(round.requests[person].demand)) {
      if (!Object.hasOwn(remaining, id) || !Number.isInteger(demand) || demand < 1) return false;
      const units = Math.min(remaining[id], demand);
      remaining[id] -= units;
      if (units) expected[id] = units;
    }
    if (!sameMap(allocations[person].units, expected)) return false;
  }
  return sameMap(unallocated, remaining);
}

export async function submit(action, provider, { review, signing, capture, estimateMs = 90_000 }) {
  await walletAccount(provider, action.sender);
  let attempted = false;
  const guardedProvider = {request: async request => {
    if (request.method !== 'eth_sendTransaction') return provider.request(request);
    if (attempted) throw new Error('A wallet submission was already attempted.');
    await walletAccount(provider, action.sender);
    signing(); // Persist the unknown-broadcast state before opening the wallet.
    attempted = true;
    const hash = await provider.request(request);
    if (!hashPattern.test(hash)) throw new Error('Wallet returned no usable transaction hash.');
    capture(hash); // SDK can still be waiting on the envelope after this point.
    return hash;
  }};
  const client = createClient({ chain, account: action.sender, provider: guardedProvider });
  const call = {address: contract, functionName: action.method, args: action.args, leaderOnly: false};
  const fee = await bounded(client.estimateTransactionFeesForWrite({...call,
    transactionHashVariant: TransactionHashVariant.LATEST_FINAL,
  }), estimateMs, 'Fee estimation timed out before signing. No submission was requested.');
  if (!await review(fee.feeValue)) return;
  await walletAccount(provider, action.sender);
  return client.writeContract({...call, fees: {
    distribution: fee.distribution, feeValue: fee.feeValue, messageAllocations: fee.messageAllocations,
  }});
}
