/// verify-and-pay route — the single endpoint that Bazantic calls.
/// This is the orchestration heart of TrustLine:
///   1. Receives deal params from Bazantic MCP tool call
///   2. Creates the deal onchain
///   3. Triggers CRE solvency check (stub for now, real CRE in Phase 6)
///   4. Reports result onchain
///   5. If SETTLE: triggers Privy wallet to release payment
///   6. Returns the outcome

import { Router, type Request, type Response } from 'express';
import { keccak256, encodePacked, type Hex, type Address, getAddress } from 'viem';
import { createDealOnchain, reportResultOnchain } from '../contracts/dealRegistry.js';
import { triggerCRECheck } from '../cre/trigger.js';
import { sendTransaction } from '../privy/policy.js';
import { getX402Middleware } from '../x402/middleware.js';

const router = Router();

// In-memory deal status tracker for the demo status page
export const dealStatuses = new Map<string, {
  status: 'pending' | 'checking' | 'settled' | 'insufficient' | 'error';
  dealId: string;
  amount: number;
  payerAddress: string;
  payeeAddress: string;
  txHash?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}>();

interface VerifyAndPayRequest {
  /** Payer's Privy wallet ID */
  payerWalletId: string;
  /** Payer's onchain address */
  payerAddress: string;
  /** Recipient address */
  payeeAddress: string;
  /** Deal amount in USD (will be converted to USDC base units) */
  amountUsd: number;
  /** Client-provided unique ID to prevent double payments (Idempotency) */
  referenceId: string;
  /** Optional human-readable description */
  description?: string;
}

