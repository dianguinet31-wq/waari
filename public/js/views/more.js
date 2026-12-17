// Menu, rapports, réglages, sauvegarde, abonnement et aide.
import { app, commit, canWrite, isOwner, hashPin, refreshLicense } from '../context.js';
import { $, render, actions, sheet, toast, confirmAsk, onSubmit, num, html, copyText, download } from '../ui.js';
import { money, qty, dayKey, dateFr, dateTimeFr, whatsappLink } from '../format.js';
import {
  report, stockValue, activeProducts, createState, makeBackup, parseBackup, toCsv, methodLabel, newId,
} from '../core.js';
import { verifyCode, epochDay } from '../license.js';
import { CONFIG } from '../config.js';
import { addExamples } from '../demo.js';
import { install } from '../install.js';

const back = html`<a class="back" href="#plus">Retour au menu</a>`;

export function viewMenu(el) {
  const owner = isOwner();
  const link = (href, title, text) => html`<li><a class="item" href="${href}"><span class="grow"><strong>${title}</strong><small>${text}</small></span></a></li>`;
  render(el, html`<div class="page-head"><h1>Menu</h1></div>
    <ul class="list">
      ${link('#ventes', 'Ventes', 'Reçus et historique')}
      ${owner ? [
        link('#achats', 'Achats', 'Marchandise reçue'),
        link('#inventaire', 'Inventaire', 'Compter et corriger le stock'),
        link('#depenses', 'Dépenses', 'Loyer, transport, salaires'),
        link('#rapports', 'Rapports', 'Bénéfice, caisse, meilleurs produits'),
        link('#sauvegarde', 'Sauvegarde', 'Protéger vos données'),
        link('#reglages', 'Ma boutique', 'Nom, code patron, installation'),
      ] : ''}
      ${link('#abonnement', 'Abonnement', app.license.state === 'actif' ? `Actif jusqu’au ${dateFr(app.license.until)}` : app.license.state === 'essai' ? `Essai : ${app.license.daysLeft} jours restants` : 'Terminé')}
      ${link('#aide', 'Aide', 'Comment utiliser WAARI')}
    </ul>`);
  actions(el, {});
}

let period = 'today';
let custom = { from: '', to: '' };
function periodRange() {
  const now = new Date();
  const today = dayKey(now);
  if (period === 'week') return [dayKey(now.getTime() - 6 * 86400000), today];
  if (period === 'month') return [dayKey(new Date(now.getFullYear(), now.getMonth(), 1)), today];
  if (period === 'last') return [dayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)), dayKey(new Date(now.getFullYear(), now.getMonth(), 0))];
  if (period === 'custom') return [custom.from || today, custom.to || today];
  return [today, today];
}

