import './style.css';
import { address, chain, contract, roundID, hashPattern, readRound, readTx, coordinatorAddress,
  outcome, committed, submit, successHash, failureHash, txLink } from './chain.js';

const el = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short = value => `${value.slice(0, 8)}…${value.slice(-4)}`;
const explorer = (hash, label = short(hash)) => `<a href="${txLink(hash)}" target="_blank" rel="noopener noreferrer">${escape(label)} ↗</a>`;
const key = `sharelot:${chain.id}:${contract.toLowerCase()}`;
const provider = window.ethereum;
const terminal = new Set(['confirmed', 'failed']);
const evidence = {
  inventory: {'rice-02': {label: 'Shelf-stable rice', units: 10}},
  eligible: ['A', 'B'],
  policy: { high_priority: 'Regular rice delivery canceled', priority: 'Regular public meal service' },
  requests: {A: {demand: {'rice-02': 8}}, B: {demand: {'rice-02': 6}}},
  result: {allocations: {
    A: {units: {'rice-02': 4}, tier: 1, reason: 'Priority clause matched'},
    B: {units: {'rice-02': 6}, tier: 2, reason: 'High priority clause matched'},
  }, unallocated: {'rice-02': 0}},
};

let activeRound = 'sharelot-demo-02', round = evidence, source = 'saved', view = 'lookup';
let account, chainId, coordinator, working = false, tracking = false, timer, lookupVersion = 0, storeError = false;
let records = loadRecords();
function loadRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(saved)) throw new Error();
    return saved;
  } catch {
    storeError = true;
    return [];
  }
}
function save(record) {
  const next = [record, ...loadRecords().filter(other => other.id !== record.id)];
  localStorage.setItem(key, JSON.stringify(next));
  records = next;
  renderActivity();
}
function remove(id) {
  const next = loadRecords().filter(record => record.id !== id);
  localStorage.setItem(key, JSON.stringify(next));
  records = next;
  renderActivity();
}
const blocked = id => loadRecords().some(record => record.round === id && !terminal.has(record.phase));
const role = () => account === coordinator && account ? 'Coordinator'
  : source === 'live' && round?.eligible.includes(account) ? 'Authorized recipient' : 'Observer';
const onNetwork = () => chainId === chain.id;

el('app').innerHTML = `
<header class="mast"><div class="wrap mast-inner">
  <a class="brand" href="./" aria-label="ShareLot home"><img src="/sharelot-mark.svg" alt=""><span>ShareLot<span class="brand-dot">.</span></span></a>
  <div class="mast-meta"><span class="network"><i></i> Hosted Studionet</span><button id="wallet" class="button wallet" type="button">Connect wallet <span>↗</span></button></div>
</div></header>
<main class="wrap">
  <section class="hero" aria-labelledby="title">
    <div><p class="eyebrow"><span></span> FOOD DISTRIBUTION / ALLOCATION DESK</p><h1 id="title">Surplus,<br><em>shared by need.</em></h1></div>
    <div class="hero-note"><span class="index">SL / 01</span><p>Give a surplus lot a clear destination. Partners register their needs, validators apply the policy, and every unit is accounted for.</p><div class="stamp">BUILT ON GENLAYER</div></div>
  </section>
  <div class="desk-head"><span>01 / ALLOCATION WORKSPACE</span><span id="role">WALLET FREE LOOKUP</span></div>
  <div class="desk">
    <section class="work" aria-label="Workspace controls">
      <nav id="tabs" aria-label="Workspace views">
        <button type="button" data-view="lookup" aria-pressed="true">Look up</button>
        <button type="button" data-view="open" aria-pressed="false">Open round</button>
        <button type="button" data-view="request" aria-pressed="false">Request</button>
        <button type="button" data-view="allocate" aria-pressed="false">Allocate</button>
      </nav>
      <div id="controls"></div>
      <p id="notice" class="notice" role="status"></p>
      <div class="workflow"><span>HOW IT WORKS</span><ol><li><b>01</b> Freeze inventory and policy.</li><li><b>02</b> Collect requests from eligible wallets.</li><li><b>03</b> Agree on tiers, then distribute units.</li></ol></div>
    </section>
    <section id="manifest" class="manifest" aria-label="Allocation manifest"></section>
  </div>
  <section class="lower" aria-label="Transaction proof and activity">
    <div class="proof">
      <p class="eyebrow"><span></span> 02 / RECEIPT ARCHIVE</p>
      <h2>Two runs. On the record.</h2>
      <p>Saved owner-verified evidence from Hosted Studionet.</p>
      <div class="proof-row"><div><strong>Allocation committed</strong><small>sharelot-demo-02 · 10 allocated / 0 left</small></div><div><span class="tag good">FINALIZED</span>${explorer(successHash)}</div></div>
      <div class="proof-row"><div><strong>Validators disagreed</strong><small>sharelot-demo-01 · leader returned, state unchanged</small></div><div><span class="tag bad">MAJORITY DISAGREE</span>${explorer(failureHash)}</div></div>
    </div>
    <div class="activity"><div class="activity-head"><div><p class="eyebrow"><span></span> 03 / TRANSACTION LOG</p><h2>Local activity</h2></div><button id="resume" class="text-button" type="button">Check status ↻</button></div><div id="activity"></div></div>
  </section>
  <footer><div><strong>ShareLot</strong><p>Requests are self-reported. Physical inventory and food delivery are not verified. Organization names in the saved example are illustrative.</p></div><div><span>HOSTED STUDIONET / 61999</span><code>${contract}</code></div></footer>
</main>
<dialog id="fee-dialog" aria-labelledby="fee-title"><form method="dialog"><p class="eyebrow"><span></span> WALLET REVIEW</p><h2 id="fee-title">Confirm fee estimate</h2><p id="fee"></p><p>Review the network and transaction in your wallet. If it shows a security warning, cancel and investigate before signing.</p><div><button class="secondary" value="cancel">Cancel</button><button class="button" value="sign">Open wallet ↗</button></div></form></dialog>`;

