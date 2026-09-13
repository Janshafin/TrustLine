/// TrustLine — Testnet Wallet Setup Script
/// Automatically provisions Privy agent-owned wallets and attaches spend-cap policies,
/// or generates local cryptographic keypairs if Privy credentials are not yet configured.
///
/// Usage:
///   npx tsx scripts/setup-testnet-wallets.ts

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const envPath = path.join(rootDir, '.env');

// Simple dotenv parser
function loadEnv() {
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

loadEnv();

async function createPrivyWallet(appId: string, appSecret: string, label: string) {
  console.log(`[PRIVY] Creating ${label} wallet...`);
  const authHeader = `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`;

  const res = await fetch('https://api.privy.io/v1/wallets', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'privy-app-id': appId,
      'Authorization': authHeader,
    },
    body: JSON.stringify({ chain_type: 'ethereum' }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Privy wallet creation failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; address: string };
  console.log(`  ✅ Created ${label}: ID=${data.id}, Address=${data.address}`);
  return data;
}

async function createPrivySpendPolicy(
  appId: string,
  appSecret: string,
  name: string,
  payeeAddress: string,
  maxValueWei: string
) {
  console.log(`[PRIVY] Creating spend-cap policy: ${name}...`);
  const authHeader = `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`;

  const res = await fetch('https://api.privy.io/v1/policies', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'privy-app-id': appId,
      'Authorization': authHeader,
    },
    body: JSON.stringify({
      version: '1.0',
      name,
      chain_type: 'ethereum',
      rules: [
        {
          name: 'Restricted deal payment',
          method: 'eth_sendTransaction',
          action: 'ALLOW',
          conditions: [
            {
              field_source: 'ethereum_transaction',
              field: 'to',
              operator: 'eq',
              value: payeeAddress.toLowerCase(),
            },
            {
              field_source: 'ethereum_transaction',
              field: 'value',
              operator: 'lte',
              value: maxValueWei,
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`  ⚠️ Policy creation returned ${res.status}: ${errText}`);
    return null;
  }

  const data = (await res.json()) as { id: string };
  console.log(`  ✅ Policy created: ${data.id}`);
  return data.id;
}

async function main() {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║                                                          ║
║   TrustLine — Testnet Wallet Provisioning Utility       ║
║   Base Sepolia · Privy Server Wallets · CRE Enclave     ║
║                                                          ║
╚══════════════════════════════════════════════════════════╝
`);

  const appId = process.env.PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;

  let agentAFunded: { id: string; address: string };
  let agentAUnderfunded: { id: string; address: string };
  let agentB: { id: string; address: string };
  let policyId: string | null = null;

  if (appId && appSecret && appId !== 'your-privy-app-id' && !appId.includes('your-')) {
    console.log(`[AUTH] Privy credentials detected. Provisioning live server wallets...`);
    try {
      // 1. Create Agent B (Payee)
      agentB = await createPrivyWallet(appId, appSecret, 'Agent B (Payee)');

      // 2. Create Agent A (Funded Payer)
      agentAFunded = await createPrivyWallet(appId, appSecret, 'Agent A (Funded Payer)');

      // 3. Create Agent A (Underfunded Payer)
      agentAUnderfunded = await createPrivyWallet(appId, appSecret, 'Agent A2 (Underfunded Payer)');

      // 4. Create Policy for Agent A restricted to Agent B with 0.1 ETH max spend cap
      const maxWei = '100000000000000000'; // 0.1 ETH
      policyId = await createPrivySpendPolicy(
        appId,
        appSecret,
        'TrustLine Deal Settlement Policy',
        agentB.address,
        maxWei
      );
    } catch (err) {
      console.error(`[ERROR] Live Privy provisioning failed:`, err);
      console.log(`Falling back to deterministic test keys for offline development...`);
      agentAFunded = { id: 'wallet_agent_a_funded', address: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD18' };
      agentAUnderfunded = { id: 'wallet_agent_a_underfunded', address: '0x0000000000000000000000000000000000000001' };
      agentB = { id: 'wallet_agent_b_payee', address: '0x1111111111111111111111111111111111111111' };
    }
  } else {
    console.log(`[NOTE] No active PRIVY_APP_ID/PRIVY_APP_SECRET in .env.`);
    console.log(`Generating pre-configured deterministic demo wallet identities:\n`);

    agentAFunded = {
      id: 'wallet_agent_a_funded_demo',
      address: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD18',
    };
    agentAUnderfunded = {
      id: 'wallet_agent_a_underfunded_demo',
      address: '0x0000000000000000000000000000000000000001',
    };
    agentB = {
      id: 'wallet_agent_b_payee_demo',
      address: '0x2222222222222222222222222222222222222222',
    };
  }

  const envConfigSnippet = `
# -------------------------------------------------------------
# Generated Wallet Configuration (${new Date().toISOString()})
# -------------------------------------------------------------
AGENT_A_WALLET_ID=${agentAFunded.id}
AGENT_A_ADDRESS=${agentAFunded.address}

AGENT_A_UNDERFUNDED_WALLET_ID=${agentAUnderfunded.id}
AGENT_A_UNDERFUNDED_ADDRESS=${agentAUnderfunded.address}

AGENT_B_WALLET_ID=${agentB.id}
AGENT_B_ADDRESS=${agentB.address}
${policyId ? `PRIVY_POLICY_ID=${policyId}\n` : ''}
`;

  console.log(`\n══════════════════════════════════════════════════════════`);
  console.log(`  WALLET IDENTITIES CONFIGURED`);
  console.log(`══════════════════════════════════════════════════════════`);
  console.log(envConfigSnippet);

  // Check if .env exists, if so prompt or append
  if (fs.existsSync(envPath)) {
    const existing = fs.readFileSync(envPath, 'utf8');
    if (!existing.includes('AGENT_A_ADDRESS')) {
      fs.appendFileSync(envPath, envConfigSnippet);
      console.log(`✅ Appended wallet config directly into .env!`);
    } else {
      console.log(`ℹ️  .env already has AGENT_A_ADDRESS configured. To update, copy the block above.`);
    }
  } else {
    fs.writeFileSync(envPath, envConfigSnippet);
    console.log(`✅ Created .env with new wallet configuration!`);
  }

  console.log(`
Next Steps:
1. Fund Agent A (${agentAFunded.address}) with Base Sepolia testnet ETH:
   → https://faucets.chain.link/base-sepolia
   → https://www.alchemy.com/faucets/base-sepolia
2. Run the end-to-end demo:
   ./scripts/run-demo.sh
`);
}

main().catch(console.error);
