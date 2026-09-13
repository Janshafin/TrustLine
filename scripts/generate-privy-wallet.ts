/// Generate a real Privy Server Wallet for the TrustLine demo.
/// Usage: npx tsx scripts/generate-privy-wallet.ts

import * as fs from 'fs';
import * as path from 'path';

// Parse .env manually (no external dependency needed)
try {
  const envPath = path.resolve(process.cwd(), '.env');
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
} catch {
  // Ignore
}

async function main() {
  const appId = process.env.PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;

  if (!appId || !appSecret || appId.startsWith('your-')) {
    console.error('❌ Missing PRIVY_APP_ID or PRIVY_APP_SECRET in .env');
    console.error('Please configure your live Privy keys to generate a testnet wallet.');
    process.exit(1);
  }

  console.log('Generating a new Privy Server Wallet for the TrustLine demo...');
  console.log(`Using Privy App ID: ${appId}`);

  try {
    const response = await fetch('https://api.privy.io/v1/wallets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'privy-app-id': appId,
        'Authorization': `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`,
      },
      body: JSON.stringify({ chain_type: 'ethereum' }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Privy wallet creation failed (${response.status}): ${text}`);
    }

    const data = await response.json() as { id: string; address: string };
    
    console.log(`
✅ Success! Wallet generated.

   Wallet ID: ${data.id}
   Address:   ${data.address}

Please update your .env file with the following:

AGENT_A_WALLET_ID=${data.id}
AGENT_A_ADDRESS=${data.address}

⚠️ NEXT STEPS:
1. Go to a Base Sepolia Faucet (e.g., https://faucets.chain.link/base-sepolia).
2. Fund this address: ${data.address}
3. Once funded, you can run the live demo script:
   DEMO_MODE=funded npx tsx agent/run-demo-call.ts
`);
  } catch (error) {
    console.error('❌ Error generating wallet:', error);
    process.exit(1);
  }
}

main();
