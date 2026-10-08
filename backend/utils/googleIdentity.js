import { createPublicKey } from 'node:crypto';
import jwt from 'jsonwebtoken';

let cachedKeys;
let expiresAt = 0;
let pendingKeys;

async function googleKeys() {
  if (cachedKeys && Date.now() < expiresAt) return cachedKeys;
  if (!pendingKeys) {
    pendingKeys = (async () => {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error('Google identity service unavailable.');
      const data = await response.json();
      if (!Array.isArray(data.keys)) throw new Error('Invalid Google key response.');
      cachedKeys = data.keys;
      expiresAt = Date.now() + 60 * 60 * 1000;
      return cachedKeys;
    })().finally(() => { pendingKeys = null; });
  }
  return pendingKeys;
}

export function verifyGoogleClaims(credential, keys, clientId) {
  const decoded = jwt.decode(credential, { complete: true });
  if (!decoded || decoded.header.alg !== 'RS256') throw new Error('Invalid Google credential.');
  const key = keys.find(item => item.kid === decoded.header.kid && item.kty === 'RSA');
  if (!key) throw new Error('Unknown Google signing key. Try again shortly.');
  const claims = jwt.verify(credential, createPublicKey({ key, format: 'jwk' }), {
    algorithms: ['RS256'], audience: clientId,
    issuer: ['accounts.google.com', 'https://accounts.google.com'],
  });
  if (typeof claims !== 'object' || !claims.sub || !claims.exp || claims.email_verified !== true
      || typeof claims.email !== 'string') throw new Error('Google email verification is required.');
  // Google is authoritative for Gmail and managed Workspace addresses. For
  // third-party mailboxes users must use the existing email/OTP flow.
  if (!claims.email.toLowerCase().endsWith('@gmail.com') && !claims.hd) {
    throw new Error('Please use email sign-up for this address, or a Gmail/Google Workspace account.');
  }
  return claims;
}

export async function verifyGoogleCredential(credential) {
  return verifyGoogleClaims(credential, await googleKeys(), process.env.GOOGLE_CLIENT_ID);
}
