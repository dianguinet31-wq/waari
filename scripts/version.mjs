// Met à jour la liste des fichiers hors connexion et le numéro de version (sw.js).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/', import.meta.url));

export function updateVersion() {
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => relative(root, join(e.parentPath, e.name)).replaceAll('\\', '/'))
    .filter((f) => f !== 'sw.js' && f !== 'index.html')
    .sort();
  const hash = createHash('sha256');
  for (const f of ['index.html', ...files]) hash.update(f).update(readFileSync(join(root, f)));
  const version = `waari-${hash.digest('hex').slice(0, 10)}`;
  const sw = readFileSync(join(root, 'sw.js'), 'utf8')
    .replace(/const VERSION = .*;/, `const VERSION = '${version}';`)
    .replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(['./', ...files])};`);
  writeFileSync(join(root, 'sw.js'), sw);
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Version préparée : ${updateVersion()}`);
