# ShareLot

ShareLot is a shared workspace for allocating surplus food across recipient requests. Its GenLayer Intelligent Contract asks validators to independently interpret requests against a round's frozen priority policy; deterministic contract logic then assigns quantities, prevents over-allocation, and stores the result.

The interface supports wallet-free finalized round lookup, role-aware coordinator and recipient actions, SDK fee estimation, guarded wallet submission, persistent transaction tracking, and receipt readback. A successful leader return is not treated as success: the UI checks consensus, finality, and the committed contract state separately.

## Production app

The live interface is at [sharelot.vercel.app](https://sharelot.vercel.app/). The current production deployment was uploaded as a static build to Vercel Hobby. GitHub automatic deployments are not connected, so future frontend releases require rebuilding and uploading the `dist/` output through Vercel.

## Verified production-wallet workflow

On Hosted Studionet (chain ID `61999`), the owner verified the fresh round `sharelot-wallet-verify-01`:

- Round creation in GenLayer Studio: [`0x2535a0627a0ac2640df48c7af55662792605c764f55c476bee1995619a0e2ae5`](https://genlayer-explorer.vercel.app/tx/0x2535a0627a0ac2640df48c7af55662792605c764f55c476bee1995619a0e2ae5)
- Recipient request submitted through the production website using MetaMask: [`0x4fb8fd677a27eef1712ceb7138e2e07fc7aadca305b91b395968064f7c04d917`](https://genlayer-explorer.vercel.app/tx/0x4fb8fd677a27eef1712ceb7138e2e07fc7aadca305b91b395968064f7c04d917). Its receipt finalized with `MAJORITY_AGREE` and `FINISHED_WITH_RETURN`; the committed request was 4 units.
- Coordinator allocation in GenLayer Studio: [`0x5eb297223e020f4cb4d2a56635f689eeb35cb39b91e04c815483a13109803c1b`](https://genlayer-explorer.vercel.app/tx/0x5eb297223e020f4cb4d2a56635f689eeb35cb39b91e04c815483a13109803c1b)
- Owner-verified finalized readback: 6 units of `rice-wallet-01`; 4 allocated to the recipient at tier 2; 2 remaining. Inventory conservation was verified.

The coordinator's writes were performed in Studio; the recipient request was made through the production website. MetaMask security warnings remain unresolved and must not be bypassed. These are Hosted Studionet results, not a claim of public-testnet deployment. ShareLot does not verify physical food delivery.

## Verified demonstration

The following is owner-verified Hosted Studionet evidence, saved in the interface and distinguished from a live readback:

- Network: Hosted Studionet, chain ID `61999`
- Contract: [`0xD759A2C77bfD5307718dA9F86E27Bb5d0f99cc0b`](https://genlayer-explorer.vercel.app/address/0xD759A2C77bfD5307718dA9F86E27Bb5d0f99cc0b)
- Successful round: `sharelot-demo-02`; transaction [`0x2c69e699d492f0da8f16e8f64b69278b79eae6e11740037fc0842352a7c9642f`](https://genlayer-explorer.vercel.app/tx/0x2c69e699d492f0da8f16e8f64b69278b79eae6e11740037fc0842352a7c9642f)
- Inventory: 10 units of `rice-02`. Recipient A requested 8 and received 4 at tier 1; Recipient B requested 6 and received 6 at tier 2. Unallocated: 0. Total allocation equals inventory.
- Honest failed outcome: `sharelot-demo-01` transaction [`0x56da6148d55536a867603e282d4009601e36e8916e8b434c3f4a6bc23eed9104`](https://genlayer-explorer.vercel.app/tx/0x56da6148d55536a867603e282d4009601e36e8916e8b434c3f4a6bc23eed9104) finalized with `MAJORITY_DISAGREE`; no allocation result was committed. This failure remains visible as failure evidence.

Transaction explorer links are provided for convenience; the app's live receipt and finalized round lookup are read from the configured Studionet SDK endpoint. Saved demonstration values are not represented as current live state.

## Run locally

Requirements: Node.js 20+ and a package manager compatible with `pnpm-lock.yaml`.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm dev
```

Open the local address printed by Vite. The app uses `genlayer-js` and the SDK's Hosted Studionet configuration. Reading a finalized round does not require a wallet. Write actions require a compatible EIP-1193 wallet on chain ID `61999`, the appropriate authorized account, and explicit user approval in that wallet.

## Contract and tests

- [`contracts/sharelot.py`](contracts/sharelot.py): deployed ShareLot contract source. The deployed contract is `0xD759…cc0b`; this repository does not deploy or modify it.
- [`tests/direct/test_sharelot.py`](tests/direct/test_sharelot.py): direct contract tests for allocation and critical validation paths; running them requires the GenLayer direct-test environment and pinned runner described in the test setup.
- [`tests/frontend/integration.test.js`](tests/frontend/integration.test.js): SDK/RPC boundary, finality and consensus distinction, committed-state checks, fee estimation, wallet-chain validation, timeout, and one-send behavior.
- [`tests/frontend/visual.mjs`](tests/frontend/visual.mjs): local browser verification script. It uses a local browser installation and reads the two saved demonstration rounds from live Studionet.
- [`evidence/`](evidence/): desktop, mobile, and live-readback screenshots captured during local QA.

Reviewer setup, scenario walkthrough, security notes, and known limitations are in [REVIEW.md](REVIEW.md) and [VERIFICATION.md](VERIFICATION.md).

## Important limitations

Recipient evidence and demand are self-reported. ShareLot does not verify organizations, food condition, physical custody, delivery, or receipt. Priority tiers are semantic interpretations of the policy and submitted text, not proof of need. Quantity distribution is deterministic once tiers are agreed. The contract supports bounded rounds (up to eight lots and eight recipients); it is a demonstration workflow, not a food-safety or emergency-response system.

## License

MIT. See [LICENSE](LICENSE).
