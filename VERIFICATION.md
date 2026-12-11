# Verification record

## Owner-verified deployed examples

Both rows refer to the deployed contract `0xD759A2C77bfD5307718dA9F86E27Bb5d0f99cc0b` on Hosted Studionet (chain ID `61999`).

| Round | Transaction | Finalized outcome | State |
|---|---|---|---|
| `sharelot-demo-02` | [Allocation `0x2c69e699d492f0da8f16e8f64b69278b79eae6e11740037fc0842352a7c9642f`](https://genlayer-explorer.vercel.app/tx/0x2c69e699d492f0da8f16e8f64b69278b79eae6e11740037fc0842352a7c9642f) | Successful allocation, owner-verified | 10 rice units; recipient A requested 8 / tier 1 / allocated 4; recipient B requested 6 / tier 2 / allocated 6; unallocated 0 |
| `sharelot-demo-01` | [Allocation `0x56da6148d55536a867603e282d4009601e36e8916e8b434c3f4a6bc23eed9104`](https://genlayer-explorer.vercel.app/tx/0x56da6148d55536a867603e282d4009601e36e8916e8b434c3f4a6bc23eed9104) | `FINALIZED`, `MAJORITY_DISAGREE` | No allocation result committed; retained as a failed semantic consensus example |
| `sharelot-wallet-verify-01` | [Round creation `0x2535a0627a0ac2640df48c7af55662792605c764f55c476bee1995619a0e2ae5`](https://genlayer-explorer.vercel.app/tx/0x2535a0627a0ac2640df48c7af55662792605c764f55c476bee1995619a0e2ae5); [recipient request `0x4fb8fd677a27eef1712ceb7138e2e07fc7aadca305b91b395968064f7c04d917`](https://genlayer-explorer.vercel.app/tx/0x4fb8fd677a27eef1712ceb7138e2e07fc7aadca305b91b395968064f7c04d917); [allocation `0x5eb297223e020f4cb4d2a56635f689eeb35cb39b91e04c815483a13109803c1b`](https://genlayer-explorer.vercel.app/tx/0x5eb297223e020f4cb4d2a56635f689eeb35cb39b91e04c815483a13109803c1b) | Request receipt: `FINALIZED`, `MAJORITY_AGREE`, `FINISHED_WITH_RETURN` | Owner-verified finalized readback: inventory 6, request 4, tier 2, allocated 4, remaining 2; conservation verified |

These are historical owner-verified observations, not claims that the current network state has just been re-read. The application has a separate live lookup mode for finalized state and transaction receipts.

## Production-wallet verification details

For `sharelot-wallet-verify-01`, the owner verified the recipient request transaction hash `0x4fb8fd677a27eef1712ceb7138e2e07fc7aadca305b91b395968064f7c04d917` in the production website's persistent transaction activity. Its recorded leader execution was `FINISHED_WITH_RETURN`, consensus was `MAJORITY_AGREE`, and lifecycle was `FINALIZED`. The committed demand was 4 units. The owner then verified the allocation transaction and finalized state: 6 units in inventory, 4 allocated to the single recipient at tier 2, and 2 remaining.

The round-creation and coordinator-allocation transactions were submitted through GenLayer Studio using the Studio-native coordinator. The recipient request was submitted through the production website with the owner's MetaMask test account. The MetaMask security warnings remain unresolved; the owner proceeded through wallet approval, but this record does not treat the warnings as resolved or recommend bypassing them. The deployment and these transactions are on Hosted Studionet (chain ID `61999`), not a claim of public-testnet deployment. No physical food handoff or delivery was verified.

## Focused local verification

At Stage 03, the production build and eight frontend integration tests passed. The eight tests cover latest-final wallet-free reads, Studio receipt status distinctions, deterministic allocation verification, coordinator receipt proof, SDK fee preflight, wrong-chain rejection, a stalled fee simulation, and single-send/hash capture behavior. Eight direct contract tests passed at Stage 01 for successful allocation and critical failure conditions. Desktop and mobile visual QA were completed at Stage 03; screenshots are under [`evidence/`](evidence/).

For a fresh check with installed dependencies:

```sh
pnpm test
pnpm build
```

Direct contract tests require the GenLayer-specific test runner and pinned environment configured for Stage 01; they are not ordinary Python-only tests.

## Security and scope

- Coordinator-only round creation and allocation; recipient requests require an allowlisted sender and are one per address per round.
- The model classifies only ordered request evidence against frozen policy clauses; validators independently produce the tiers. It cannot set payees or quantities. The contract bounds tiers and computes all quantities deterministically.
- The contract's inventory checks cap each grant at remaining quantity. Frontend verification independently checks tier ordering, each request cap, and remainders before declaring committed allocation success.
- The UI never treats transaction broadcast or leader execution as final success; it requires agreed consensus, finalization, and a readback matching the intended effect.
- No private keys, hosted backend, external food inventory feed, or physical-delivery oracle is required by the frontend.
- Self-reports can be false or incomplete; validators do not establish real-world identity, need, food safety, or delivery.

## Release verification boundary

This record combines historical owner-verified transactions with the explicitly identified production finalized readback. A release page does not constitute a new on-chain write test. No new transaction is required for the read-only reviewer journey.
