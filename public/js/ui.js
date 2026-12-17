// Petits composants d'écran partagés.
import { html, parseNumber } from './format.js';
export { html, parseNumber };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function render(el, content) {
  el.innerHTML = String(content);
}

/** Relie les clics : <button data-action="nom" data-id="…"> appelle handlers.nom(data, bouton). */
export function actions(root, handlers) {
  root.onclick = (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || !root.contains(target)) return;
    const handler = handlers[target.dataset.action];
    if (handler) {
      event.preventDefault();
      Promise.resolve(handler(target.dataset, target)).catch((error) => toast(error.message, 'error'));
    }
  };
}

let toastTimer;
export function toast(message, type = 'ok') {
  const el = $('#toast');
  el.textContent = message;
  el.className = `show ${type}`;
  // Au premier plan, même devant un panneau ouvert.
  const openSheet = $$('dialog[open]').at(-1);
  (openSheet ?? document.body).append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; document.body.append(el); }, type === 'error' ? 4500 : 2500);
}

/** Panneau qui monte du bas. Retourne { el, close }. */
export function sheet(title, content) {
  const el = document.createElement('dialog');
  el.className = 'sheet';
  render(el, html`
    <header class="sheet-head"><h2>${title}</h2><button type="button" class="icon-btn" data-close aria-label="Fermer">✕</button></header>
    <div class="sheet-body">${content}</div>`);
  document.body.append(el);
  const close = () => {
    const t = $('#toast', el);
    if (t) document.body.append(t);
    if (el.open) el.close();
    el.remove();
  };
  $('[data-close]', el).addEventListener('click', close);
  el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  el.showModal();
  return { el, close, body: $('.sheet-body', el) };
}

export function closeSheets() {
  const t = $('#toast');
  if (t) document.body.append(t);
  $$('dialog').forEach((d) => { if (d.open) d.close(); d.remove(); });
}

export function confirmAsk(message, okLabel = 'Confirmer', danger = false) {
  return new Promise((resolve) => {
    const s = sheet('Confirmation', html`
      <p class="lead">${message}</p>
      <div class="row">
        <button type="button" class="btn" data-no>Retour</button>
        <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-yes>${okLabel}</button>
      </div>`);
    const done = (value) => { s.close(); resolve(value); };
    $('[data-no]', s.el).onclick = () => done(false);
    $('[data-yes]', s.el).onclick = () => done(true);
    $('[data-close]', s.el).addEventListener('click', () => resolve(false));
    s.el.addEventListener('cancel', () => resolve(false));
  });
}

/** Envoie un formulaire sans recharger la page et affiche les erreurs. */
export function onSubmit(form, handler) {
  let busy = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    try {
      await handler(Object.fromEntries(new FormData(form)), event.submitter);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      busy = false;
    }
  });
}

/** Champ numérique tapé librement : renvoie '' si vide, lève une erreur si illisible. */
export function num(value, label) {
  if (String(value ?? '').trim() === '') return '';
  const n = parseNumber(value);
  if (!Number.isFinite(n)) throw new Error(`${label} : « ${value} » n’est pas un nombre.`);
  return n;
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast('Copié');
  } catch {
    toast('Copie impossible : maintenez le doigt sur le texte.', 'error');
  }
}

export function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Lecture d'un code-barres avec la caméra (Chrome sur Android). */
export const canScan = () => 'BarcodeDetector' in window && Boolean(navigator.mediaDevices?.getUserMedia);

export async function scanBarcode() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch {
    toast('Caméra refusée ou indisponible.', 'error');
    return null;
  }
  return new Promise((resolve) => {
    const s = sheet('Scanner le code-barres', html`<video class="scanner" playsinline muted></video><p class="muted">Placez le code devant la caméra.</p>`);
    const video = $('video', s.el);
    let active = true;
    const stop = (value) => {
      if (!active) return;
      active = false;
      stream.getTracks().forEach((t) => t.stop());
      s.close();
      resolve(value);
    };
    $('[data-close]', s.el).addEventListener('click', () => stop(null));
    s.el.addEventListener('cancel', () => stop(null));
    video.srcObject = stream;
    video.play().catch(() => {});
    const detector = new window.BarcodeDetector();
    const tick = async () => {
      if (!active) return;
      try {
        const [found] = await detector.detect(video);
        if (found) { stop(found.rawValue); return; }
      } catch { /* image pas encore prête */ }
      setTimeout(tick, 250);
    };
    tick();
  });
}
