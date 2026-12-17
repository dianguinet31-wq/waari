import { app, commit, isOwner, canWrite } from '../context.js';
import { render, actions, toast, html } from '../ui.js';
import { money, qty, amount, dayKey, dateFr } from '../format.js';
import { report, lowStock, expiringSoon, totalDebt, activeProducts } from '../core.js';
import { addExamples } from '../demo.js';
import { productForm, setStockFilter } from './stock.js';

const DAY = 86400000;

export function viewHome(el) {
  const state = app.state;
  const today = dayKey(Date.now());
  const r = report(state, today, today);
  const low = lowStock(state);
  const exp = expiringSoon(state);
  const debts = totalDebt(state, 'client');
  const owner = isOwner();
  const redraw = () => viewHome(el);

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() - (6 - i) * DAY);
    const key = dayKey(date);
    return { label: date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''), total: report(state, key, key).revenue };
  });
  const max = Math.max(1, ...week.map((d) => d.total));

  const lic = app.license;
  const banner = lic.state === 'expire'
    ? html`<a class="banner bad" href="#abonnement">Votre période est terminée. Activez votre abonnement pour vendre.</a>`
    : lic.daysLeft <= 7
      ? html`<a class="banner warn" href="#abonnement">${lic.state === 'essai' ? 'Essai gratuit' : 'Abonnement'} : il reste ${lic.daysLeft} jour${lic.daysLeft > 1 ? 's' : ''}.</a>`
      : '';
  const last = state.settings.lastBackupAt;
  const needsBackup = owner && state.sales.length > 0 && (!last || Date.now() - new Date(last).getTime() > 7 * DAY);

  if (!activeProducts(state).length) {
    render(el, html`
      ${banner}
      <section class="welcome">
        <h1>Bienvenue sur WAARI</h1>
        <p>Ajoutez vos produits, puis enregistrez chaque vente. WAARI compte le stock et l’argent pour vous, même sans Internet.</p>
        <button type="button" class="btn primary big" data-action="add">Ajouter mon premier produit</button>
        <button type="button" class="btn" data-action="examples">Essayer avec des exemples</button>
      </section>`);
  } else {
    render(el, html`
      ${banner}
      <section class="today">
        <p>Vendu aujourd’hui</p>
        <p class="big-number">${money(r.revenue)}</p>
        <p>${r.salesCount} vente${r.salesCount > 1 ? 's' : ''}${owner ? `, bénéfice ${money(r.netProfit)}` : ''}</p>
      </section>
      <a class="btn sell big" href="#vendre">Nouvelle vente</a>
      ${needsBackup ? html`<a class="banner warn" href="#sauvegarde">Faites une sauvegarde pour ne rien perdre si le téléphone tombe en panne.</a>` : ''}
      <div class="stats">
        <a class="stat" href="#dettes"><span>Les clients vous doivent</span><strong class="${debts ? 'neg' : ''}">${money(debts)}</strong></a>
        <a class="stat" href="#stock" data-action="low"><span>Produits à racheter</span><strong class="${low.length ? 'neg' : ''}">${low.length}</strong></a>
      </div>
      ${low.length ? html`<section><h2>À racheter</h2><ul class="history">${low.slice(0, 5).map((p) => html`<li>
        <span class="grow">${p.name}</span><span class="neg">${p.stock <= 0 ? 'Rupture' : amount(p.stock, p.unit)}</span></li>`)}</ul></section>` : ''}
      ${exp.length ? html`<section><h2>Périme bientôt</h2><ul class="history">${exp.slice(0, 5).map((p) => html`<li>
        <span class="grow">${p.name}</span><span class="neg">${dateFr(p.expiry)}</span></li>`)}</ul></section>` : ''}
      ${owner ? html`<section><h2>Ventes des 7 derniers jours</h2>
        <div class="bars">${week.map((d) => html`<div class="bar" title="${money(d.total)}">
          <span class="bar-value">${d.total ? qty(Math.round(d.total / 100) / 10) : ''}</span>
          <span class="bar-fill" style="height:${Math.round((d.total / max) * 90)}px"></span>
          <span>${d.label}</span></div>`)}</div>
        <p class="muted">Montants en milliers de francs.</p></section>` : ''}`);
  }

  actions(el, {
    add: () => productForm(null, redraw),
    low: () => { setStockFilter('low'); location.hash = '#stock'; },
    examples: async () => {
      if (!canWrite()) return;
      await commit((st) => addExamples(st));
      redraw();
      toast('6 produits d’exemple ajoutés');
    },
  });
}