function manifest() {
  const live = source === 'live';
  const state = round;
  if (!state) {
    el('manifest').innerHTML = '<div class="manifest-empty"><p class="eyebrow">FINALIZED ROUND</p><h2>No round loaded</h2><p>Look up a round to see inventory, requests and allocations.</p></div>';
    return;
  }
  const lots = Object.entries(state.inventory);
  const entries = Object.entries(state.requests);
  const result = state.result;
  const labels = Object.fromEntries(state.eligible.map((id, i) => [id, live ? `Recipient ${String(i + 1).padStart(2, '0')}` : id === 'A' ? 'Tuesday Table' : 'Orchard Kitchen']));
  const total = lots.reduce((sum, [, lot]) => sum + lot.units, 0);
  const left = result && Object.values(result.unallocated).reduce((sum, units) => sum + units, 0);
  const allocated = result && total - left;
  const conserved = result && committed({method: 'allocate'}, state);
  const colors = ['#34644f','#c26439','#759383','#9c512f','#476f70','#9f614e','#7e6e40','#536a4c'];
  const strips = lots.map(([id, lot]) => {
    const segments = entries.map(([person], index) => [result?.allocations[person]?.units[id] || 0, colors[index], labels[person]]);
    return `<div class="lot">
      <div class="lot-head"><div><code>${escape(id)}</code> <strong>${escape(lot.label)}</strong></div><span>${lot.units} units</span></div>
      <div class="strip" role="img" aria-label="${escape(result ? [...segments.filter(([n]) => n).map(([n,,label]) => `${label}: ${n}`), `left over: ${result.unallocated[id]}`].join('; ') : `${lot.units} units awaiting allocation`)}">
      ${result ? segments.filter(([n]) => n > 0).map(([n,color]) => `<span style="--size:${100*n/lot.units}%;--ink:${color}">${n}</span>`).join('') : ''}
      </div><div class="tally"><span>0</span><span>${lot.units} UNITS</span></div></div>`;
  }).join('');
  el('manifest').innerHTML = `
  <div class="manifest-top"><div><p class="eyebrow">WAREHOUSE MANIFEST</p><h2>${escape(activeRound)}</h2></div>
  <span class="tag ${live ? 'good' : 'saved'}">${live ? 'LIVE FINALIZED READ' : 'SAVED EVIDENCE'}</span></div>
  ${live ? '' : '<p class="source-note">Owner-verified example · not a live read</p>'}
  <div class="metrics"><div><span>INVENTORY</span><b>${total}</b></div><div><span>ALLOCATED</span><b>${allocated ?? '—'}</b></div><div><span>LEFT OVER</span><b>${left ?? '—'}</b></div></div>
  <div class="manifest-body"><div class="subhead"><span>01 / SEMANTIC JUDGMENT</span><span>POLICY & TIERS</span></div>
  <details ${result ? '' : 'open'}><summary>Priority rules</summary><dl class="policy"><dt>Tier 2</dt><dd>${escape(state.policy.high_priority)}</dd><dt>Tier 1</dt><dd>${escape(state.policy.priority)}</dd><dt>Tier 0</dt><dd>No priority clause established.</dd></dl></details>
  <div class="requests">${entries.length ? entries.map(([id, request], index) => {
    const allocation = result?.allocations[id];
    return `<div class="request-line"><span class="lot-dot" style="--ink:${colors[index]}"></span><div><strong>${escape(labels[id])}</strong>
      <small>${live ? escape(short(id)) + ' · ' : 'Illustrative · '}${escape(allocation?.reason ?? 'Awaiting judgment')}</small></div>
      <span class="tier">${allocation ? `TIER ${allocation.tier}` : 'PENDING'}</span>
      <div class="request-qty">${Object.entries(request.demand).map(([lot, n]) => `<small>${escape(lot)} <strong>${result ? allocation?.units[lot] ?? 0 : '—'} / ${n}</strong></small>`).join('')}</div>
    </div>`;
  }).join('') : '<p class="muted">No finalized requests yet.</p>'}</div>
  <div class="subhead distribution"><span>02 / QUANTITY DISTRIBUTION</span><span>ALLOCATED / REQUESTED</span></div>
  ${strips}
  <div class="conservation">${result ? conserved ? `<span>✓</span> Inventory conserved · ${allocated} allocated + ${left} left = ${total}` : 'Stored quantities need review.' : 'Distribution begins after validators agree on priority tiers.'}</div></div>`;
}

