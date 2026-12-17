// Page réservée au propriétaire de WAARI : fabriquer les codes d'activation.
// La clé secrète reste dans ce navigateur ; elle n'est jamais envoyée sur Internet.
import { CONFIG } from './config.js';
import { signCode, verifyCode, normalizeDeviceId, epochDay, dayToDate } from './license.js';
import { $, render, actions, onSubmit, toast, confirmAsk, copyText, html } from './ui.js';
import { dateFr, whatsappLink, money } from './format.js';

const KEY = 'waari-admin-key';
const LIST = 'waari-admin-clients';
const view = $('#view');

const read = () => { try { return JSON.parse(localStorage.getItem(LIST)) ?? []; } catch { return []; } };
const write = (list) => localStorage.setItem(LIST, JSON.stringify(list));
const PLANS = { 1: CONFIG.prices.monthly, 3: CONFIG.prices.monthly * 3, 12: CONFIG.prices.yearly };

function addMonths(day, months) {
  const d = dayToDate(day);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), last));
  return epochDay(target);
}

function setup() {
  if (!CONFIG.publicKey) {
    render(view, html`<p class="status expire">L’application n’est pas encore configurée. Lancez « npm run configurer », puis publiez à nouveau.</p>`);
    return;
  }
  render(view, html`
    <h1>Votre clé secrète</h1>
    <p>Collez la clé affichée par « npm run configurer ». Faites-le uniquement sur <strong>votre</strong> téléphone.</p>
    <form novalidate>
      <label>Clé secrète<textarea name="key" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea></label>
      <button class="btn primary big">Enregistrer la clé</button>
    </form>`);
  onSubmit($('form', view), async (data) => {
    const secret = data.key.replace(/\s/g, '');
    let ok = false;
    try {
      ok = Boolean(await verifyCode(CONFIG.publicKey, 'TEST', await signCode(secret, 'TEST', 1)));
    } catch { /* clé illisible */ }
    if (!ok) throw new Error('Cette clé ne correspond pas à votre application.');
    localStorage.setItem(KEY, secret);
    main();
  });
}

function showCode(title, code, phone, message) {
  render($('#result', view), html`
    <h2>${title}</h2>
    <p class="code">${code}</p>
    <div class="stack">
      <button type="button" class="btn primary" data-action="copy" data-value="${code}">Copier le code</button>
      <a class="btn" target="_blank" rel="noopener" href="${phone ? whatsappLink(phone, message) : `https://wa.me/?text=${encodeURIComponent(message)}`}">Envoyer par WhatsApp</a>
    </div>`);
  $('#result', view).scrollIntoView();
}

function main() {
  if (!localStorage.getItem(KEY)) { setup(); return; }
  const today = epochDay(Date.now());
  const clients = read().sort((a, b) => a.until - b.until);
  render(view, html`
    <form novalidate class="panel">
      <label>Identifiant du téléphone du client<input name="device" placeholder="WR-XXXX-XXXX" autocapitalize="characters" autocomplete="off"></label>
      <div class="grid2">
        <label>Nom du client<input name="name" autocomplete="off"></label>
        <label>Son WhatsApp<input name="phone" type="tel" autocomplete="off"></label>
      </div>
      <label>Durée payée<select name="months">${Object.entries(PLANS).map(([m, price]) => html`<option value="${m}">${m === '12' ? '1 an' : `${m} mois`} (${money(price)})</option>`)}</select></label>
      <button class="btn primary big" value="activate">Créer le code d’activation</button>
      <button class="btn" value="reset">Code patron oublié : débloquer</button>
    </form>
    <div id="result"></div>
    <h2>Abonnés (${clients.length})</h2>
    <ul class="history">${clients.length ? clients.map((c) => html`<li>
      <span class="grow">${c.name || c.device}<small>${c.device}</small>
        <small class="${c.until < today ? 'neg' : c.until - today <= 7 ? 'neg' : 'pos'}">${c.until < today ? 'Terminé le' : 'Jusqu’au'} ${dateFr(dayToDate(c.until))}</small></span>
      <button type="button" class="btn" data-action="renew" data-id="${c.device}">Renouveler</button></li>`)
      : html`<li class="empty">Aucun abonné pour le moment.</li>`}</ul>
    <p class="muted">Cette liste est gardée sur ce téléphone seulement.</p>
    <button type="button" class="btn danger" data-action="forget">Retirer la clé de ce téléphone</button>`);

  const form = $('form', view);
  actions(view, {
    copy: ({ value }) => copyText(value),
    renew: ({ id }) => {
      const c = read().find((x) => x.device === id);
      form.device.value = c.device;
      form.name.value = c.name;
      form.phone.value = c.phone;
      form.scrollIntoView();
      toast('Choisissez la durée puis créez le code');
    },
    forget: async () => {
      if (!(await confirmAsk('Retirer la clé ? Gardez-en une copie ailleurs avant.', 'Retirer', true))) return;
      localStorage.removeItem(KEY);
      main();
    },
  });
  onSubmit(form, async (data, button) => {
    const device = normalizeDeviceId(data.device);
    if (!device) throw new Error('Identifiant incorrect. Il ressemble à WR-7K3M-9QXA.');
    const secret = localStorage.getItem(KEY);
    const day = epochDay(Date.now());
    if (button?.value === 'reset') {
      const code = await signCode(secret, device, day, 'R1');
      showCode('Code de déblocage (valable aujourd’hui)', code, data.phone,
        `Code de déblocage WAARI, à coller dans « Abonnement » :\n\n${code}`);
      return;
    }
    const list = read();
    const old = list.find((c) => c.device === device);
    // Un renouvellement anticipé s'ajoute aux jours restants.
    const until = addMonths(Math.max(day, old?.until ?? 0), Number(data.months));
    const code = await signCode(secret, device, until);
    const client = { device, name: data.name.trim() || old?.name || '', phone: data.phone.trim() || old?.phone || '', until };
    write([...list.filter((c) => c.device !== device), client]);
    main();
    showCode(`Valable jusqu’au ${dateFr(dayToDate(until))}`, code, client.phone,
      `Merci ! Voici votre code WAARI, valable jusqu’au ${dateFr(dayToDate(until))}. Collez-le dans « Abonnement » :\n\n${code}`);
  });
}

main();
