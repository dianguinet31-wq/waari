// État partagé de l'application.
import { save } from './store.js';
import { licenseStatus } from './license.js';
import { CONFIG } from './config.js';
import { toast } from './ui.js';

export const app = { state: null, license: null, unlocked: false, refresh: () => {} };
export const channel = 'BroadcastChannel' in window ? new BroadcastChannel('waari') : null;

let queue = Promise.resolve();

/** Applique un changement sur une copie, l'enregistre, puis seulement l'affiche. */
export function commit(change) {
  const run = queue.then(async () => {
    const draft = structuredClone(app.state);
    const result = change(draft);
    await save(draft);
    app.state = draft;
    channel?.postMessage('saved');
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

export async function refreshLicense() {
  app.license = await licenseStatus(app.state.device, CONFIG.publicKey);
}

export const isOwner = () => !app.state.settings.pinHash || app.unlocked;

/** Bloque les ajouts quand l'abonnement est terminé (la consultation reste libre). */
export function canWrite() {
  if (app.license.state !== 'expire') return true;
  toast('Votre période est terminée. Activez votre abonnement pour continuer.', 'error');
  location.hash = '#abonnement';
  return false;
}

export async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