export function viewReports(el) {
  const redraw = () => viewReports(el);
  const [from, to] = periodRange();
  const r = report(app.state, from, to);
  const chips = [['today', 'Aujourd’hui'], ['week', '7 jours'], ['month', 'Ce mois'], ['last', 'Mois dernier'], ['custom', 'Choisir']];
  const row = (label, value, cls = '') => html`<div class="${cls}"><dt>${label}</dt><dd>${money(value)}</dd></div>`;
  render(el, html`${back}<div class="page-head"><h1>Rapports</h1></div>
    <div class="chips">${chips.map(([id, label]) => html`<button type="button" class="chip-btn ${period === id ? 'on' : ''}" data-action="period" data-id="${id}">${label}</button>`)}</div>
    ${period === 'custom' ? html`<div class="grid2"><label>Du<input type="date" id="from" value="${from}"></label><label>Au<input type="date" id="to" value="${to}"></label></div>` : ''}
    <dl class="sum">
      ${row(`Ventes (${r.salesCount})`, r.revenue)}
      ${row('Coût des produits vendus', -r.costOfGoods)}
      ${row('Bénéfice brut', r.grossProfit, 'line')}
      ${row('Dépenses', -r.expenses)}
      ${row('Pertes et écarts de stock', -r.losses)}
      ${row('Bénéfice net', r.netProfit, 'line strong')}
    </dl>
    <dl class="sum">
      ${row('Vendu à crédit', r.creditGiven)}
      ${row('Achats de marchandise', r.purchases)}
      ${row('Valeur du stock aujourd’hui', stockValue(app.state))}
    </dl>
    <h2>Caisse par moyen de paiement</h2>
    ${Object.keys(r.cash).length ? html`<table><thead><tr><th>Moyen</th><th>Entré</th><th>Sorti</th><th>Solde</th></tr></thead><tbody>
      ${Object.entries(r.cash).map(([m, c]) => html`<tr><td>${methodLabel(m)}</td><td>${money(c.in)}</td><td>${money(c.out)}</td><td><strong>${money(c.in - c.out)}</strong></td></tr>`)}
    </tbody></table>` : html`<p class="empty">Aucun mouvement d’argent sur cette période.</p>`}
    <h2>Meilleurs produits</h2>
    <ul class="history">${r.top.length ? r.top.map((t) => html`<li><span class="grow">${t.name}<small>${qty(t.qty)} vendus</small></span><span>${money(t.total)}</span></li>`) : html`<li class="empty">Rien à afficher.</li>`}</ul>
    <div class="stack">
      <button type="button" class="btn" data-action="csvSales">Exporter les ventes (Excel)</button>
      <button type="button" class="btn" data-action="csvStock">Exporter le stock (Excel)</button>
    </div>`);
  for (const id of ['from', 'to']) {
    const input = $(`#${id}`, el);
    if (input) input.onchange = () => { custom = { from: $('#from', el).value, to: $('#to', el).value }; redraw(); };
  }
  actions(el, {
    period: ({ id }) => { period = id; redraw(); },
    csvSales: () => {
      const rows = [['Date', 'Reçu', 'Produit', 'Quantité', 'Unité', 'Prix', 'Total ligne', 'Paiement', 'Remise sur le reçu']];
      for (const s of app.state.sales) {
        const day = dayKey(s.date);
        if (s.cancelledAt || day < from || day > to) continue;
        s.items.forEach((l, i) => rows.push([dateTimeFr(s.date), s.no, l.name, l.units, l.unit, l.unitPrice, l.total, methodLabel(s.method), i ? 0 : s.discount]));
      }
      download(`waari-ventes-${from}-${to}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
    },
    csvStock: () => {
      const rows = [['Produit', 'Catégorie', 'Stock', 'Unité', "Prix d'achat", 'Prix de vente', 'Alerte', 'Code-barres']];
      for (const p of activeProducts(app.state)) rows.push([p.name, p.category, p.stock, p.unit, p.cost, p.price, p.minStock, p.barcode]);
      download(`waari-stock-${dayKey(Date.now())}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
    },
  });
}

export function viewSettings(el) {
  const redraw = () => viewSettings(el);
  const { shop, settings } = app.state;
  render(el, html`${back}<div class="page-head"><h1>Ma boutique</h1></div>
    <form class="panel" novalidate>
      <label>Nom de la boutique<input name="name" value="${shop.name}"></label>
      <label>Téléphone<input name="phone" type="tel" value="${shop.phone}"></label>
      <label>Adresse ou quartier<input name="address" value="${shop.address}"></label>
      <button class="btn primary big">Enregistrer</button>
    </form>
    <h2>Code patron</h2>
    <p class="muted">Avec un code, vos employés peuvent vendre mais ne voient ni vos bénéfices ni vos réglages.</p>
    <div class="stack">
      <button type="button" class="btn" data-action="pin">${settings.pinHash ? 'Changer le code' : 'Créer un code patron'}</button>
      ${settings.pinHash ? html`<button type="button" class="btn danger" data-action="nopin">Supprimer le code</button>` : ''}
    </div>
    <h2>Application</h2>
    <div class="stack">
      <button type="button" class="btn" data-action="install">Installer sur ce téléphone</button>
      <button type="button" class="btn" data-action="examples">Ajouter des produits d’exemple</button>
      <button type="button" class="btn danger" data-action="erase">Effacer toutes les données</button>
    </div>`);
  onSubmit($('form', el), async (data) => {
    await commit((st) => { st.shop = { name: data.name.trim(), phone: data.phone.trim(), address: data.address.trim() }; });
    app.refresh();
    toast('Boutique enregistrée');
  });
  actions(el, {
    install,
    examples: async () => { if (canWrite()) { await commit((st) => addExamples(st)); toast('Exemples ajoutés'); } },
    pin: () => {
      const s = sheet('Code patron', html`<form novalidate>
        <label>Nouveau code (4 à 6 chiffres)<input name="a" type="password" inputmode="numeric" autocomplete="new-password"></label>
        <label>Répétez le code<input name="b" type="password" inputmode="numeric" autocomplete="new-password"></label>
        <button class="btn primary big">Enregistrer le code</button></form>`);
      onSubmit($('form', s.el), async (data) => {
        if (!/^\d{4,6}$/.test(data.a)) throw new Error('Le code doit avoir 4 à 6 chiffres.');
        if (data.a !== data.b) throw new Error('Les deux codes sont différents.');
        const salt = newId();
        const hash = await hashPin(data.a, salt);
        app.unlocked = true;
        await commit((st) => { st.settings.pinSalt = salt; st.settings.pinHash = hash; });
        s.close(); app.refresh(); toast('Code enregistré. Touchez « Verrouiller » avant de prêter le téléphone.');
      });
    },
    nopin: async () => {
      if (!(await confirmAsk('Supprimer le code patron ?', 'Supprimer', true))) return;
      await commit((st) => { st.settings.pinHash = null; st.settings.pinSalt = null; });
      app.refresh();
    },
    erase: async () => {
      if (!(await confirmAsk('Effacer les produits, les ventes et les dettes ? Faites d’abord une sauvegarde.', 'Continuer', true))) return;
      if (!(await confirmAsk('Dernière question : tout effacer pour de bon ?', 'Tout effacer', true))) return;
      // L'abonnement et l'identifiant du téléphone sont conservés.
      await commit((st) => Object.assign(st, createState(), { device: st.device }));
      redraw(); app.refresh(); toast('Données effacées');
    },
  });
}

export function viewBackup(el) {
  const last = app.state.settings.lastBackupAt;
  render(el, html`${back}<div class="page-head"><h1>Sauvegarde</h1></div>
    <p>Vos données sont enregistrées <strong>seulement sur ce téléphone</strong>. S’il est perdu ou cassé, la sauvegarde permet de tout retrouver sur un autre.</p>
    <p class="muted">${last ? `Dernière sauvegarde : ${dateTimeFr(last)}` : 'Aucune sauvegarde pour le moment.'}</p>
    <div class="stack">
      <button type="button" class="btn primary big" data-action="share">Envoyer la sauvegarde (WhatsApp, e-mail)</button>
      <button type="button" class="btn" data-action="save">Enregistrer le fichier sur le téléphone</button>
      <label class="btn filebtn">Restaurer une sauvegarde<input type="file" id="file" accept=".json,.txt,application/json,text/plain"></label>
    </div>`);
  const filename = () => `waari-sauvegarde-${dayKey(Date.now())}.json`;
  const done = async () => { await commit((st) => { st.settings.lastBackupAt = new Date().toISOString(); }); viewBackup(el); };
  const save = async () => {
    download(filename(), makeBackup(app.state), 'application/json');
    await done();
    toast('Fichier enregistré dans les téléchargements');
  };
  actions(el, {
    save,
    share: async () => {
      // Chrome n'accepte pas de partager un .json : on l'envoie comme fichier texte.
      const file = new File([makeBackup(app.state)], filename().replace('.json', '.txt'), { type: 'text/plain' });
      if (!navigator.canShare?.({ files: [file] })) { await save(); return; }
      try {
        await navigator.share({ files: [file], title: 'Sauvegarde WAARI' });
        await done();
      } catch (error) {
        if (error.name !== 'AbortError') await save();
      }
    },
  });
  $('#file', el).onchange = async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    try {
      const restored = parseBackup(await file.text());
      if (!(await confirmAsk(`Remplacer les données de ce téléphone par la sauvegarde (${restored.products.length} produits, ${restored.sales.length} ventes) ?`, 'Restaurer', true))) return;
      // Un abonnement en cours sur ce téléphone n'est jamais remplacé par une ancienne sauvegarde.
      const keep = app.license.state === 'actif' || !restored.device.id;
      await commit((st) => Object.assign(st, restored, keep ? { device: st.device } : {}));
      await refreshLicense();
      app.refresh();
      toast('Sauvegarde restaurée');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      event.target.value = '';
    }
  };
}

