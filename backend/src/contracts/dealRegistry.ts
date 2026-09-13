/// Contract interaction layer for DealRegistry on Base Sepolia.
/// Uses viem for typed, safe contract calls.

import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  type Hex,
  type Address,
} from 'viem';
import { baseSepolia, sepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';

// DealRegistry ABI — only the functions/events we need
const DEAL_REGISTRY_ABI = parseAbi([
  'function createDeal(bytes32 dealId, address payer, address payee, uint256 amount) external',
  'function reportResult(bytes32 dealId, bool sufficient) external',
  'function deals(bytes32 dealId) external view returns (address payer, address payee, uint256 amount, uint8 status)',
  'event DealCreated(bytes32 indexed dealId, address indexed payer, address indexed payee, uint256 amount)',
  'event DealSettled(bytes32 indexed dealId)',
  'event DealInsufficient(bytes32 indexed dealId)',
]);

// Status enum matching the contract
export enum DealStatus {
  Pending = 0,
  Settled = 1,
  Insufficient = 2,
}

let publicClient: any = null;
let walletClient: any = null;

function getContractAddress(): Address | null {
  const addr = process.env.DEAL_REGISTRY_ADDRESS;
  if (!addr) return null;
  return addr as Address;
}

function getPublicClient(): any {
  if (!publicClient) {
    publicClient = createPublicClient({
      chain: sepolia,
      transport: http(process.env.RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'),
    });
  }
  return publicClient;
}

function getWalletClient(): any {
  if (!walletClient) {
    const privateKey = process.env.CRE_REPORTER_PRIVATE_KEY;
    if (!privateKey) return null;

    const account = privateKeyToAccount(privateKey as Hex);
    walletClient = createWalletClient({
      account,
      chain: sepolia,
      transport: http(process.env.RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'),
    });
  }
  return walletClient;
}

/**
 * Register a new deal on the DealRegistry contract.
 */
export async function createDealOnchain(
  dealId: Hex,
  payer: Address,
  payee: Address,
  amount: bigint,
): Promise<Hex> {
  console.log(`[CONTRACT] Creating deal ${dealId}: ${payer} -> ${payee}, amount: ${amount}`);

  const contractAddress = getContractAddress();
  const client = getWalletClient();

  if (!contractAddress || !client) {
    console.log(`[CONTRACT] ℹ️ DEAL_REGISTRY_ADDRESS or CRE_REPORTER_PRIVATE_KEY not configured in .env`);
    console.log(`[CONTRACT] Simulating onchain deal creation for dealId: ${dealId}`);
    return `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}` as Hex;
  }

  const hash = await client.writeContract({
    address: contractAddress,
    abi: DEAL_REGISTRY_ABI,
    functionName: 'createDeal',
    args: [dealId, payer, payee, amount],
  });

  console.log(`[CONTRACT] createDeal tx: ${hash}`);

  // Wait for confirmation
  const publicCli = getPublicClient();
  const receipt = await publicCli.waitForTransactionReceipt({ hash });
  console.log(`[CONTRACT] createDeal confirmed in block ${receipt.blockNumber}`);

  return hash;
}

/**
 * Report CRE workflow result to the DealRegistry contract.
 * Called by the backend after receiving the CRE simulation output.
 */
export async function reportResultOnchain(
  dealId: Hex,
  sufficient: boolean,
): Promise<Hex> {
  console.log(`[CONTRACT] Reporting result for deal ${dealId}: ${sufficient ? 'SETTLE' : 'INSUFFICIENT'}`);

  const contractAddress = getContractAddress();
  const client = getWalletClient();

  if (!contractAddress || !client) {
    console.log(`[CONTRACT] ℹ️ Simulating onchain reportResult for dealId: ${dealId} -> ${sufficient ? 'SETTLE' : 'INSUFFICIENT'}`);
    return `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}` as Hex;
  }

  const hash = await client.writeContract({
    address: contractAddress,
    abi: DEAL_REGISTRY_ABI,
    functionName: 'reportResult',
    args: [dealId, sufficient],
  });

  console.log(`[CONTRACT] reportResult tx: ${hash}`);

  const publicCli = getPublicClient();
  const receipt = await publicCli.waitForTransactionReceipt({ hash });
  console.log(`[CONTRACT] reportResult confirmed in block ${receipt.blockNumber}`);

  return hash;
}

/**
 * Read a deal's current status from the contract.
 */
export async function getDeal(dealId: Hex): Promise<{
  payer: Address;
  payee: Address;
  amount: bigint;
  status: DealStatus;
}> {
  const client = getPublicClient();
  const result = await client.readContract({
    address: getContractAddress(),
    abi: DEAL_REGISTRY_ABI,
    functionName: 'deals',
    args: [dealId],
  }) as [Address, Address, bigint, number];

  return {
    payer: result[0],
    payee: result[1],
    amount: result[2],
    status: result[3] as DealStatus,
  };
}

/**
 * Watch for DealSettled and DealInsufficient events.
 * Returns an unwatch function.
 */
export function watchDealEvents(
  onSettled: (dealId: Hex) => void,
  onInsufficient: (dealId: Hex) => void,
) {
  const client = getPublicClient();
  const contractAddress = getContractAddress();

  const unwatchSettled = client.watchContractEvent({
    address: contractAddress,
    abi: DEAL_REGISTRY_ABI,
    eventName: 'DealSettled',
    onLogs: (logs: any[]) => {
      for (const log of logs) {
        const dealId = (log as any).args?.dealId as Hex;
        if (dealId) onSettled(dealId);
      }
    },
  });

  const unwatchInsufficient = client.watchContractEvent({
    address: contractAddress,
    abi: DEAL_REGISTRY_ABI,
    eventName: 'DealInsufficient',
    onLogs: (logs: any[]) => {
      for (const log of logs) {
        const dealId = (log as any).args?.dealId as Hex;
        if (dealId) onInsufficient(dealId);
      }
    },
  });

  return () => {
    unwatchSettled();
    unwatchInsufficient();
  };
}