const field = (label, content) => `<label>${label}${content}</label>`;
const roundField = value => field('Round ID', `<input name="id" required maxlength="48" pattern="[a-z0-9][a-z0-9_\\-]{0,47}" value="${escape(value)}" placeholder="e.g. sharelot-demo-03" spellcheck="false">`);
const writeButton = (label, disabled) => `<button class="button primary" ${disabled ? 'disabled' : ''}>${label} <span>↗</span></button>`;
const requireLive = () => source === 'live' && round;
function renderControls() {
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', button.dataset.view === view));
  el('role').textContent = account ? `${onNetwork() ? role().toUpperCase() : 'WRONG NETWORK'} / ${short(account)}` : 'WALLET FREE LOOKUP';
  el('wallet').innerHTML = account ? `${escape(short(account))} <span>↗</span>` : 'Connect wallet <span>↗</span>';
  const hasWallet = account && onNetwork() && !storeError;
  const isCoordinator = hasWallet && account === coordinator;
  const live = requireLive();
  const allowed = hasWallet && live && !round.result && round.eligible.includes(account) && !round.requests[account];
  let body;
  if (view === 'lookup') body = `<h2>Find a round</h2><p>Read the latest finalized state from the contract. No wallet required.</p>
    <form id="action-form">${roundField(activeRound)}${writeButton('Read finalized round', false)}</form>
    <button class="text-button saved-link" type="button" id="saved">View saved example ↗</button>`;
  if (view === 'open') body = `<h2>Open a round</h2><p>${isCoordinator ? 'Inventory, partner wallets and policy are fixed when the round opens.' : 'Connect the verified coordinator wallet on Hosted Studionet to open a round.'}</p>
    <form id="action-form">${roundField('')}
    ${field('Inventory · lot ID, label, units', '<textarea name="lots" required rows="2" placeholder="rice-03, Shelf-stable rice, 10"></textarea>')}
    <small class="helper">One line per lot · up to 8 lots</small>
    ${field('Eligible wallet addresses', '<textarea name="eligible" required rows="2" placeholder="One 0x address per line"></textarea>')}
    ${field('Tier 2 · high priority', '<input name="high" required maxlength="240" placeholder="Describe the higher priority condition">')}
    ${field('Tier 1 · standard priority', '<input name="priority" required maxlength="240" placeholder="Describe the standard priority condition">')}
    ${writeButton('Review round creation', !isCoordinator || working)}</form>`;
  if (view === 'request') body = `<h2>Submit a request</h2><p>${allowed ? 'You can submit one request for this round. Include only organization-level facts.' : 'Look up an open round and connect an eligible wallet that has yet to submit.'}</p>
    <form id="action-form"><p class="form-round">${live ? escape(activeRound) : 'No live round selected'}</p>
    ${live && !round.result ? Object.entries(round.inventory).map(([id, item]) => field(`${escape(item.label)} · ${escape(id)}`, `<input name="lot:${escape(id)}" type="number" min="0" max="10000" step="1" inputmode="numeric" value="0">`)).join('') : ''}
    ${field('Request evidence', '<textarea name="evidence" required maxlength="360" rows="3" placeholder="Describe how your organization meets the published rules."></textarea>')}
    <small class="helper">Self-reported and publicly visible. Avoid personal information.</small>
    ${writeButton('Review request', !allowed || working)}</form>`;
  if (view === 'allocate') body = `<h2>Allocate stock</h2><p>Validators independently judge priority. The contract then distributes units by tier and breaks ties by wallet address.</p>
    <form id="action-form"><p class="form-round">${live ? escape(activeRound) + ' · ' + Object.keys(round.requests).length + ' requests' : 'Look up a finalized round first'}</p>
    <p>Only the verified coordinator can allocate an open round with finalized requests.</p>
    ${writeButton('Review allocation', !isCoordinator || !live || !!round.result || !Object.keys(round.requests).length || working)}</form>`;
  el('controls').innerHTML = body;
  el('action-form').addEventListener('submit', handleForm);
  el('saved')?.addEventListener('click', () => {lookupVersion++; activeRound = 'sharelot-demo-02'; round = evidence; source = 'saved'; say(''); renderControls(); manifest();});
}
const say = message => { el('notice').textContent = message; };
const errorCode = error => error?.code ?? error?.cause?.code;
const genericError = (error, fallback) => errorCode(error) === 4001 || errorCode(error) === 'ACTION_REJECTED'
  ? 'Wallet request was canceled.' : /security|blockaid|phishing/i.test(String(error?.message ?? ''))
    ? 'The wallet raised a security warning. Stop and review it in the wallet.' : fallback;

