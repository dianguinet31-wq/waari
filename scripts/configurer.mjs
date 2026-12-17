// Pose quelques questions, crée vos clés et écrit public/js/config.js.
import { createInterface } from 'node:readline';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateKeys, signCode, verifyCode } from '../public/js/license.js';
import { updateVersion } from './version.mjs';

const configPath = fileURLToPath(new URL('../public/js/config.js', import.meta.url));
const secretDir = fileURLToPath(new URL('../secret/', import.meta.url));
const secretPath = `${secretDir}cle-secrete.txt`;
const { CONFIG } = await import(`../public/js/config.js?t=${Date.now()}`);

const rl = createInterface({ input: process.stdin, terminal: false });
const lines = rl[Symbol.asyncIterator]();
async function ask(question, current) {
  process.stdout.write(`${question}${current ? ` [${current}]` : ''} : `);
  const { value, done } = await lines.next();
  const answer = done ? '' : value.trim();
  if (answer === '-') return '';
  return answer || current;
}
async function askPrice(question, current) {
  for (;;) {
    const n = Number(String(await ask(question, String(current))).replace(/\s/g, ''));
    if (Number.isInteger(n) && n > 0) return n;
    console.log('Écrivez un nombre entier, par exemple 2000.');
  }
}

console.log('\nConfiguration de WAARI');
console.log('Entrée = garder la valeur entre crochets. « - » = effacer. Jamais de code secret Orange Money ici.\n');

const p = CONFIG.payments;
CONFIG.support = await ask('Votre numéro WhatsApp (ex : 76 12 34 56)', CONFIG.support);
p.orange = await ask('Numéro Orange Money qui reçoit les paiements', p.orange);
p.wave = await ask('Numéro Wave (Entrée si aucun)', p.wave);
p.moov = await ask('Numéro Moov Money (Entrée si aucun)', p.moov);
p.sama = await ask('Numéro Sama Money (Entrée si aucun)', p.sama);
p.cardLink = await ask('Lien de paiement par carte, commençant par https:// (Entrée si aucun)', p.cardLink);
if (p.cardLink && !p.cardLink.startsWith('https://')) {
  console.log('Lien ignoré : il doit commencer par https://');
  p.cardLink = '';
}
CONFIG.prices.monthly = await askPrice('Prix pour 1 mois en FCFA', CONFIG.prices.monthly);
CONFIG.prices.yearly = await askPrice('Prix pour 1 an en FCFA', CONFIG.prices.yearly);
rl.close();

// Les clés ne sont créées qu'une fois : les changer annulerait tous les codes déjà vendus.
let secret = existsSync(secretPath) ? readFileSync(secretPath, 'utf8').trim() : '';
const matches = async () => secret && CONFIG.publicKey
  && Boolean(await verifyCode(CONFIG.publicKey, 'TEST', await signCode(secret, 'TEST', 1)));

if (CONFIG.publicKey && !process.argv.includes('--nouvelle-cle')) {
  if (secret && !(await matches())) console.log('\nATTENTION : secret/cle-secrete.txt ne correspond pas à l’application.');
  if (!secret) console.log('\nClé existante conservée. Utilisez la copie de votre clé secrète.');
} else {
  const keys = await generateKeys();
  CONFIG.publicKey = keys.publicKey;
  secret = keys.secretKey;
  mkdirSync(secretDir, { recursive: true });
  writeFileSync(secretPath, `${secret}\n`, { mode: 0o600 });
}

writeFileSync(configPath, `// Ce fichier est écrit par « npm run configurer ». Ne le modifiez pas à la main.\nexport const CONFIG = ${JSON.stringify(CONFIG, null, 2)};\n`);
updateVersion();

console.log('\nConfiguration enregistrée.');
if (secret) {
  console.log('\n===== VOTRE CLÉ SECRÈTE (à copier et garder pour vous) =====\n');
  console.log(secret);
  console.log('\n=============================================================');
  console.log('Sans elle, vous ne pourrez plus créer de codes. Ne la partagez avec personne.\n');
}
