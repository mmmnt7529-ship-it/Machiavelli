import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export function loadConfig() {
  return JSON.parse(readFileSync(join(root, 'config', 'market-rules.json'), 'utf8'));
}
