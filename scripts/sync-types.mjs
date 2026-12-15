import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const sourceDir = resolve(rootDir, 'packages', 'types', 'src');

const targets = process.argv.slice(2);
const pkgNames = targets.length > 0 ? targets : ['core', 'pro'];

for (const pkg of pkgNames) {
  const destDir = resolve(rootDir, 'packages', pkg, 'src', 'types');
  rmSync(destDir, { recursive: true, force: true });
  mkdirSync(destDir, { recursive: true });
  cpSync(sourceDir, destDir, { recursive: true });
  console.log(`[sync-types] Synced packages/types/src -> packages/${pkg}/src/types`);
}