router.post('/verify-and-pay', getX402Middleware(), async (req: Request, res: Response) => {
  const startTime = Date.now();
  const body = req.body as VerifyAndPayRequest;

  // ── Validation ──────────────────────────────────────────
  if (!body.payerWalletId || typeof body.payerWalletId !== 'string') {
    res.status(400).json({ error: 'payerWalletId is required and must be a string' });
    return;
  }
  let payerAddress: Address;
  let payeeAddress: Address;

  try {
    payerAddress = getAddress(body.payerAddress);
  } catch {
    res.status(400).json({ error: 'payerAddress is required and must be a valid Ethereum address' });
    return;
  }

  try {
    payeeAddress = getAddress(body.payeeAddress);
  } catch {
    res.status(400).json({ error: 'payeeAddress is required and must be a valid Ethereum address' });
    return;
  }

  if (!body.amountUsd || typeof body.amountUsd !== 'number' || body.amountUsd <= 0) {
    res.status(400).json({ error: 'amountUsd is required and must be a positive number' });
    return;
  }

  if (!body.referenceId || typeof body.referenceId !== 'string') {
    res.status(400).json({ error: 'referenceId is required and must be a string for idempotency' });
    return;
  }

  // Generate a deterministic deal ID from the parameters + referenceId (Idempotency)
  const amountBaseUnits = BigInt(Math.floor(body.amountUsd * 1e6)); // USDC has 6 decimals
  const dealId = keccak256(
    encodePacked(
      ['address', 'address', 'uint256', 'string'],
      [payerAddress, payeeAddress, amountBaseUnits, body.referenceId]
    )
  ) as Hex;

  // ── Idempotency Check ────────────────────────────────────
  if (dealStatuses.has(dealId)) {
    const existing = dealStatuses.get(dealId)!;
    if (existing.status === 'settled') {
       res.status(409).json({ error: 'Idempotency violation: This deal has already been paid.', dealId, txHash: existing.txHash });
       return;
    } else if (existing.status === 'pending' || existing.status === 'checking') {
       res.status(429).json({ error: 'Deal is currently being processed.', dealId });
       return;
    }
  }

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`[TRUSTLINE] New verify-and-pay request`);
  console.log(`  Deal ID:    ${dealId}`);
  console.log(`  Payer:      ${body.payerAddress} (wallet: ${body.payerWalletId})`);
  console.log(`  Payee:      ${body.payeeAddress}`);
  console.log(`  Amount:     $${body.amountUsd} (${amountBaseUnits} base units)`);
  console.log(`${'═'.repeat(60)}\n`);

  // Track status for the demo page
  dealStatuses.set(dealId, {
    status: 'pending',
    dealId,
    amount: body.amountUsd,
    payerAddress: body.payerAddress,
    payeeAddress: body.payeeAddress,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  try {
    // ── Step 1: Create deal onchain ─────────────────────────
    console.log('[TRUSTLINE] Step 1/4: Creating deal onchain...');
    dealStatuses.get(dealId)!.status = 'checking';
    dealStatuses.get(dealId)!.updatedAt = Date.now();

    await createDealOnchain(
      dealId,
      payerAddress,
      payeeAddress,
      amountBaseUnits,
    );

    // ── Step 2: Trigger CRE solvency check ──────────────────
    console.log('[TRUSTLINE] Step 2/4: Running CRE solvency check...');
    const creResult = await triggerCRECheck(
      payerAddress,
      body.amountUsd,
    );

    // ── Step 3: Report result onchain ───────────────────────
    console.log('[TRUSTLINE] Step 3/4: Reporting result onchain...');
    await reportResultOnchain(dealId, creResult.sufficient);

    if (creResult.sufficient) {
      // ── Step 4: Release payment via Privy ───────────────────
      console.log('[TRUSTLINE] Step 4/4: SETTLE — releasing payment via Privy...');

      // Convert USD amount to exact ETH wei for the testnet demo using BigInt math
      // (amountUsd * 10^18) / 2500
      const amountUsdCents = BigInt(Math.floor(body.amountUsd * 100));
      const ethPriceUsdCents = 250000n; // $2500.00
      const weiAmount = (amountUsdCents * 1000000000000000000n) / ethPriceUsdCents;

      let txResult;
      try {
        txResult = await sendTransaction(
          body.payerWalletId,
          payeeAddress,
          `0x${weiAmount.toString(16)}`,
        );
      } catch (err) {
        console.error('[TRUSTLINE] ❌ PAYMENT EXECUTION FAILED:', err);
        const dealStatus = dealStatuses.get(dealId)!;
        dealStatus.status = 'error';
        dealStatus.error = 'Payment execution failed: ' + String(err);
        dealStatus.updatedAt = Date.now();
        res.status(502).json({
          status: 'error',
          dealId,
          error: 'Wallet authorization or broadcast failed. Funds were not sent.',
        });
        return;
      }

      const dealStatus = dealStatuses.get(dealId)!;
      dealStatus.status = 'settled';
      dealStatus.txHash = txResult.hash;
      dealStatus.updatedAt = Date.now();

      const elapsed = Date.now() - startTime;
      console.log(`\n${'─'.repeat(60)}`);
      console.log(`[TRUSTLINE] ✅ DEAL SETTLED in ${elapsed}ms`);
      console.log(`  Tx hash: ${txResult.hash}`);
      console.log(`  Explorer: https://sepolia.etherscan.io/tx/${txResult.hash}`);
      console.log(`${'─'.repeat(60)}\n`);

      res.json({
        status: 'settled',
        dealId,
        txHash: txResult.hash,
        explorerUrl: `https://sepolia.etherscan.io/tx/${txResult.hash}`,
        elapsedMs: elapsed,
      });
    } else {
      // ── INSUFFICIENT — do nothing ───────────────────────────
      const dealStatus = dealStatuses.get(dealId)!;
      dealStatus.status = 'insufficient';
      dealStatus.updatedAt = Date.now();

      const elapsed = Date.now() - startTime;
      console.log(`\n${'─'.repeat(60)}`);
      console.log(`[TRUSTLINE] ❌ INSUFFICIENT — no payment released, no balance revealed`);
      console.log(`  Elapsed: ${elapsed}ms`);
      console.log(`${'─'.repeat(60)}\n`);

      res.json({
        status: 'insufficient',
        dealId,
        message: 'Payer wallet does not meet the solvency threshold for this deal. No balance was revealed.',
        elapsedMs: elapsed,
      });
    }
  } catch (error) {
    const dealStatus = dealStatuses.get(dealId);
    if (dealStatus) {
      dealStatus.status = 'error';
      dealStatus.error = String(error);
      dealStatus.updatedAt = Date.now();
    }

    console.error(`[TRUSTLINE] ⚠️ Error processing deal ${dealId}:`, error);
    res.status(500).json({
      status: 'error',
      dealId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

// Status endpoint for the demo page
router.get('/demo/status/:dealId', (req: Request, res: Response) => {
  const dealId = typeof req.params.dealId === 'string' ? req.params.dealId : req.params.dealId?.[0];
  const status = dealId ? dealStatuses.get(dealId) : undefined;
  if (!status) {
    res.status(404).json({ error: 'Deal not found' });
    return;
  }
  res.json(status);
});

// List all deals (for demo purposes)
router.get('/demo/deals', (_req: Request, res: Response) => {
  const deals = Array.from(dealStatuses.values()).sort((a, b) => b.createdAt - a.createdAt);
  res.json({ deals });
});

export default router;
