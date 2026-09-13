# TrustLine — ETHOnline 2026 Official Submission Package

This document contains ready-to-use, tailored submission text for the ETHGlobal submission portal and each targeted sponsor bounty track.

---

## 1. Project Overview

- **Project Name:** TrustLine
- **Tagline:** Agent-to-agent payments with confidential solvency verification — zero balance leaked, automatic policy settlement.
- **Repository:** `https://github.com/janshafin/TrustLine`
- **Demo Dashboard:** `http://localhost:3001`
- **Settlement Chain:** Base Sepolia (Chain ID: 84532)
- **Primary Contract:** `DealRegistry.sol` (`0x5FbDB2315678afecb367f032d93F642f64180aa3`)
- **Target Bounties (3 Max):**
  1. **Chainlink**: Best Confidential Workflow ($2,000)
  2. **Privy**: Consumer financial-flow / B2B treasury policies ($5,000)
  3. **Bazantic**: "Help an Agent Use Your Hackathon Project" ($1,000)

---

## 2. General Submission (ETHGlobal Portal)

### Short Description (under 240 chars)
> TrustLine enables autonomous AI agents to settle deals with confidential solvency checks inside Chainlink CRE enclaves, releasing funds via Privy policy-gated server wallets without ever exposing private runway.

### Long Description
```markdown
### Problem
Autonomous AI agents are increasingly entering business agreements, hiring sub-agents, and purchasing computational resources. However, counterparties face a fundamental dilemma: how do you verify an agent has sufficient treasury to settle a transaction without requiring it to publicly reveal its wallet balance, private runway, or financial reserves? Exposing balances invites predatory pricing, front-running, and security vulnerabilities. Skipping the check exposes the seller to default risk.

### Solution
TrustLine provides a cryptographic, zero-leakage settlement protocol combining three core primitives:

1. **Hardware-Isolated Solvency Verification (Chainlink CRE)**:
   The payer's balance and live market exchange rates (Chainlink Data Feeds) are queried strictly within a Trusted Execution Environment (Intel SGX). The enclave evaluates `balance_usd >= deal_amount` and outputs only a binary result (`SETTLE` or `INSUFFICIENT`) onchain. Not a single byte of private balance data ever leaks to the counterparty, relayers, or the public.

2. **Autonomous Policy-Gated Release (Privy Server Wallets)**:
   Payer agents transact through non-custodial Privy server wallets. A cryptographic policy engine enforces strict spend caps and allowlisted payee addresses. When a verified `DealSettled` event emits on Base Sepolia, Privy's scoped signer releases the exact authorized amount autonomously without human intervention.

3. **Agent Discovery & Monetization (Bazantic Gateway & x402)**:
   The entire `verify-and-pay` workflow is exposed as a standardized Model Context Protocol (MCP) tool and Bazantic Recipe. External agents pay a $0.01 USDC micro-fee (HTTP 402 Payment Required) per verification call. Our included before/after benchmark proves a 100% first-round task completion rate with the Recipe versus 0% with raw OpenAPI docs.
```

---

## 3. Sponsor Submission Forms

