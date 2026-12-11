import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abi, createFeesDistribution } from 'genlayer-js';
import { contract, readRound, outcome, committed, submit, coordinatorAddress, successHash } from '../../src/chain.js';

const a = '0x' + 'a'.repeat(40), b = '0x' + 'b'.repeat(40);
const state = {
  inventory: {rice: {units: 10, label: 'Rice'}}, eligible: [a,b],
  policy: {high_priority: 'Delivery canceled', priority: 'Public meals'},
  requests: {[a]: {evidence: 'Regular meals', demand: {rice: 8}}, [b]: {evidence: 'Delivery canceled', demand: {rice: 6}}},
  result: {allocations: {[a]: {tier: 1, units: {rice: 4}}, [b]: {tier: 2, units: {rice: 6}}}, unallocated: {rice: 0}},
};

function rpc(handler) {
  const prior = globalThis.fetch;
  globalThis.fetch = async (url, request) => {
    assert.equal(String(url), 'https://studio.genlayer.com/api');
    const {id, method, params} = JSON.parse(request.body);
    const result = await handler(method, params);
    return new Response(JSON.stringify({jsonrpc: '2.0', id, result}));
  };
  return () => {globalThis.fetch = prior;};
}
const encoded = '0x' + Buffer.from(abi.calldata.encode(state)).toString('hex');
const agreed = {status:'FINALIZED', result:'MAJORITY_AGREE', tx_execution_result:1, from_address:a, to_address:contract};

test('SDK requests latest-final state without a wallet and decodes contract calldata', async () => {
  const restore = rpc((method, [call]) => {
    assert.equal(method, 'gen_call');
    assert.equal(call.type, 'read');
    assert.equal(call.from, '0x' + '0'.repeat(40));
    assert.equal(call.to, contract);
    assert.equal(call.transaction_hash_variant, 'latest-final');
    return encoded;
  });
  try { assert.deepEqual(await readRound('monday'), state); }
  finally { restore(); }
});

test('Studio results keep execution, consensus and finality separate', () => {
  assert.deepEqual(outcome({...agreed, result:2}), {
    status:'FINALIZED', consensus:'MAJORITY_DISAGREE', execution:'FINISHED_WITH_RETURN',
    final:true, agreed:false, returned:true, canceled:false,
  });
  assert.equal(outcome({...agreed, status:'ACCEPTED'}).final, false);
  assert.equal(outcome({status:'FINALIZED', tx_execution_result:1}).agreed, false);
});

test('checks exact effects and rejects conserved allocations that violate priority', () => {
  assert.ok(committed({method:'allocate'}, state));
  const changed = structuredClone(state);
  changed.result.allocations[a].units.rice = 5;
  changed.result.allocations[b].units.rice = 5;
  assert.equal(committed({method:'allocate'}, changed), false);
  assert.ok(committed({method:'submit_request', sender:a, args:['monday','[{"id":"rice","units":8}]','Regular meals']},state));
  assert.equal(committed({method:'submit_request', sender:b, args:['monday','[{"id":"rice","units":8}]','Regular meals']},state),false);
  assert.ok(committed({method:'open_round', args:['monday','[{"id":"rice","label":"Rice","units":10}]',[b,a],'Delivery canceled','Public meals']},state));
});

test('coordinator proof requires a finalized agreed write to this contract', async () => {
  let receipt = {...agreed};
  const restore = rpc((method, [hash]) => {
    assert.match(method, /getTransaction/i);
    assert.equal(hash, successHash);
    return receipt;
  });
  try {
    assert.equal(await coordinatorAddress(), a);
    receipt = {...receipt, to_address:b};
    await assert.rejects(coordinatorAddress(), /proof unavailable/);
  } finally { restore(); }
});

const action = {sender:a, method:'allocate', args:['monday']};
const feePreset = JSON.parse(JSON.stringify(createFeesDistribution({}), (_, value) => typeof value === 'bigint' ? String(value) : value));
const reviewStub = async () => false;

