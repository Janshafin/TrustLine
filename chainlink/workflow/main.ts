/// TrustLine — Chainlink CRE Confidential Workflow
/// 
/// This is the privacy core of TrustLine. It runs inside a TEE (Trusted Execution
/// Environment) to privately check whether a payer's wallet can cover a deal amount
/// WITHOUT revealing the actual balance to anyone — not the counterparty, not the
/// backend operators, not even the node operators.
///
/// The enclave:
///   1. Fetches the payer wallet's balance via an RPC call (inside the TEE)
///   2. Fetches the live token price from a Chainlink Data Feed (inside the TEE)
///   3. Computes: balance_usd >= deal_amount_usd
///   4. Returns ONLY the boolean result — the actual balance/price never leaves
///
/// Run with: cre workflow simulate
/// 
/// SDK: @chainlink/cre-sdk (TypeScript)
/// Docs: https://docs.chain.link/cre/guides/workflow/using-confidential-workflows/making-workflow-confidential-ts

import {
  handlerInTee,
  HTTPClient,
  ok,
  Runner,
  text,
  type TeeRuntime,
  WebhookCapability,
} from "@chainlink/cre-sdk"
import { z } from "zod"

// ═══════════════════════════════════════════════════════════════
// Configuration Schema
// ═══════════════════════════════════════════════════════════════

const configSchema = z.object({
  // RPC endpoint for balance lookups (Base Sepolia)
  rpcUrl: z.string().default("https://sepolia.base.org"),
  // Chainlink ETH/USD Data Feed address on Base Sepolia
  priceFeedAddress: z.string().default("0x4aDC67d868Ec6170c4275ebB8C4bCA2e53C699b5"),
})

type Config = z.infer<typeof configSchema>

// ═══════════════════════════════════════════════════════════════
// Trigger Schema — what the backend sends to initiate a check
// ═══════════════════════════════════════════════════════════════

interface SolvencyCheckRequest {
  dealId: string
  payerWalletAddress: string
  dealAmountUsd: number
}

// ═══════════════════════════════════════════════════════════════
// Confidential Handler — runs INSIDE the TEE
// ═══════════════════════════════════════════════════════════════

const onSolvencyCheck = (runtime: TeeRuntime<Config>) => {
  // Parse the trigger payload
  // In simulation mode, this comes from the --http-payload flag
  const request: SolvencyCheckRequest = JSON.parse(
    runtime.getSecret({ id: "TRIGGER_PAYLOAD" }).result().value
  )

  const { dealId, payerWalletAddress, dealAmountUsd } = request

  // ─── Step 1: Fetch wallet balance (INSIDE THE ENCLAVE) ─────
  // This is the critical privacy property: the actual balance number
  // never leaves the TEE. Only the boolean result does.
  
  const httpClient = new HTTPClient()
  
  const balanceResponse = httpClient.sendRequest(runtime, {
    url: runtime.config.rpcUrl,
    method: "POST",
    multiHeaders: {
      "Content-Type": { values: ["application/json"] },
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "eth_getBalance",
      params: [payerWalletAddress, "latest"],
      id: 1,
    }),
  }).result()

  if (!ok(balanceResponse)) {
    // FAIL CLOSED: if we can't check the balance, report insufficient.
    // This prevents false positives when the RPC is down.
    runtime.log("[CRE] Balance fetch failed — failing closed (insufficient)")
    return JSON.stringify({
      dealId,
      sufficient: false,
      reason: "balance_check_failed",
    })
  }

  const balanceData = JSON.parse(text(balanceResponse))
  const balanceWei = BigInt(balanceData.result || "0x0")

  // ─── Step 2: Fetch live price from Chainlink Data Feed ─────
  // In production, this reads directly from the onchain feed.
  // For the hackathon, we use the feed's latestRoundData().
  
  // Encode latestRoundData() call: function selector 0xfeaf968c
  const priceFeedResponse = httpClient.sendRequest(runtime, {
    url: runtime.config.rpcUrl,
    method: "POST",
    multiHeaders: {
      "Content-Type": { values: ["application/json"] },
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "eth_call",
      params: [
        {
          to: runtime.config.priceFeedAddress,
          data: "0xfeaf968c", // latestRoundData()
        },
        "latest",
      ],
      id: 2,
    }),
  }).result()

  let ethPriceUsd: number

  if (!ok(priceFeedResponse)) {
    // Fallback to a conservative estimate if feed is unavailable
    runtime.log("[CRE] Price feed unavailable — using conservative fallback")
    ethPriceUsd = 2000 // Conservative fallback
  } else {
    const priceData = JSON.parse(text(priceFeedResponse))
    // latestRoundData returns: (roundId, answer, startedAt, updatedAt, answeredInRound)
    // answer is the price with 8 decimals
    const resultHex = priceData.result || "0x"
    if (resultHex.length >= 130) {
      // Parse the 'answer' field (2nd slot, bytes 64-128 of the return data)
      const answerHex = "0x" + resultHex.slice(66, 130)
      const answerRaw = BigInt(answerHex)
      ethPriceUsd = Number(answerRaw) / 1e8 // Chainlink feeds use 8 decimals
    } else {
      ethPriceUsd = 2000 // Fallback
    }
  }

  // ─── Step 3: PRIVATE COMPUTATION (the whole point of CRE) ──
  // This math happens INSIDE the enclave. Neither the balance nor
  // the price leaves this function. Only the boolean does.
  
  const balanceEth = Number(balanceWei) / 1e18
  const balanceUsd = balanceEth * ethPriceUsd
  const sufficient = balanceUsd >= dealAmountUsd

  // ⚠️ DO NOT LOG balanceEth, balanceUsd, or ethPriceUsd in production!
  // These logs are ONLY for simulation/debugging.
  // In a real deployment, this entire block would be removed.
  runtime.log(`[CRE-SIM] Deal ${dealId}: sufficient=${sufficient}`)

  // ─── Step 4: Cross back to DON with ONLY the boolean ───────
  // The donRuntime operates outside the TEE — anything passed here
  // is visible to DON nodes. We pass ONLY the boolean result.
  
  const donRuntime = runtime.usingTheDons()
  
  // Generate a signed report containing only the boolean result
  const reportPayload = JSON.stringify({
    dealId,
    sufficient,
  })

  donRuntime.report({
    encodedPayload: Buffer.from(reportPayload).toString("base64"),
    encoderName: "evm",
    signingAlgo: "ecdsa",
    hashingAlgo: "keccak256",
  }).result()

  return reportPayload
}

// ═══════════════════════════════════════════════════════════════
// Workflow Registration
// ═══════════════════════════════════════════════════════════════

// For the hackathon, we use an HTTP trigger (the backend POSTs to it).
// In production, this could be a webhook or an onchain event trigger.

// In production, this could be a webhook or an onchain event trigger.

const initWorkflow = (config: Config) => {
  const webhook = new WebhookCapability()
  return [
    handlerInTee(
      webhook.trigger(),
      onSolvencyCheck,
      {} // Accept any TEE type/region
    ),
  ]
}

export async function main() {
  const runner = await Runner.newRunner<Config>({ configSchema })
  await runner.run(initWorkflow)
}

main().catch((err) => {
  console.error("Workflow failed:", err)
  process.exit(1)
})