export function viewSubscription(el) {
  const redraw = () => viewSubscription(el);
  const lic = app.license;
  const { device, shop } = app.state;
  const { prices, payments, support } = CONFIG;
  const operators = [['orange', 'Orange Money'], ['wave', 'Wave'], ['moov', 'Moov Money'], ['sama', 'Sama Money']].filter(([k]) => payments[k]);
  const message = `Bonjour, je veux activer WAARI.\nIdentifiant : ${device.id}\nBoutique : ${shop.name || '-'}\nJe joins la preuve de paiement.`;
  render(el, html`${back}<div class="page-head"><h1>Abonnement</h1></div>
    <p class="status ${lic.state}">${lic.state === 'actif' ? `Abonnement actif jusqu’au ${dateFr(lic.until)}`
      : lic.state === 'essai' ? `Essai gratuit : encore ${lic.daysLeft} jour${lic.daysLeft > 1 ? 's' : ''}`
        : 'Période terminée. Vos données restent visibles et vous pouvez les sauvegarder.'}</p>
    <dl class="sum"><div><dt>1 mois</dt><dd>${money(prices.monthly)}</dd></div><div><dt>1 an</dt><dd>${money(prices.yearly)}</dd></div></dl>
    <p>Votre identifiant</p>
    <p class="device"><strong>${device.id}</strong><button type="button" class="btn" data-action="copy" data-value="${device.id}">Copier</button></p>
    <h2>1. Payez</h2>
    ${operators.length || payments.cardLink ? html`<ul class="history">${operators.map(([k, label]) => html`<li>
        <span class="grow">${label}<small>${payments[k]}</small></span>
        <button type="button" class="btn" data-action="copy" data-value="${payments[k]}">Copier</button></li>`)}</ul>
      ${payments.cardLink ? html`<a class="btn" target="_blank" rel="noopener" href="${payments.cardLink}">Payer par carte bancaire</a>` : ''}`
      : html`<p class="muted">Les numéros de paiement ne sont pas encore renseignés.</p>`}
    <h2>2. Envoyez la preuve</h2>
    ${support ? html`<a class="btn primary" target="_blank" rel="noopener" href="${whatsappLink(support, message)}">Envoyer sur WhatsApp</a>`
      : html`<p class="muted">Le numéro WhatsApp n’est pas encore renseigné.</p>`}
    <h2>3. Collez le code reçu</h2>
    <form novalidate>
      <label>Code d’activation<textarea name="code" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea></label>
      <button class="btn primary big">Activer</button>
    </form>`);
  actions(el, { copy: ({ value }) => copyText(value) });
  onSubmit($('form', el), async (data) => {
    const code = data.code.replace(/\s/g, '');
    const found = await verifyCode(CONFIG.publicKey, device.id, code);
    if (!found) throw new Error('Code incorrect. Vérifiez qu’il est complet et fait pour ce téléphone.');
    const today = epochDay(Date.now());
    if (found.kind === 'R1') {
      if (Math.abs(today - found.day) > 1) throw new Error('Ce code de déblocage n’est plus valable.');
      await commit((st) => { st.settings.pinHash = null; st.settings.pinSalt = null; });
      app.refresh();
      toast('Code patron supprimé. Créez-en un nouveau.');
      return;
    }
    if (found.day < today) throw new Error('Ce code est déjà expiré.');
    if (app.license.state === 'actif' && found.day < epochDay(app.license.until)) {
      throw new Error('Vous avez déjà un abonnement plus long que ce code.');
    }
    // Une date de téléphone faussée auparavant est oubliée à l'activation.
    await commit((st) => { st.device.licenseCode = code; st.device.lastSeenAt = new Date().toISOString(); });
    await refreshLicense();
    redraw();
    toast('Abonnement activé. Merci !');
  });
}

export function viewHelp(el) {
  const items = [
    ['Commencer', 'Dans « Stock », ajoutez chaque produit avec son prix d’achat, son prix de vente et la quantité.'],
    ['Vendre', 'Dans « Vendre », touchez les produits, puis « Encaisser ». Choisissez le moyen de paiement et validez.'],
    ['Crédit', 'Choisissez « À crédit », ou écrivez une somme reçue plus petite que le total, puis le nom du client.'],
    ['Nouvelle marchandise', 'Dans « Menu », puis « Achats », notez ce qui est arrivé. Le stock augmente.'],
    ['Perte ou casse', 'Ouvrez le produit dans « Stock », puis « Corriger le stock ».'],
    ['Employés', 'Dans « Ma boutique », créez un code patron et touchez « Verrouiller ».'],
    ['Code patron oublié', 'Contactez le support depuis « Abonnement » : il vous envoie un code de déblocage.'],
    ['Ne rien perdre', 'Envoyez une sauvegarde chaque semaine. Ne supprimez pas les données du navigateur.'],
  ];
  render(el, html`${back}<div class="page-head"><h1>Aide</h1></div>
    ${items.map(([title, text]) => html`<details><summary>${title}</summary><p>${text}</p></details>`)}`);
  actions(el, {});
}
