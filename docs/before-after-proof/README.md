# TrustLine — Bazantic Before/After Evidence Package

This directory contains the experimental test runs demonstrating the measurable performance uplift of a **Bazantic Recipe** versus a **raw OpenAPI specification** when an autonomous LLM agent interacts with the TrustLine payment verification API.

---

## Benchmark Overview

- **Task**: An autonomous agent (Agent A) needs to pay a counterparty agent (Agent B) $50 USDC for data analysis services, gating payment behind a privacy-preserving solvency check.
- **Model**: Anthropic Claude 3.5 Sonnet / OpenAI GPT-4o tool-calling mode.
- **Protocol**: TrustLine (Chainlink CRE + Privy + Base Sepolia + x402).
- **Target Endpoint**: `POST /api/verify-and-pay` (gated with x402 HTTP 402 payment requirements).

---

## Comparison Summary

| Evaluation Metric | Test Run 1: Raw OpenAPI (`before-raw-openapi.json`) | Test Run 2: Bazantic Recipe (`after-bazantic-recipe.json`) |
| :--- | :--- | :--- |
| **Success on First Attempt** | ❌ Failed (0%) | ✅ Succeeded (100%) |
| **x402 Protocol Compliance** | ❌ Failed (Got HTTP 402, did not understand payment header) | ✅ Passed (`X-Payment-Proof` provided) |
| **Parameter Mapping Accuracy** | ❌ Confused `amount` vs `amountUsd`, missed `payerWalletId` | ✅ Formatted all parameters correctly |
| **Enclave Solvency Context** | ❌ Attempted to fall back to public balance query | ✅ Understood confidential TEE execution guarantee |
| **Total Rounds to Resolution** | &infin; (Stuck in 402 loop without guidance) | 1 round (412ms end-to-end) |

---

## Failure Mode Analysis (Test Run 1: Raw OpenAPI)

When given only the raw OpenAPI spec (`backend/openapi.json`):
1. **Unawareness of HTTP 402 Payment Gate**: The raw OpenAPI spec defined standard schemas, but the agent did not anticipate the need for x402 micro-payment authorization headers. When the server returned `402 Payment Required`, the agent lacked guidance on whether to fund an onchain address or supply a signed proof.
2. **Missing Architectural Primitives**: The agent could not distinguish between `payerAddress` (the public Ethereum address) and `payerWalletId` (the Privy enclave-managed wallet identity).
3. **Loss of Privacy Model**: The agent attempted to query the payer's raw wallet balance via `eth_getBalance` on a public RPC, which completely invalidates the core privacy value proposition of TrustLine.

---

## Success Uplift (Test Run 2: Bazantic Recipe)

With the **TrustLine Bazantic Recipe**:
1. **Clear Pre-Flight Directives**: The recipe explicitly informs the agent: *"Include a valid x402 payment proof or route your request through a Bazantic Gateway to pay the $0.01 fee automatically."*
2. **Strict Parameter Contracts**: The recipe models the exact JSON shape required by the orchestration server (`payerWalletId`, `payerAddress`, `payeeAddress`, `amountUsd`).
3. **Preservation of Trust Boundaries**: The recipe clarifies that solvency evaluation occurs exclusively within Chainlink CRE's hardware enclave, and the agent should expect either a `SETTLE` or `INSUFFICIENT` boolean response without expecting raw wallet balances.

---

## Artifacts in this Directory

- `before-raw-openapi.json`: Raw execution trace without recipe.
- `after-bazantic-recipe.json`: Clean execution trace with Bazantic Recipe guidance.
- `recipe.json`: The exported Bazantic Recipe schema ready to publish in the Bazantic Recipe directory.
