# Verification record

## Owner-verified deployed examples

Both rows refer to the deployed contract `0xD759A2C77bfD5307718dA9F86E27Bb5d0f99cc0b` on Hosted Studionet (chain ID `61999`).

| Round | Transaction | Finalized outcome | State |
|---|---|---|---|
| `sharelot-demo-02` | `0x2c69e699d492f0da8f16e8f64b69278b79eae6e11740037fc0842352a7c9642f` | Successful allocation, owner-verified | 10 rice units; recipient A requested 8 / tier 1 / allocated 4; recipient B requested 6 / tier 2 / allocated 6; unallocated 0 |
| `sharelot-demo-01` | `0x56da6148d55536a867603e282d4009601e36e8916e8b434c3f4a6bc23eed9104` | `FINALIZED`, `MAJORITY_DISAGREE` | No allocation result committed; retained as a failed semantic consensus example |

These are historical owner-verified observations, not claims that the current network state has just been re-read. The application has a separate live lookup mode for finalized state and transaction receipts.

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

This record describes checks available in the implementation history. After publication, separately verify the exact Git commit and production URL. A release page does not constitute a new on-chain write test. No new transaction is required for the read-only reviewer journey.
