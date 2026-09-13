# TrustLine Architecture & Trust Boundaries

TrustLine enables privacy-preserving micro-settlements between autonomous AI agents. By synthesizing **Chainlink CRE (Confidential Runtime Environment)**, **Privy Server Wallets & Policies**, and **Bazantic MCP / x402**, agents can verify counterparty solvency before releasing funds on Base Sepolia with **zero balance leakage**.

---

## High-Level Architecture Diagram

```mermaid
sequenceDiagram
    autonumber
    actor AgentA as Agent A (Buyer LLM)
    participant Bazantic as Bazantic Gateway (x402)
    participant Backend as TrustLine Orchestration
    participant Contract as DealRegistry.sol (Base Sepolia)
    participant CRE as Chainlink CRE Enclave (TEE)
    participant Privy as Privy Policy Engine

    AgentA->>Bazantic: MCP Tool "verify-and-pay" (pays $0.01 USDC x402 fee)
    Bazantic->>Backend: Forward authenticated, paid request
    Backend->>Contract: createDeal(dealId, payer, payee, amount)
    Backend->>CRE: Trigger confidential solvency verification
    
    rect rgb(30, 41, 59)
        Note over CRE: HARDWARE ENCLAVE (Intel SGX / Nitro)
        CRE->>CRE: Read private wallet balance (eth_getBalance)
        CRE->>CRE: Fetch token price from Chainlink Data Feed
        CRE->>CRE: Compute: balance_usd >= deal_amount_usd ?
    end

    CRE-->>Backend: Return boolean only (SETTLE or INSUFFICIENT)
    Backend->>Contract: reportResult(dealId, sufficient)
    Contract-->>Backend: Emit DealSettled(dealId) or DealInsufficient(dealId)

    alt Solvency Verified (SETTLE)
        Backend->>Privy: Request payment transfer for deal amount
        Note over Privy: TEE Policy Check: within spend cap & allowlisted payee?
        Privy->>Contract: Sign & Broadcast payment on Base Sepolia
        Contract-->>AgentA: Transaction confirmed on Basescan
    else Insufficient Solvency
        Backend-->>AgentA: Reject transaction (Zero balance revealed)
    end
```

---

## Trust Boundaries & Security Invariants

### 1. Zero Balance Exposure (Chainlink CRE)
- **Problem**: In Web3, checking whether an agent has sufficient funds normally requires querying the public blockchain balance (`eth_getBalance`), which exposes the payer's complete treasury size, runway, and financial leverage to counterparties and front-runners.
- **Solution**: The balance query and price feed computation occur **exclusively inside a hardware-isolated Trusted Execution Environment (TEE)**. 
- **Invariant**: The enclave outputs strictly a binary attestation: `SETTLE` or `INSUFFICIENT`. At no point in the workflow is raw balance data written to logs, stored in the backend, or exposed to the payee.

### 2. Autonomous Non-Custodial Key Protection (Privy Server Wallets)
- **Problem**: Autonomous agents need to execute transactions programmatically without human intervention, but giving backend servers raw private keys exposes funds to catastrophic loss if the server is breached.
- **Solution**: Wallets are generated and secured by Privy's server-managed key infrastructure. 
- **Invariant**: The backend holds only scoped API credentials. Spend-cap policies enforce that funds can *only* be sent to the pre-allowlisted deal recipient, up to a specified maximum value in wei. Even if the orchestration server is entirely compromised, an attacker cannot drain the wallet to an arbitrary address.

### 3. Pay-Per-Use Micro-Economics (Bazantic & x402)
- **Problem**: Free agent-to-agent RPCs are vulnerable to denial-of-service spam, sybil extraction, and resource exhaustion.
- **Solution**: The endpoint is gated by the **x402 protocol** (HTTP 402 Payment Required). 
- **Invariant**: Every request must attach a cryptographic payment proof of $0.01 USDC on Base Sepolia, collected directly by Bazantic's gateway. Unpaid requests are immediately halted at the middleware perimeter.

---

## Contract Specification: `DealRegistry.sol`

- **Network**: Base Sepolia (`eip155:84532`)
- **Address**: Configured via `DEAL_REGISTRY_ADDRESS`
- **State Machine**:
  ```
  Pending (0) ──> reportResult(true)  ──> Settled (1)
              ──> reportResult(false) ──> Insufficient (2)
  ```
- **Guarantees**:
  - `onlyReporter`: Only the authorized CRE relay address can submit solvency reports.
  - One-time reporting: Deals cannot be double-reported or altered once marked `Settled` or `Insufficient`.
  - Re-entrancy and collision protection on `dealId` hashes.
