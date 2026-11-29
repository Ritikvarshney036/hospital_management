// Downloads a full SQL backup of the LIVE Cloudflare D1 database into ./backups/
//
//   npm run db:backup
//
// Keep the files somewhere safe (they contain all bills, stock and stockists).
// ./backups is in .gitignore so backups are never committed.
//
// Restore (only if needed!) into a database:
//   npx wrangler d1 execute hospital-medicines --remote --file backups/<file>.sql
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

mkdirSync('backups', { recursive: true });
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const file = `backups/hospital-medicines-${stamp}.sql`;

const result = spawnSync('npx', ['wrangler', 'd1', 'export', 'hospital-medicines', '--remote', `--output=${file}`], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (result.status === 0) console.log(`\nBackup saved: ${file}`);
process.exit(result.status ?? 1);
