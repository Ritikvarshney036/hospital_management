// Creates the Argon2id hash for the admin password.
//
//   npm run hash-password
//
// Then save the printed hash as a Cloudflare secret:
//   npx wrangler secret put ADMIN_PASSWORD_HASH
//
// The password itself is never stored anywhere.

import { argon2id } from '@noble/hashes/argon2.js';
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';

// OWASP recommended Argon2id settings: 19 MiB memory, 2 iterations, 1 lane
const PARAMS = { m: 19456, t: 2, p: 1, dkLen: 32 };

const b64 = (bytes) => Buffer.from(bytes).toString('base64').replace(/=+$/, '');

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (a) => (rl.close(), resolve(a))));
}

const password = process.argv[2] ?? (await ask('New admin password: '));
if (!password || password.length < 10) {
  console.error('Please use a password of at least 10 characters.');
  process.exit(1);
}

const salt = randomBytes(16);
const hash = argon2id(password, salt, PARAMS);
const phc = `$argon2id$v=19$m=${PARAMS.m},t=${PARAMS.t},p=${PARAMS.p}$${b64(salt)}$${b64(hash)}`;

console.log('\nArgon2id hash (copy the whole line):\n');
console.log(phc);
console.log('\nSave it on Cloudflare with:  npx wrangler secret put ADMIN_PASSWORD_HASH\n');
