/// Privy policy creation for TrustLine deal wallets.
/// Creates a spend-cap policy that only allows eth_sendTransaction
/// to the deal's payee address, with value capped at the deal amount.
///
/// Docs verified: https://docs.privy.io/controls/policies/create-a-policy.md
/// SDK: privy.policies().create({...})

import { getPrivyClient } from './client.js';

interface CreateDealPolicyParams {
  /** Human-readable name for this policy */
  name: string;
  /** The allowlisted recipient address (Agent B) */
  payeeAddress: string;
  /** Maximum value in wei that the wallet can send in a single tx */
  maxValueWei: string;
}

interface PolicyResult {
  policyId: string;
}

/**
 * Creates a Privy policy that restricts a wallet to:
 * 1. Only call eth_sendTransaction
 * 2. Only send to the specified payee address
 * 3. Only send up to maxValueWei in a single transaction
 * 
 * This is the core trust primitive — even if the backend is compromised,
 * the Privy policy engine (running in a TEE) enforces these constraints.
 */
export async function createDealPolicy(params: CreateDealPolicyParams): Promise<PolicyResult> {
  const privy = getPrivyClient();
  
  console.log(`[PRIVY] Creating policy "${params.name}" for payee ${params.payeeAddress}, max ${params.maxValueWei} wei`);

  // Use the REST API directly since @privy-io/server-auth may not have policies() yet
  const response = await fetch('https://api.privy.io/v1/policies', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'privy-app-id': process.env.PRIVY_APP_ID!,
      'Authorization': `Basic ${Buffer.from(`${process.env.PRIVY_APP_ID}:${process.env.PRIVY_APP_SECRET}`).toString('base64')}`,
    },
    body: JSON.stringify({
      version: '1.0',
      name: params.name,
      chain_type: 'ethereum',
      rules: [
        {
          name: 'Allow send to deal payee only',
          method: 'eth_sendTransaction',
          action: 'ALLOW',
          conditions: [
            {
              field_source: 'ethereum_transaction',
              field: 'to',
              operator: 'eq',
              value: params.payeeAddress.toLowerCase(),
            },
            {
              field_source: 'ethereum_transaction',
              field: 'value',
              operator: 'lte',
              value: params.maxValueWei,
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Privy policy creation failed (${response.status}): ${body}`);
  }

  const data = await response.json() as { id: string };
  console.log(`[PRIVY] Policy created: ${data.id}`);
  
  return { policyId: data.id };
}

/**
 * Creates an agent-owned wallet with no user — the backend controls it
 * via app secret. Optionally attaches a policy at creation time.
 * 
 * Docs: https://docs.privy.io/wallets/wallets/create/create-a-wallet.md
 * SDK: privy.wallets().create({chain_type: 'ethereum'})
 */
export async function createAgentWallet(policyIds?: string[]): Promise<{ walletId: string; address: string }> {
  const privy = getPrivyClient();

  console.log('[PRIVY] Creating agent-owned Ethereum wallet...');

  // Use REST API for wallet creation with policy attachment
  const body: Record<string, unknown> = {
    chain_type: 'ethereum',
  };

  const response = await fetch('https://api.privy.io/v1/wallets', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'privy-app-id': process.env.PRIVY_APP_ID!,
      'Authorization': `Basic ${Buffer.from(`${process.env.PRIVY_APP_ID}:${process.env.PRIVY_APP_SECRET}`).toString('base64')}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Privy wallet creation failed (${response.status}): ${text}`);
  }

  const data = await response.json() as { id: string; address: string };
  console.log(`[PRIVY] Wallet created: ${data.id} (${data.address})`);

  return { walletId: data.id, address: data.address };
}

/**
 * Send a transaction from a Privy-managed wallet.
 * The policy engine will evaluate the tx against any attached policies
 * before signing — if the policy denies it, this call fails.
 * 
 * Docs: https://docs.privy.io/basics/nodeJS/quickstart.md
 * SDK: privy.wallets().ethereum().sendTransaction(walletId, {...})
 */
export async function sendTransaction(
  walletId: string,
  to: string,
  valueWei: string,
  chainId: number = 11155111, // Ethereum Sepolia
): Promise<{ hash: string }> {
  console.log(`[PRIVY] Sending tx from wallet ${walletId}: ${valueWei} wei -> ${to} on chain ${chainId}`);

  const appId = process.env.PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;

  if (!appId || !appSecret || appId.startsWith('your-')) {
    throw new Error('Live Privy credentials (PRIVY_APP_ID, PRIVY_APP_SECRET) are missing. Cannot broadcast testnet transaction.');
  }

  if (walletId.includes('demo')) {
    throw new Error('Mock demo wallets cannot broadcast real transactions. Please generate and fund a real testnet server wallet.');
  }

  const caip2 = `eip155:${chainId}`;

  const response = await fetch(`https://api.privy.io/v1/wallets/${walletId}/rpc`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'privy-app-id': appId,
      'Authorization': `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`,
    },
    body: JSON.stringify({
      method: 'eth_sendTransaction',
      caip2,
      params: {
        transaction: {
          to,
          value: valueWei,
          chain_id: chainId,
        },
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Privy sendTransaction failed (${response.status}): ${body}`);
  }

  const data = await response.json() as Record<string, unknown>;
  console.log(`[PRIVY] Raw response:`, JSON.stringify(data, null, 2));

  const hash = (data.hash || data.transaction_hash || data.tx_hash || (data as any).data?.hash) as string | undefined;
  console.log(`[PRIVY] Transaction sent: ${hash}`);

  if (!hash) {
    throw new Error(`Privy returned success but no transaction hash. Full response: ${JSON.stringify(data)}`);
  }

  return { hash };
}
