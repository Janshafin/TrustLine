# TrustLine Architecture

TrustLine orchestrates a secure, agent-to-agent payment flow using an AI-centric discovery layer, a confidential solvency enclave, and a policy-controlled wallet execution layer.

## System Components

1. **Bazantic (Agent Discovery & Monetization)**
   Bazantic acts as the top-level orchestrator for agent calls. Agent A discovers TrustLine's `/api/verify-and-pay` tool and uses the x402 payment proof header to route the request through the Bazantic Gateway.

2. **Chainlink CRE (Confidential Solvency Verification)**
   Before any money moves, TrustLine must ensure the payer can cover the deal without exposing their wallet balance to the public internet or the payee.
   *Note: Due to hackathon environment limitations, the CRE hardware enclave (TEE) execution is currently simulated by the backend, which performs a direct balance check. In production, this runs entirely within the Chainlink Decentralized Oracle Network (DON) TEE.*

3. **Smart Contracts (Deal Registry)**
   The `DealRegistry` contract on Base Sepolia records the deal intent and gates the release of funds. The CRE reporter writes the solvency result (SETTLE / INSUFFICIENT) to the contract.

4. **Privy (Wallet Execution)**
   Once a deal is marked `SETTLE`, TrustLine invokes Privy's Server Wallets API. Privy's isolated TEE environment applies the strict spend-cap and payee-allowlist policy. If the policy passes, Privy signs and broadcasts the actual payment on the Base Sepolia testnet.

## Real vs. Simulated
- **Bazantic Tool Calls**: LIVE (via standard x402 headers)
- **Chainlink CRE**: SIMULATED (Backend stub mimicking the enclave logic)
- **Privy Wallet**: LIVE (Broadcasting real transactions on Base Sepolia)
- **DealRegistry**: LIVE (Onchain tracking)
