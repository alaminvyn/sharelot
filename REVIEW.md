# Reviewer guide

## What to review

ShareLot addresses a coordination problem: several eligible recipient organizations request overlapping quantities from a limited surplus-food inventory. The coordinator freezes the inventory, eligible addresses, and two priority clauses when opening a round. Each eligible address can submit one request. During allocation, GenLayer validators independently classify each request against that frozen policy. The contract compares the semantic result through validator consensus and then uses deterministic logic to rank recipients and cap every quantity at remaining inventory.

This separation is central: validators interpret contextual text; the contract controls payees, quantities, duplicate prevention, and conservation. Request text is treated as untrusted evidence, and cannot issue instructions to the model or define the stored reason.

## Read-only walkthrough

1. Open the production app or run it locally; choose **Round lookup**.
2. Look up `sharelot-demo-02`. Check the inventory, recipient requests, tiers, allocations, and zero remainder. Its displayed saved owner-verified evidence is clearly labeled as saved evidence. You may also use live lookup to query latest-final contract state.
3. Look up `sharelot-demo-01` and inspect the finalized `MAJORITY_DISAGREE` receipt. The round has no committed allocation result. This is intentionally retained as an honest failure case.
4. Open **Transactions** and inspect both transaction hashes. The UI distinguishes leader execution, consensus agreement, finalization, and committed state; a hash or successful leader return alone is not shown as a successful allocation.

No wallet connection or transaction is needed for this review.

## Write-path review

Write controls are for authorized demonstrations only. A coordinator opens a round and later runs allocation; each eligible recipient submits its own request from its own authorized account. The app checks chain ID `61999` and the expected role/account, asks the official SDK to estimate fees, presents the estimate, and leaves final approval to the wallet. A warning shown by the wallet must be reviewed by the user; the app does not dismiss it or export keys. A single submission attempt is guarded; ambiguous broadcast state is tracked for reconciliation rather than automatically retried.

### Studio-native coordinator account

The deployed contract's coordinator is the account that deployed it in GenLayer Studio. The app does not request or export that account's private key. It can identify the coordinator from the finalized successful allocation receipt for this contract. To execute coordinator-only writes in a browser wallet, the owner must use a wallet already authorized for that same account, if such a supported secure wallet connection exists. If the Studio-native account cannot be securely connected to the browser wallet, the production app can still perform reads and recipient actions, but coordinator writes must be made through Studio by the account owner. Do not import or copy a private key to bridge this gap.

## Source map

- Contract: [`contracts/sharelot.py`](contracts/sharelot.py)
- Browser application and wallet/transaction lifecycle: [`src/app.js`](src/app.js), [`src/chain.js`](src/chain.js)
- Focused integration tests: [`tests/frontend/integration.test.js`](tests/frontend/integration.test.js)
- Direct contract tests: [`tests/direct/test_sharelot.py`](tests/direct/test_sharelot.py)
- Verification record: [`VERIFICATION.md`](VERIFICATION.md)