async function lookup(id) {
  const version = ++lookupVersion;
  say('Reading finalized state…');
  try {
    const state = await readRound(id);
    if (version !== lookupVersion) return;
    activeRound = id; round = state; source = 'live';
    manifest(); renderControls(); say('Finalized round loaded from Hosted Studionet.');
  } catch (error) {
    if (version !== lookupVersion) return;
    say(/round not found/i.test(String(error?.message)) ? 'Round not found in finalized state.' : 'Could not load finalized state. Check the round ID or try the read again.');
  }
}

async function refreshWallet() {
  if (!provider) return;
  try {
    const [accounts, id] = await Promise.all([provider.request({method:'eth_accounts'}), provider.request({method:'eth_chainId'})]);
    account = accounts?.[0]?.toLowerCase();
    chainId = Number(id);
  } catch { account = undefined; chainId = undefined; }
  renderControls();
  if (account && !onNetwork()) say('Wrong network. Switch to Hosted Studionet (61999) in your wallet.');
}
el('wallet').addEventListener('click', async () => {
  if (!provider) return say('No browser wallet detected. Open ShareLot in a browser with a trusted EIP-1193 wallet.');
  try {
    await provider.request({method:'eth_requestAccounts'});
    await refreshWallet();
    if (!onNetwork()) {
      try {
        await provider.request({method:'wallet_switchEthereumChain', params:[{chainId:`0x${chain.id.toString(16)}`}]});
      } catch (error) {
        if (Number(errorCode(error)) !== 4902) throw error;
        await provider.request({method:'wallet_addEthereumChain', params:[{
          chainId:`0x${chain.id.toString(16)}`, chainName:'Hosted Studionet', nativeCurrency:chain.nativeCurrency,
          rpcUrls:chain.rpcUrls.default.http,
        }]});
      }
      await refreshWallet();
    }
    if (onNetwork()) say(coordinator ? 'Wallet connected.' : 'Wallet connected. Coordinator proof may be unavailable until the receipt can be read.');
  } catch (error) { say(genericError(error, 'Wallet connection or network switch failed.')); }
});
provider?.on?.('accountsChanged', refreshWallet);
provider?.on?.('chainChanged', refreshWallet);
provider?.on?.('disconnect', refreshWallet);
el('tabs').addEventListener('click', event => {
  if (!event.target.dataset.view) return;
  view = event.target.dataset.view; say(''); renderControls();
});
function getAction(data) {
  if (!account || !onNetwork()) throw new Error('Connect a wallet on Hosted Studionet.');
  const val = key => String(data.get(key) ?? '').trim();
  const lines = text => text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (view === 'open') {
    if (account !== coordinator) throw new Error('A verified coordinator is required.');
    const id = val('id'), high = val('high'), priority = val('priority');
    if (!roundID.test(id) || !high || !priority) throw new Error('Enter a valid round ID and both priority rules.');
    const eligible = lines(val('eligible')).map(value => value.toLowerCase());
    if (!eligible.length || eligible.length > 8 || new Set(eligible).size !== eligible.length ||
      !eligible.every(value => address.test(value) && !/^0x0{40}$/.test(value))) throw new Error('Enter 1–8 distinct, nonzero wallet addresses.');
    const lots = lines(val('lots')).map(line => {
      const fields = line.split(',').map(s => s.trim());
      const [id, label, units] = fields;
      if (fields.length !== 3 || !roundID.test(id) || !label || label.length > 80 || !/^\d+$/.test(units) ||
          Number(units) < 1 || Number(units) > 10000) throw new Error('Use lot ID, label, and a whole number of units (1–10,000) on each inventory line.');
      return { id, label, units: Number(units) };
    });
    const inventory = JSON.stringify(lots);
    if (!lots.length || lots.length > 8 || new Set(lots.map(lot => lot.id)).size !== lots.length ||
      inventory.length > 4096) throw new Error('Enter 1–8 unique inventory lots within the size limit.');
    return { method:'open_round', args:[id, inventory, eligible, high, priority] };
  }
  if (!requireLive() || round.result) throw new Error('Load a live, open round before writing.');
  if (view === 'request') {
    if (!round.eligible.includes(account) || round.requests[account]) throw new Error('This wallet cannot submit a new request for this round.');
    const demand = Object.keys(round.inventory).map(id => ({id, units:Number(val('lot:' + id))}));
    if (demand.some(({units}) => !Number.isInteger(units) || units < 0 || units > 10000)) throw new Error('Use whole quantities from 0 to 10,000.');
    const requested = demand.filter(row => row.units > 0);
    if (!requested.length || !val('evidence')) throw new Error('Enter evidence and request at least one unit.');
    return { method:'submit_request', args:[activeRound, JSON.stringify(requested), val('evidence')] };
  }
  if (account !== coordinator || !Object.keys(round.requests).length) throw new Error('A verified coordinator and at least one finalized request are required.');
  return { method:'allocate', args:[activeRound] };
}

