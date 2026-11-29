// Creates the ADMIN_PASSWORD_HASH secret. The password itself is never stored.
//
// Format (works on the Cloudflare Workers FREE plan):
//   $argon2id-sha256$v=19$m=19456,t=2,p=1$<salt>$<SHA-256(Argon2id(password, salt))>
// At login the browser runs Argon2id and sends the result; the server only does SHA-256.
//
//   npm run hash-password              -> prints the hash
//   npm run hash-password -- --save    -> also writes it into secrets.production.json
//                                         (for: npx wrangler deploy --secrets-file secrets.production.json)
//
// The password is typed hidden (nothing shows on screen) and asked twice.

import { argon2id } from '@noble/hashes/argon2.js';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import readline from 'node:readline';

// OWASP recommended Argon2id settings: 19 MiB memory, 2 iterations, 1 lane
const PARAMS = { m: 19456, t: 2, p: 1, dkLen: 32 };
const SECRETS_FILE = 'secrets.production.json';
const save = process.argv.includes('--save');

const b64 = (bytes) => Buffer.from(bytes).toString('base64');

// Prompt without echoing the typed characters
function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = false;
    rl._writeToOutput = (s) => {
      if (!rl.stdoutMuted) rl.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl.stdoutMuted = true;
  });
}

const password = await askHidden('New admin password (hidden): ');
if (!password || password.length < 10) {
  console.error('Please use a password of at least 10 characters.');
  process.exit(1);
}
if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  console.error('Please use letters and numbers (a symbol is even better).');
  process.exit(1);
}
const again = await askHidden('Type it again (hidden): ');
if (again !== password) {
  console.error('The two passwords do not match. Nothing was changed.');
  process.exit(1);
}

const salt = randomBytes(16);
const key = argon2id(password, salt, PARAMS); // same calculation the browser does at login
const digest = createHash('sha256').update(key).digest();
const phc = `$argon2id-sha256$v=19$m=${PARAMS.m},t=${PARAMS.t},p=${PARAMS.p}$${b64(salt)}$${b64(digest)}`;

if (save) {
  const data = existsSync(SECRETS_FILE) ? JSON.parse(readFileSync(SECRETS_FILE, 'utf8')) : {};
  data.ADMIN_PASSWORD_HASH = phc;
  if (!data.SESSION_SECRET) data.SESSION_SECRET = randomBytes(32).toString('base64url');
  writeFileSync(SECRETS_FILE, JSON.stringify(data, null, 2) + '\n');
  console.log(`\n✔ Saved the hash into ${SECRETS_FILE} (this file is git-ignored).`);
  console.log(`  Deploy with:  npm run build && npx wrangler deploy --secrets-file ${SECRETS_FILE}`);
  console.log(`  Then delete ${SECRETS_FILE}.\n`);
} else {
  console.log('\nADMIN_PASSWORD_HASH value (copy the whole line):\n');
  console.log(phc);
  console.log('\nSave it on Cloudflare as the secret ADMIN_PASSWORD_HASH (paste as-is, no backslashes),');
  console.log('or in .env for local use (write every $ as \\$).\n');
}
