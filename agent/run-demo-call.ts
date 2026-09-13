/// Demo script — runs the TrustLine verify-and-pay flow for recording.
/// Usage: DEMO_MODE=funded|underfunded tsx agent/run-demo-call.ts

import 'dotenv/config';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';
const DEMO_MODE = process.env.DEMO_MODE || 'funded';

// These are set via environment or hardcoded for the demo
const PAYER_WALLET_ID = process.env.AGENT_A_WALLET_ID || 'demo-wallet-funded';
const PAYER_ADDRESS = process.env.AGENT_A_ADDRESS || '0x0000000000000000000000000000000000000001';
const PAYEE_ADDRESS = process.env.AGENT_B_ADDRESS || '0x0000000000000000000000000000000000000002';

async function runDemo() {
  console.log(`
╔══════════════════════════════════════════════════╗
║  TrustLine Demo — Agent-to-Agent Payment Flow   ║
║  Mode: ${DEMO_MODE.toUpperCase().padEnd(41)}║
╚══════════════════════════════════════════════════╝
`);

  const dealAmount = DEMO_MODE === 'funded' ? 50 : 500; // $50 should pass, $500 should fail for underfunded wallet

  console.log(`[AGENT A] I need to pay Agent B $${dealAmount} for a completed task.`);
  console.log(`[AGENT A] Let me verify Agent B can receive, and that I can cover this deal...`);
  console.log(`[AGENT A] Calling TrustLine verify-and-pay tool via Bazantic MCP...\n`);

  const requestBody = {
    payerWalletId: PAYER_WALLET_ID,
    payerAddress: PAYER_ADDRESS,
    payeeAddress: PAYEE_ADDRESS,
    amountUsd: dealAmount,
    description: `Payment for task: Data analysis completion — ${new Date().toISOString()}`,
  };

  console.log(`[MCP TOOL CALL] POST /api/verify-and-pay`);
  console.log(`  Payload:`, JSON.stringify(requestBody, null, 2));
  console.log();

  try {
    const response = await fetch(`${BACKEND_URL}/api/verify-and-pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    const result = await response.json();

    console.log(`\n[TRUSTLINE RESPONSE]`, JSON.stringify(result, null, 2));

    if (result.status === 'settled') {
      console.log(`
╔══════════════════════════════════════════════════╗
║  ✅ DEAL SETTLED                                 ║
║                                                  ║
║  Payment of $${String(dealAmount).padEnd(5)} released automatically.      ║
║  No human clicked "approve".                     ║
║  No balance was revealed to anyone.              ║
║                                                  ║
║  Tx: ${(result.txHash || '').substring(0, 42).padEnd(43)}║
╚══════════════════════════════════════════════════╝
`);
    } else if (result.status === 'insufficient') {
      console.log(`
╔══════════════════════════════════════════════════╗
║  ❌ INSUFFICIENT                                 ║
║                                                  ║
║  The payer cannot cover this $${String(dealAmount).padEnd(5)} deal.       ║
║  No payment was released.                        ║
║  No balance was revealed — not even to us.       ║
╚══════════════════════════════════════════════════╝
`);
    } else {
      console.log(`[DEMO] Unexpected result:`, result);
    }
  } catch (error) {
    console.error(`[DEMO] Error calling TrustLine:`, error);
    process.exit(1);
  }
}

runDemo();