function reviewFee(value) {
  const amount = BigInt(value);
  const gen = `${amount / 10n**18n}${amount % 10n**18n ? '.' + (amount % 10n**18n).toString().padStart(18,'0').replace(/0+$/,'') : ''}`;
  el('fee').textContent = `Estimated protocol fee deposit: ${gen} GEN. Your wallet may show an additional network fee.`;
  const dialog = el('fee-dialog');
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'sign'), {once:true});
    dialog.showModal();
  });
}

async function handleForm(event) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  if (view === 'lookup') return lookup(String(data.get('id')).trim());
  if (working) return;
  let action;
  try { action = getAction(data); } catch (error) { return say(error.message); }
  const id = action.args[0];
  if (!navigator.locks || storeError) return say('This browser cannot safely track a submission. Use a supported browser with local storage enabled.');
  working = true;
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  try {
    await navigator.locks.request(`${key}:${id}`, { ifAvailable:true }, async lock => {
      if (!lock || blocked(id)) return say('A write for this round is already being tracked. Check the transaction log.');
      let record = { ...action, round:id, sender:account, id:crypto.randomUUID(), phase:'unknown' };
      let crossed = false;
      let hash;
      const capture = value => {
        hash = value; record = {...record, hash, phase:'submitted'}; save(record);
        say('Wallet returned a transaction hash. Tracking consensus and finality.');
        void poll();
      };
      say('Estimating fees. Semantic allocation can take longer. Your wallet has not been asked to sign.');
      try {
        const returned = await submit(record, provider, {
          review: async fee => {
            const approved = await reviewFee(fee);
            say(approved ? 'Preparing the wallet request…' : 'Fee review canceled before signing.');
            return approved;
          },
          signing: () => {save(record); crossed = true; say('Confirm or cancel in your wallet. Do not submit again while it is open.');},
          capture,
        });
        if (returned && !hash && hashPattern.test(returned)) capture(returned);
      } catch (error) {
        if (hash) return say('Submission hash saved. Resume tracking it in the transaction log.');
        if (crossed && [4001, '4001', 'ACTION_REJECTED'].includes(errorCode(error))) {
          remove(record.id);
          return say('Wallet request canceled. No transaction hash was returned.');
        }
        if (crossed) return say(genericError(error, 'Submission status unknown. Check wallet activity before attempting another write.'));
        say(genericError(error, /timed out/i.test(error?.message) ? error.message : 'Could not prepare this write. No wallet submission was requested.'));
      }
    });
  } catch { say('Unable to persist transaction tracking. Check local storage and the log.'); }
  finally {
    working = false;
    if (button.isConnected) button.disabled = false;
    else renderControls();
  }
}

