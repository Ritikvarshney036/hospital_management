// Turns the admin password into the login key, IN THE BROWSER.
// Argon2id (19 MiB, 2 passes) is deliberately slow, so it runs here instead of on the
// server (Cloudflare Workers Free plan allows only 10 ms CPU per request).
// The password itself is never sent anywhere.
import { argon2idAsync } from '@noble/hashes/argon2.js';

const b64ToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bytesToB64 = (bytes) => btoa(String.fromCharCode(...bytes));

export async function deriveLoginKey(password, params) {
  const key = await argon2idAsync(new TextEncoder().encode(password), b64ToBytes(params.salt), {
    m: params.m,
    t: params.t,
    p: params.p,
    dkLen: params.dkLen,
    asyncTick: 10, // let the page repaint while it works
  });
  return bytesToB64(key);
}
