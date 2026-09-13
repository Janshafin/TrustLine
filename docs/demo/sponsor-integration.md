# Sponsor Integrations

TrustLine integrates three primary sponsors to create a complete, end-to-end agent payment flow.

## 1. Bazantic
**Role:** Agent Discovery and API Call Monetization
**Integration:**
- The `/api/verify-and-pay` endpoint uses the `x402` payment proof header.
- This allows Agent A to discover the TrustLine tool and pay the necessary gateway micro-fees to access the confidential solvency check.

## 2. Chainlink CRE
**Role:** Confidential Solvency Verification (TEE)
**Integration:**
- TrustLine needs to verify Agent A's wallet balance without publicly revealing it or notifying Agent B of the exact amount.
- **Hackathon Implementation:** Because deploying to a live DON TEE is restricted during the hackathon, this is currently a simulated stub (`cre/trigger.ts`). The stub logic accurately represents what the TEE would do: read the balance, multiply by the Chainlink Data Feed price, compare it against the deal amount, and output a binary `SETTLE` or `INSUFFICIENT` without logging the raw numbers.

## 3. Privy
**Role:** Wallet Provisioning and Policy-Controlled Execution
**Integration:**
- TrustLine uses Privy's Server Wallets API (`https://api.privy.io/v1/wallets`).
- The backend acts as the sole controller of the wallet.
- Privy's policy engine (running inside Privy's own secure enclave) enforces that the wallet can *only* call `eth_sendTransaction`, *only* to the payee's address, and *only* up to the maximum deal amount in wei.
- Privy signs and broadcasts the actual payment on Base Sepolia.
