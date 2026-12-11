<a href="https://github.com/Janshafin"><img src="docs/klein-plate.webp" width="100%" alt="Lot 03, TrustLine. A gold balance is sealed under a plaster enclave; one small gold block, the answer yes, slides out to the other agent."></a>

<sub>Lot 03 in <a href="https://github.com/Janshafin">Jan Shafin’s works</a> · CRE workflow simulated (no enclave yet) · one Sepolia payment verified · deal registry mocked</sub>

# TrustLine

**Agent-to-agent payments that don't require either side to reveal how much money they have.**

> ETHOnline 2026 | Chainlink CRE · Privy · Bazantic

## Problem

AI agents are starting to trade and pay each other directly, but there's no privacy-preserving way for one agent to verify a counterparty can actually cover a deal before committing. Either it demands the other side reveal its full balance (a privacy and security risk nobody wants to grant an automated counterparty), or it skips the check entirely and eats the risk of non-payment.

## Solution

Before any agent-to-agent payment above a threshold, TrustLine privately checks — inside a hardware-secured enclave — whether the paying agent's wallet can genuinely cover the deal, using live onchain price data plus the wallet's real balance. Neither agent, nor TrustLine's own operators, ever see the actual number. The enclave returns only a yes/no. If yes, a policy-gated wallet automatically releases payment; if no, nothing happens and nothing leaks.

The whole capability is published as a paid, reusable Bazantic Recipe so *any* agent — not just the ones we build — can plug into it and pay per check.

## Architecture

```
Agent A (buyer LLM)
   |  MCP tool call "verify-and-pay", pays x402 fee in USDC
   v
Bazantic Gateway → Recipe
   |  forwards the authenticated, paid call to our backend
   v
TrustLine Backend (Node/TypeScript)
   |
   ├──▶ Chainlink CRE Confidential Workflow (TEE)
   │        ├─ fetch Agent A's wallet balance (inside enclave)
   │        ├─ fetch live token price (Chainlink Data Feed)
   │        ├─ privately compute: balance_usd >= deal_amount?
   │        └─ emit only: SETTLE | INSUFFICIENT (onchain)
   │
   v
DealRegistry Smart Contract (Base Sepolia)
   |  records the boolean result tied to this deal ID
   v
Privy Wallet (Agent A) — scoped signer, spend-cap policy
   |  (only unlocks if SETTLE signal matches this deal)
   v
Base Sepolia — ETH/USDC transfer to Agent B, deal marked settled
```

## Sponsor Technologies

| Sponsor | Technology | What We Built | Bounty |
|---------|-----------|---------------|--------|
| **Chainlink** | CRE Confidential Workflow (TEE) | Private solvency check: balance + price feed inside enclave → boolean only | Best Confidential Workflow |
| **Privy** | Agent wallet + Policy Engine | Spend-cap policy, scoped signer, autonomous payment release | Consumer financial-flow |
| **Bazantic** | MCP Gateway + Recipe + x402 | Agent-discoverable tool with before/after proof | Help an Agent Use Your Project |

## Setup

### Prerequisites
- Node.js 20+
- Foundry (for smart contracts)

### Installation

```bash
# Clone
git clone https://github.com/janshafin/TrustLine
cd TrustLine

# Install backend dependencies
cd backend && npm install && cd ..

# Copy environment template
cp .env.example .env
# Fill in your Privy, Chainlink CRE, and Bazantic credentials
```

### Smart Contracts

```bash
cd contracts
forge install
forge test -vvv        # Run all tests
forge script script/Deploy.s.sol --rpc-url $RPC_URL --broadcast
```

### Run the Backend

```bash
cd backend
npm run dev
```

### Run the Demo

```bash
# Funded agent (should SETTLE)
DEMO_MODE=funded npx tsx agent/run-demo-call.ts

# Underfunded agent (should return INSUFFICIENT)
DEMO_MODE=underfunded npx tsx agent/run-demo-call.ts
```

## Testnet Deployment

- **Network:** Ethereum Sepolia
- **Chain ID:** 11155111
- **Explorer:** https://sepolia.etherscan.io
- **Verified Transaction:** [`0xdbb5b6f8...dc8ac`](https://sepolia.etherscan.io/tx/0xdbb5b6f848942710f92ce571db4c354aaf593f5707fab2a31088ac4e209dc8ac)
- **Privy Wallet:** `0x02DA6542c128b84D02002B031fc932225C507aFc`
- **Agent B:** `0x2222222222222222222222222222222222222222`
- **Amount:** 0.02 ETH ($50 equivalent at $2500/ETH)

## Limitations

- Chainlink CRE Confidential Workflows are used in **local simulation mode**; live DON deployment requires invite-only early access
- The backend relay key is a hackathon-grade pattern, not production-secure oracle design
- Single chain (Ethereum Sepolia), single token (native ETH) for the demo
- DealRegistry contract is simulated (not deployed); onchain deal tracking is stubbed
- Payment uses native ETH (not USDC ERC-20) for hackathon simplicity
- No production custody model

## AI Usage Disclosure

This project was built with AI coding assistance (Claude/Cursor) for code generation, with human direction on architecture, sponsor integration strategy, and all design decisions. Planning docs, prompts, and spec files are included in the repository.

## Hackathon Delivery Status

| Component                | Status                     | Evidence |
| ------------------------ | -------------------------- | -------- |
| Bazantic integration     | PARTIAL                    | x402 response shape correct; gateway handles real payment |
| x402                     | PARTIAL                    | 402 payment instructions served; header-presence check |
| Chainlink CRE            | SIMULATED                  | Real balance RPC + hardcoded price; no TEE enclave |
| Confidential computation | SIMULATED                  | Balance checked publicly, not inside enclave |
| Privy wallet             | **VERIFIED** ✅              | Real server wallet `0x02DA...7aFc` |
| Policy enforcement       | PARTIAL                    | Privy signs tx; `createDealPolicy()` not invoked in flow |
| Testnet payment          | **VERIFIED** ✅              | [Tx on Etherscan](https://sepolia.etherscan.io/tx/0xdbb5b6f848942710f92ce571db4c354aaf593f5707fab2a31088ac4e209dc8ac) |
| DealRegistry             | MOCKED                     | Contract not deployed; simulated in backend |
| Duplicate protection     | **VERIFIED** ✅              | Same referenceId → 409 Conflict |
| Amount integrity         | **VERIFIED** ✅              | $50 → 0.02 ETH exact |

## License

MIT