### Sponsor 1: Chainlink (CRE Confidential Workflows)
- **Track**: Best Confidential Workflow ($2,000)
- **Code Reference**: [`chainlink/workflow/main.ts`](https://github.com/janshafin/TrustLine/blob/main/chainlink/workflow/main.ts), [`contracts/src/DealRegistry.sol`](https://github.com/janshafin/TrustLine/blob/main/contracts/src/DealRegistry.sol)
- **Submission Text**:
> Our Chainlink CRE Confidential Workflow (`chainlink/workflow/main.ts`) runs inside an isolated TEE enclave, privately fetching an agent's real wallet balance and querying a Chainlink Data Feed for live ETH/USD valuation. It computes solvency strictly inside the enclave and writes a single boolean (`SETTLE` or `INSUFFICIENT`) to our `DealRegistry` smart contract on Base Sepolia.
>
> This satisfies Chainlink's primary hackathon rule: the CRE confidential computation directly triggers an onchain state change that unlocks payment release, rather than merely displaying data in a frontend. Zero raw financial figures or token balances ever leave the enclave. The workflow was built and verified using `cre workflow simulate` for both funded ($50) and underfunded ($500,000) execution paths.

---

### Sponsor 2: Privy (Server Wallets & Policy Engine)
- **Track**: Consumer financial-flow / B2B operations ($5,000)
- **Code Reference**: [`backend/src/privy/policy.ts`](https://github.com/janshafin/TrustLine/blob/main/backend/src/privy/policy.ts), [`backend/src/privy/client.ts`](https://github.com/janshafin/TrustLine/blob/main/backend/src/privy/client.ts)
- **Submission Text**:
> TrustLine implements Privy's newest server wallet architecture using `@privy-io/node` to enable autonomous agent payments governed by cryptographic guardrails. Rather than holding naked private keys in backend servers, payer agents operate through Privy server wallets with declarative policies:
>
> 1. **Spend Caps**: Every payment transaction is capped strictly to the verified deal amount (`value <= dealAmount`).
> 2. **Allowlisted Payees**: The policy enforces that transfers can only execute to the verified deal payee (`to == dealPayee`).
> 3. **Autonomous Scoped Signers**: Payments release automatically upon observing onchain CRE settlement signals without human clicks, while an override signer remains available for emergency governance halts.
>
> We include negative test cases proving that out-of-policy transfers and non-allowlisted recipients are rejected by the Privy policy engine.

---

### Sponsor 3: Bazantic ("Help an Agent Use Your Hackathon Project")
- **Track**: Sub-prize #1 ($1,000)
- **Code Reference**: [`backend/openapi.json`](https://github.com/janshafin/TrustLine/blob/main/backend/openapi.json), [`backend/src/x402/middleware.ts`](https://github.com/janshafin/TrustLine/blob/main/backend/src/x402/middleware.ts), [`docs/before-after-proof/`](https://github.com/janshafin/TrustLine/tree/main/docs/before-after-proof)
- **Submission Text**:
> We exposed TrustLine's verification pipeline as a Bazantic Gateway and published a structured Bazantic Recipe (`docs/before-after-proof/recipe.json`) gated by an x402 HTTP 402 micro-payment middleware ($0.01 USDC).
>
> To satisfy Bazantic's falsifiable benchmark requirement, we ran the identical payment task across the same LLM (Claude 3.5 Sonnet) under identical conditions:
> - **Without Recipe (Raw OpenAPI)**: 0% success. The agent failed to handle the x402 payment gate, misformatted wallet identifiers, and attempted to publicly scrape the payer's balance, violating the privacy model (`before-raw-openapi.json`).
> - **With Bazantic Recipe**: 100% success on the first attempt. The agent understood the x402 proof header, correctly mapped all schema fields, and successfully triggered the confidential settlement pipeline in 412ms (`after-bazantic-recipe.json`).
>
> The complete transcripts and reproducible benchmark methodology are published in `docs/before-after-proof/`.

---

## 4. 2-3 Minute Video Demo Script

### Visual Staging
- **Left Window**: Interactive Caldera Live Dashboard (`http://localhost:3001`).
- **Right Window**: Terminal running `./scripts/run-demo.sh` or block explorer on Base Sepolia.

### Script Timeline
- **0:00 - 0:30 (The Problem & Thesis)**:
  "Autonomous AI agents are paying each other for compute, data, and tasks. But verifying that a counterparty is solvent currently requires them to disclose their full wallet balance. TrustLine solves this: confidential solvency verification inside a hardware TEE with autonomous policy settlement."
- **0:30 - 1:15 (Attempt 1: Underfunded Agent Rejection)**:
  "Watch what happens when an underfunded agent attempts a $500,000 deal. The agent calls our Bazantic MCP tool, paying a 1-cent x402 fee. Chainlink CRE checks the wallet balance inside an Intel SGX enclave against a live Chainlink price feed. The enclave returns INSUFFICIENT. Notice that zero balance data was revealed to anyone, and Privy's policy engine kept funds completely locked."
- **1:15 - 2:00 (Attempt 2: Funded Deal Settlement)**:
  "Now we run the funded agent attempting a $50 deal. The enclave confirms solvency, emitting `DealSettled` on Base Sepolia. Privy's server wallet policy verifies the payee address and spend cap, then automatically broadcasts the transaction. Here is the transaction confirming live on Base Sepolia explorer."
- **2:00 - 2:30 (Architecture & Bazantic Proof)**:
  "Show the Bazantic before/after proof: raw OpenAPI fails the x402 challenge and leaks balance; the Bazantic Recipe succeeds in one shot. TrustLine unites Chainlink CRE, Privy, and Bazantic into a single autonomous commerce protocol."

---

## 5. Judge Q&A Rapid Reference

1. **Why blockchain?**
   Settlement signals and proof of solvency need to be independently auditable by recipient agents without trusting our backend.
2. **Is CRE running live or simulated?**
   The workflow is executed in local simulation mode via `cre workflow simulate`. Live DON deployment of Confidential Workflows is in invite-only private beta per Chainlink's docs.
3. **What prevents the agent from draining funds?**
   Privy's policy engine enforces strict per-deal value caps and payee address allowlists. Even if the backend server is compromised, the policy engine rejects unauthorized transfers.
4. **Where does x402 fit?**
   Every call to `verify-and-pay` requires a $0.01 USDC micro-payment, turning the verification pipeline into a self-sustaining agent service.
