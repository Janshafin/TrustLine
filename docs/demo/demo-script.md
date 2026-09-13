# TrustLine Judge Demo Script

**Total Demo Time:** 2-3 minutes

## Preparation
1. Ensure `.env` is configured with `PRIVY_APP_ID` and `PRIVY_APP_SECRET`.
2. Generate a Privy testnet wallet by running `npx tsx scripts/generate-privy-wallet.ts`.
3. Fund the generated address with Base Sepolia ETH via a public faucet.
4. Update the `.env` with the new `AGENT_A_WALLET_ID` and `AGENT_A_ADDRESS`.

## Part 1: The Negative Demo (Fails Safely)
**Goal:** Prove that if an agent tries to overspend, the confidential CRE check blocks the payment and *does not* broadcast a transaction.

1. In the terminal, run:
   ```bash
   DEMO_MODE=underfunded npx tsx agent/run-demo-call.ts
   ```
2. The script will request a $500 deal (or a value higher than the testnet wallet balance).
3. **Judge observes:** 
   - `[TRUSTLINE] Step 2/4: Running CRE solvency check...`
   - `[TRUSTLINE] ❌ INSUFFICIENT — no payment released, no balance revealed`
   - The system halts. No transaction hash is generated. Privy is not invoked.

## Part 2: The Positive Demo (Real Execution)
**Goal:** Prove that a solvent agent can successfully execute a testnet payment through the Privy policy engine.

1. In the terminal, run:
   ```bash
   DEMO_MODE=funded npx tsx agent/run-demo-call.ts
   ```
2. The script will request a small $50 deal (well within the testnet wallet balance).
3. **Judge observes:**
   - `[TRUSTLINE] Step 2/4: Running CRE solvency check...`
   - `[TRUSTLINE] Step 4/4: SETTLE — releasing payment via Privy...`
   - The Privy API is called, the policy validates the recipient and amount.
   - `✅ DEAL SETTLED`
   - A real **Tx hash** is generated.
4. **The Proof Moment:**
   - Copy the generated BaseScan URL from the terminal.
   - Open it in the browser.
   - Show the judge the real testnet transaction: the Sender (Privy Agent Wallet), Recipient (Agent B), and Amount.
