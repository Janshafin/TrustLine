/// x402 Payment Middleware for TrustLine
/// Gates the verify-and-pay endpoint behind a small USDC payment ($0.01)
/// so any agent calling via Bazantic pays per-use.
///
/// x402 spec: https://x402.org
/// This middleware checks for a valid x402 payment proof header before
/// allowing the request through to the actual handler.

import { type Request, type Response, type NextFunction } from 'express';

// The x402 payment address where fees are collected
const X402_RECEIVING_ADDRESS = process.env.X402_RECEIVING_ADDRESS || '0x0000000000000000000000000000000000000000';

// Fee in USDC base units (6 decimals). $0.01 = 10000 base units
const FEE_AMOUNT = 10000;

// Base Sepolia USDC contract address
const USDC_ADDRESS = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';

/**
 * x402 payment-required middleware.
 * 
 * If no valid payment proof is present in the request headers,
 * returns HTTP 402 Payment Required with payment instructions.
 * 
 * In production, this would verify an actual x402 payment proof.
 * For the hackathon demo, we support two modes:
 *   1. Header "X-Payment-Proof" present → allow through (paid)
 *   2. No header → return 402 with payment instructions
 * 
 * This matches the Bazantic x402 integration pattern where the
 * gateway handles actual payment verification.
 */
export function x402Middleware(req: Request, res: Response, next: NextFunction): void {
  // Check for x402 payment proof header
  const paymentProof = req.headers['x-payment-proof'] || req.headers['x-402-payment'];

  if (paymentProof) {
    // Payment proof present — in production, verify it cryptographically
    // For the hackathon, presence of the header is sufficient since
    // Bazantic's gateway handles the actual payment verification
    console.log(`[x402] Payment proof accepted for ${req.method} ${req.path}`);
    next();
    return;
  }

  // Check for Bazantic's internal auth header (the gateway adds this
  // after it has collected payment from the calling agent)
  const bazanticAuth = req.headers['x-bazantic-auth'];
  if (bazanticAuth) {
    console.log(`[x402] Bazantic-authenticated request for ${req.method} ${req.path}`);
    next();
    return;
  }

  // No payment — return 402 Payment Required with x402 payment instructions
  console.log(`[x402] 402 Payment Required for ${req.method} ${req.path}`);

  res.status(402).json({
    error: 'Payment Required',
    x402: {
      version: '1',
      description: 'TrustLine solvency verification — privacy-preserving balance check for agent-to-agent payments',
      payment: {
        chain: 'eip155:84532', // Base Sepolia
        token: USDC_ADDRESS,
        amount: String(FEE_AMOUNT),
        recipient: X402_RECEIVING_ADDRESS,
      },
      instructions: 'Include a valid x402 payment proof in the X-Payment-Proof header, or call this endpoint through a Bazantic Gateway which handles payment automatically.',
      recipe: 'https://bazantic.com/recipes/trustline-verify-and-pay',
    },
  });
}

/**
 * Bypass middleware for demo/testing — allows requests without payment.
 * Used when SKIP_X402=true is set in environment.
 */
export function x402BypassMiddleware(_req: Request, _res: Response, next: NextFunction): void {
  next();
}

/**
 * Returns the appropriate middleware based on environment config.
 */
export function getX402Middleware() {
  if (process.env.SKIP_X402 === 'true') {
    console.log('[x402] ⚠️  x402 payment gate DISABLED (SKIP_X402=true)');
    return x402BypassMiddleware;
  }
  console.log('[x402] x402 payment gate ENABLED');
  return x402Middleware;
}
