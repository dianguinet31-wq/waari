// Essai gratuit et codes d'activation signés (ECDSA P-256).
// L'application ne contient que la clé PUBLIQUE : elle peut vérifier un code, pas en fabriquer.

export const TRIAL_DAYS = 30;
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const ALGO = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const subtle = () => globalThis.crypto.subtle;

export const epochDay = (date) => Math.floor(new Date(date).getTime() / 86400000);
export const dayToDate = (day) => new Date(day * 86400000);

export function makeDeviceId() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `WR-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

export function normalizeDeviceId(value) {
  const clean = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^WR/, '');
  if (clean.length !== 8 || [...clean].some((c) => !ALPHABET.includes(c))) return null;
  return `WR-${clean.slice(0, 4)}-${clean.slice(4)}`;
}

const toB64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function generateKeys() {
  const pair = await subtle().generateKey(ALGO, true, ['sign', 'verify']);
  const publicKey = toB64(new Uint8Array(await subtle().exportKey('raw', pair.publicKey)));
  const jwk = await subtle().exportKey('jwk', pair.privateKey);
  return { publicKey, secretKey: `${jwk.d}.${jwk.x}.${jwk.y}` };
}

async function importSecret(secretKey) {
  const [d, x, y] = String(secretKey).trim().split('.');
  if (!d || !x || !y) throw new Error('Clé secrète incomplète.');
  return subtle().importKey('jwk', { kty: 'EC', crv: 'P-256', d, x, y }, ALGO, false, ['sign']);
}

const message = (kind, deviceId, day) => new TextEncoder().encode(`WAARI1|${kind}|${deviceId}|${day}`);

/** kind : « W1 » abonnement (day = dernier jour valable), « R1 » déblocage du code patron (day = aujourd'hui). */
export async function signCode(secretKey, deviceId, day, kind = 'W1') {
  const key = await importSecret(secretKey);
  const signature = new Uint8Array(await subtle().sign(SIGN, key, message(kind, deviceId, day)));
  const bytes = new Uint8Array(2 + signature.length);
  bytes.set([day >> 8, day & 255]);
  bytes.set(signature, 2);
  return `${kind}.${toB64(bytes)}`;
}

/** Retourne { kind, day } si le code est authentique pour ce téléphone, sinon null. */
export async function verifyCode(publicKey, deviceId, code) {
  try {
    const clean = String(code ?? '').replace(/\s/g, '');
    const [kind, body] = clean.split('.');
    if (!publicKey || !['W1', 'R1'].includes(kind)) return null;
    const bytes = fromB64(body);
    if (bytes.length !== 66) return null;
    const day = (bytes[0] << 8) | bytes[1];
    const key = await subtle().importKey('raw', fromB64(publicKey), ALGO, false, ['verify']);
    const ok = await subtle().verify(SIGN, key, bytes.slice(2), message(kind, deviceId, day));
    return ok ? { kind, day } : null;
  } catch {
    return null;
  }
}

/** état : « actif » (abonné), « essai » ou « expire ». */
export async function licenseStatus(device, publicKey, now = Date.now()) {
  // Si la date du téléphone est reculée, on garde la plus récente déjà vue.
  const today = Math.max(epochDay(now), epochDay(device.lastSeenAt ?? now));
  const licence = device.licenseCode ? await verifyCode(publicKey, device.id, device.licenseCode) : null;
  if (licence?.kind === 'W1' && today <= licence.day) {
    return { state: 'actif', daysLeft: licence.day - today + 1, until: dayToDate(licence.day) };
  }
  const trialLast = epochDay(device.installedAt ?? now) + TRIAL_DAYS - 1;
  if (today <= trialLast && !licence) {
    return { state: 'essai', daysLeft: trialLast - today + 1, until: dayToDate(trialLast) };
  }
  return { state: 'expire', daysLeft: 0, until: dayToDate(licence ? licence.day : trialLast) };
}
