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

- **Contract:** `DealRegistry` on Base Sepolia
- **Chain ID:** 84532
- **Explorer:** https://sepolia.basescan.org

## Limitations

- Chainlink CRE Confidential Workflows are used in **local simulation mode**; live DON deployment requires invite-only early access
- The backend relay key is a hackathon-grade pattern, not production-secure oracle design
- Single chain (Base Sepolia), single token for the demo
- No production custody model

## AI Usage Disclosure

This project was built with AI coding assistance (Claude/Cursor) for code generation, with human direction on architecture, sponsor integration strategy, and all design decisions. Planning docs, prompts, and spec files are included in the repository.

## License

MIT