test('SDK fee preflight targets finalized state and cancellation never calls the wallet to send', async () => {
  let estimate = 0;
  const restore = rpc((method, params) => {
    if (method === 'sim_getFeeConfig') return {enabled:false};
    assert.equal(method, 'sim_estimateTransactionFees');
    assert.equal(params[0].from, a);
    assert.equal(params[0].to, contract);
    assert.equal(params[0].transaction_hash_variant, 'latest-final');
    estimate++;
    return {recommendedPreset:{distribution:feePreset, feeValue:'0'}};
  });
  const provider = {request: async ({method}) => {
    if (method === 'eth_accounts') return [a];
    if (method === 'eth_chainId') return '0xf22f';
    assert.fail(method);
  }};
  try {
    await submit(action, provider, {review: reviewStub, signing: () => assert.fail(), capture: () => assert.fail()});
    assert.equal(estimate, 1);
  } finally { restore(); }
});

test('wallet chain mismatch fails before any RPC estimate', async () => {
  const restore = rpc(() => assert.fail());
  const provider = {request: async ({method}) => method === 'eth_accounts' ? [a] : '0x1'};
  try { await assert.rejects(submit(action, provider, {review:reviewStub}), /61999/); }
  finally { restore(); }
});

test('a stalled fee simulation times out before fee review or signing', async () => {
  const restore = rpc(async method => {
    if (method === 'sim_getFeeConfig') return {enabled:false};
    assert.equal(method, 'sim_estimateTransactionFees');
    await new Promise(resolve => setTimeout(resolve, 30));
    return {recommendedPreset:{distribution:feePreset, feeValue:'0'}};
  });
  const provider = {request: async ({method}) => {
    if (method === 'eth_accounts') return [a];
    if (method === 'eth_chainId') return '0xf22f';
    assert.fail(method);
  }};
  try {
    await assert.rejects(submit(action, provider, {
      estimateMs:5, review: () => assert.fail(), signing: () => assert.fail(), capture: () => assert.fail(),
    }), /before signing/);
  } finally { restore(); }
});

test('SDK hands a single encoded write to the wallet and captures its hash before envelope lookup', async () => {
  const marks = [];
  const methods = {
    sim_getFeeConfig:{enabled:false},
    sim_estimateTransactionFees:{recommendedPreset:{distribution:feePreset, feeValue:'0'}},
    eth_getTransactionCount:'0x0',
    eth_estimateGas:'0x30d40',
    eth_gasPrice:'0x1',
    eth_blockNumber:'0x1',
    eth_getTransactionReceipt:{status:'0x1',blockNumber:'0x1',transactionHash:successHash,logs:[]},
  };
  const restore = rpc(method => {
    if (method === 'eth_getTransactionReceipt' || method === 'eth_blockNumber') {
      assert.deepEqual(marks, ['review','persist','wallet','capture']);
    }
    assert.ok(Object.hasOwn(methods,method), method);
    return methods[method];
  });
  const provider = {request: async ({method, params}) => {
    if (method === 'eth_accounts') return [a];
    if (method === 'eth_chainId') return '0xf22f';
    if (method === 'eth_getTransactionCount') return '0x0';
    assert.equal(method, 'eth_sendTransaction');
    marks.push('wallet');
    assert.equal(params[0].from, a);
    assert.equal(params[0].chainId, '0xf22f');
    assert.match(params[0].data, /^0x[0-9a-f]+$/i);
    return successHash;
  }};
  try {
    assert.equal(await submit(action, provider, {
      review: async fee => { marks.push('review'); assert.equal(fee, 0n); return true; },
      signing: () => marks.push('persist'),
      capture: hash => {marks.push('capture'); assert.equal(hash, successHash);},
    }),successHash);
    assert.deepEqual(marks, ['review','persist','wallet','capture']);
  } finally { restore(); }
});
