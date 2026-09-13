import { PrivyClient } from '@privy-io/node';

// Privy client singleton — used across all backend modules.
// Uses @privy-io/node (the current, non-deprecated SDK).
// Docs: https://docs.privy.io/basics/nodeJS/setup

let privyClient: PrivyClient | null = null;

export function getPrivyClient(): PrivyClient {
  if (!privyClient) {
    const appId = process.env.PRIVY_APP_ID;
    const appSecret = process.env.PRIVY_APP_SECRET;

    if (!appId || !appSecret) {
      throw new Error(
        'Missing PRIVY_APP_ID or PRIVY_APP_SECRET in environment. ' +
        'Copy .env.example to .env and fill in your Privy credentials.'
      );
    }

    // @privy-io/node uses object-style constructor
    privyClient = new PrivyClient({
      appId,
      appSecret,
    });
  }
  return privyClient;
}