function renderActivity() {
  el('activity').innerHTML = records.length ? records.map(record => {
    const title = {open_round:'Open round',submit_request:'Submit request',allocate:'Allocate'}[record.method];
    const status = {confirmed:'Committed state verified',failed:'Finalized · change not verified',unknown:'Broadcast unknown · inspect wallet history',submitted:'Tracking transaction'}[record.phase];
    return `<article class="log-item"><strong>${escape(title)} · ${escape(record.round)}</strong><p>${escape(status)}${record.hash && hashPattern.test(record.hash) ? ' · ' + explorer(record.hash) : ''}</p>
    <dl><div><dt>Leader execution</dt><dd>${escape(record.receipt?.execution || '—')}</dd></div><div><dt>Consensus</dt><dd>${escape(record.receipt?.consensus || '—')}</dd></div><div><dt>Lifecycle</dt><dd>${escape(record.receipt?.status || '—')}</dd></div></dl>
    ${record.message ? `<small>${escape(record.message)}</small>` : ''}</article>`;
  }).join('') : '<p class="empty-log">Transactions you submit here will appear in this browser. You can close the tab and resume tracking later.</p>';
}

async function poll() {
  clearTimeout(timer);
  if (tracking) return;
  tracking = true;
  try {
    for (const record of loadRecords().filter(r => r.hash && r.phase === 'submitted')) {
      try {
        const receipt = outcome(await readTx(record.hash));
        const next = {...record, receipt, message:''};
        if (receipt.canceled) {
          next.phase = 'failed'; next.message = 'Transaction canceled.';
        } else if (receipt.final) {
          if (!receipt.agreed || !receipt.returned) {
            if (receipt.consensus && receipt.consensus !== 'IDLE' && (!receipt.agreed || (receipt.execution && receipt.execution !== 'NOT_VOTED'))) {
              next.phase = 'failed'; next.message = 'Receipt did not confirm agreed, successful execution.';
            } else next.message = 'Finalized receipt still lacks a conclusive outcome.';
          } else {
            try {
              const state = await readRound(record.round);
              if (committed(record, state)) {
                next.phase = 'confirmed';
                if (activeRound === record.round || record.method === 'open_round') {
                  lookupVersion++; activeRound = record.round; round = state; source = 'live'; manifest(); renderControls();
                }
              } else next.message = 'Finalized. The intended state is not yet verified.';
            } catch { next.message = 'Finalized. State read unavailable; check again.'; }
          }
        }
        if (!loadRecords().some(r => r.id === record.id && terminal.has(r.phase))) save(next);
      } catch {
        const current = loadRecords().find(r => r.id === record.id);
        if (current?.phase === 'submitted') save({...current, message:'Receipt unavailable. Tracking will resume using the saved hash.'});
      }
    }
  } catch { /* A storage failure cannot authorize a duplicate write. */ }
  finally {
    tracking = false;
    if (records.some(record => record.phase === 'submitted')) timer = setTimeout(poll, 8_000);
  }
}
el('resume').addEventListener('click', () => {records = loadRecords(); renderActivity(); void poll();});
window.addEventListener('storage', event => {if (event.key === key) { records = loadRecords(); renderActivity(); void poll(); }});
renderControls(); manifest(); renderActivity(); void poll();
if (provider) {
  void refreshWallet();
  void coordinatorAddress().then(value => {coordinator = value; renderControls();}).catch(() => {});
}
