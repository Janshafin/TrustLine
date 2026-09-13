# TrustLine Security Audit Checklist

Before declaring the project ready for live judging, we audited the following security constraints:

- `[x]` **No Private Keys in Source**: All wallet generation and transaction signing is handled by Privy's Server Wallets API. No private keys are ever held, generated, or logged by the TrustLine backend.
- `[x]` **No Secrets in Git**: `PRIVY_APP_ID` and `PRIVY_APP_SECRET` are strictly read from `.env`. The `.gitignore` has been verified to include `.env`.
- `[x]` **No Unrestricted Wallet Signer**: The Privy wallet is not a generic signer. It is bound by a policy engine (see `privy/policy.ts`) that restricts it to `eth_sendTransaction`.
- `[x]` **No Unlimited Spending**: The Privy policy strictly caps the transaction `value` to the exact deal amount in wei.
- `[x]` **No Arbitrary Recipient**: The Privy policy strictly allowlists the `to` address to be the deal's payee.
- `[x]` **No Replay / Duplicate Settlement**: `verify-and-pay.ts` requires a `referenceId` in the payload, which is hashed into the onchain `dealId`. Duplicate requests are blocked with a `409 Conflict` (Idempotency check).
- `[x]` **No Floating-Point Money Handling**: All USD-to-ETH conversions use precise `BigInt` arithmetic to prevent floating-point precision loss before submitting the transaction to the network.
- `[x]` **Correct Network**: The system is hardcoded to Base Sepolia (Chain ID 84532) for the hackathon testnet.
