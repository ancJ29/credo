import { sha256Hex, signUpSecretSchema } from '@credo/shared';

/** The key a sign-up leaves on the owner's phone: 32 random bytes in base64url, the secret, and the
 * SHA-256 hex of it, the only part that is sent. The secret is held by the phone and by no server
 * until the approval trades it. */
export async function makeSignUpKey(): Promise<{ secret: string; hash: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const secret = signUpSecretSchema.parse(
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', ''),
  );
  return { secret, hash: await sha256Hex(secret) };
}
