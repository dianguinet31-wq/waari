// Démarrage et navigation.
import { app, channel, commit, refreshLicense, isOwner, hashPin } from './context.js';
import { load } from './store.js';
import { createState } from './core.js';
import { makeDeviceId } from './license.js';
import { dayKey } from './format.js';
import { $, $$, sheet, closeSheets, toast, onSubmit, html } from './ui.js';
import './install.js';
import { viewHome } from './views/home.js';
import { viewSell, clearCart } from './views/sell.js';
import { viewStock } from './views/stock.js';
import { viewDebts } from './views/debts.js';
import { viewSales, viewPurchases, viewInventory, viewExpenses } from './views/history.js';
import { viewMenu, viewReports, viewSettings, viewBackup, viewSubscription, viewHelp } from './views/more.js';

const ROUTES = {
  accueil: { view: viewHome, tab: 'accueil' },
  vendre: { view: viewSell, tab: 'vendre' },
  stock: { view: viewStock, tab: 'stock' },
  dettes: { view: viewDebts, tab: 'dettes' },
  plus: { view: viewMenu, tab: 'plus' },
  ventes: { view: viewSales, tab: 'plus' },
  achats: { view: viewPurchases, tab: 'plus', owner: true },
  inventaire: { view: viewInventory, tab: 'plus', owner: true },
  depenses: { view: viewExpenses, tab: 'plus', owner: true },
  rapports: { view: viewReports, tab: 'plus', owner: true },
  reglages: { view: viewSettings, tab: 'plus', owner: true },
  sauvegarde: { view: viewBackup, tab: 'plus', owner: true },
  abonnement: { view: viewSubscription, tab: 'plus' },
  aide: { view: viewHelp, tab: 'plus' },
};

let shownDay = '';
/** Vrai si un panneau est ouvert ou si une saisie est en cours. */
const busy = () => Boolean(document.querySelector('dialog[open]'))
  || $$('#view input, #view textarea').some((i) => i.value !== i.defaultValue);

function show() {
  if (!app.state) return;
  shownDay = dayKey(Date.now());
  const name = location.hash.slice(1);
  let route = ROUTES[name] ?? ROUTES.accueil;
  if (route.owner && !isOwner()) route = ROUTES.accueil;
  closeSheets();

  $('#shop').textContent = app.state.shop.name || 'WAARI';
  const lock = $('#lock');
  lock.hidden = !app.state.settings.pinHash;
  lock.textContent = app.unlocked ? 'Verrouiller' : 'Mode patron';
  $$('nav a').forEach((a) => {
    if (a.dataset.tab === route.tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  // Un élément neuf à chaque écran : aucun ancien gestionnaire ne reste.
  const view = document.createElement('main');
  view.id = 'view';
  $('#view').replaceWith(view);
  route.view(view);
  window.scrollTo(0, 0);
}
app.refresh = show;

function askPin() {
  const s = sheet('Code patron', html`<form novalidate>
    <label>Code<input name="pin" type="password" inputmode="numeric" autocomplete="off"></label>
    <button class="btn primary big">Ouvrir</button>
    <p class="muted">Code oublié ? Voir « Aide ».</p></form>`);
  onSubmit($('form', s.el), async (data) => {
    const { pinHash, pinSalt } = app.state.settings;
    if (await hashPin(data.pin, pinSalt) !== pinHash) throw new Error('Code incorrect.');
    app.unlocked = true;
    show();
  });
}

async function start() {
  if (!globalThis.crypto?.subtle) throw new Error('Ouvrez WAARI avec une adresse qui commence par https://');
  app.state = (await load()) ?? createState();
  // Demande au téléphone de ne pas effacer les données quand la mémoire manque.
  navigator.storage?.persist?.();
  await commit((st) => {
    const now = new Date().toISOString();
    st.device.id ??= makeDeviceId();
    st.device.installedAt ??= now;
    if (!st.device.lastSeenAt || now > st.device.lastSeenAt) st.device.lastSeenAt = now;
  });
  await refreshLicense();

  $('#lock').addEventListener('click', () => {
    if (app.unlocked) { app.unlocked = false; clearCart(); show(); toast('Mode vendeur'); } else askPin();
  });
  window.addEventListener('hashchange', show);
  // Une autre fenêtre a changé les données : on les relit.
  channel?.addEventListener('message', async () => {
    app.state = await load();
    await refreshLicense();
    if (!busy()) show();
  });
  // Au retour sur l'application, la date et l'abonnement sont revérifiés.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    const before = app.license.state;
    await refreshLicense();
    if ((before !== app.license.state || shownDay !== dayKey(Date.now())) && !busy()) show();
  });
  show();
  registerServiceWorker();
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const offer = (worker) => {
    const bar = $('#update');
    bar.hidden = false;
    bar.onclick = () => worker.postMessage('skip');
  };
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) location.reload(); });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
      });
    });
  }).catch(() => {});
}

start().catch((error) => {
  console.error(error);
  $('#view').textContent = `WAARI ne peut pas démarrer : ${error.message}`;
});
