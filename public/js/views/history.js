// Historique des ventes, achats, inventaire et dépenses.
import { app, commit, canWrite } from '../context.js';
import { $, $$, render, actions, sheet, toast, confirmAsk, onSubmit, num, html } from '../ui.js';
import { money, qty, amount, dateFr, timeFr, dayKey, parseNumber, roundMoney } from '../format.js';
import {
  activeProducts, recordPurchase, cancelPurchase, applyInventory, addExpense, deleteExpense,
  PAYMENT_METHODS, EXPENSE_CATEGORIES, methodLabel,
} from '../core.js';
import { showReceipt } from './receipt.js';

const back = html`<a class="back" href="#plus">Retour au menu</a>`;
const paidOptions = () => PAYMENT_METHODS.map((m) => html`<option value="${m.id}">${m.label}</option>`);

function byDay(docs) {
  const groups = new Map();
  for (const d of [...docs].reverse().slice(0, 300)) {
    const key = dayKey(d.date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  }
  return [...groups.values()];
}

export function viewSales(el) {
  const groups = byDay(app.state.sales);
  render(el, html`${back}<div class="page-head"><h1>Ventes</h1></div>
    ${groups.length ? groups.map((list) => html`
      <h2 class="day">${dateFr(list[0].date)}<span>${money(list.filter((s) => !s.cancelledAt).reduce((t, s) => t + s.total, 0))}</span></h2>
      <ul class="list">${list.map((s) => html`<li><button type="button" class="item ${s.cancelledAt ? 'cancelled' : ''}" data-action="open" data-id="${s.id}">
        <span class="grow"><strong>${s.items.map((l) => `${qty(l.units)} ${l.name}`).join(', ')}</strong>
        <small>${timeFr(s.date)}, ${s.no}, ${s.cancelledAt ? 'annulée' : methodLabel(s.method)}${!s.cancelledAt && s.total > s.paid ? `, reste ${money(s.total - s.paid)}` : ''}</small></span>
        <span class="amount">${money(s.total)}</span></button></li>`)}</ul>`)
      : html`<p class="empty">Aucune vente pour le moment.</p>`}`);
  actions(el, { open: ({ id }) => showReceipt(id, { onChange: () => viewSales(el) }) });
}

export function viewPurchases(el) {
  const redraw = () => viewPurchases(el);
  const supplier = (id) => app.state.suppliers.find((s) => s.id === id)?.name ?? '';
  const groups = byDay(app.state.purchases);
  render(el, html`${back}<div class="page-head"><h1>Achats</h1><button type="button" class="btn primary" data-action="new">Nouvel achat</button></div>
    <p class="muted">Quand la marchandise arrive, notez-la ici : le stock augmente tout seul.</p>
    ${groups.length ? groups.map((list) => html`<h2 class="day">${dateFr(list[0].date)}</h2>
      <ul class="list">${list.map((p) => html`<li><button type="button" class="item ${p.cancelledAt ? 'cancelled' : ''}" data-action="open" data-id="${p.id}">
        <span class="grow"><strong>${p.items.map((l) => `${amount(l.units, l.unit)} ${l.name}`).join(', ')}</strong>
        <small>${p.no}${p.supplierId ? `, ${supplier(p.supplierId)}` : ''}${p.cancelledAt ? ', annulé' : p.total > p.paid ? `, reste ${money(p.total - p.paid)}` : ''}</small></span>
        <span class="amount">${money(p.total)}</span></button></li>`)}</ul>`)
      : html`<p class="empty">Aucun achat noté.</p>`}`);
  actions(el, {
    new: () => purchaseForm(redraw),
    open: async ({ id }) => {
      const p = app.state.purchases.find((x) => x.id === id);
      if (p.cancelledAt) { toast('Cet achat est annulé.'); return; }
      if (!(await confirmAsk(`Annuler l’achat ${p.no} de ${money(p.total)} ? Les produits sont retirés du stock.`, 'Annuler l’achat', true))) return;
      await commit((st) => cancelPurchase(st, id));
      redraw(); toast('Achat annulé');
    },
  });
}

function purchaseForm(done) {
  if (!canWrite()) return;
  const products = activeProducts(app.state).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!products.length) { toast('Ajoutez d’abord un produit dans « Stock ».', 'error'); return; }
  const lines = [{ productId: '', pack: false, units: '', unitPrice: '' }];
  const find = (id) => products.find((p) => p.id === id);
  const s = sheet('Nouvel achat', html`
    <form novalidate>
      <div id="plines"></div>
      <button type="button" class="btn" data-action="more">Ajouter un autre produit</button>
      <p class="total">Total <strong id="ptotal"></strong></p>
      <label>Fournisseur<input name="supplierName" list="suppliers" autocomplete="off"></label>
      <datalist id="suppliers">${app.state.suppliers.map((x) => html`<option value="${x.name}"></option>`)}</datalist>
      <label>Payé par<select name="method">${paidOptions()}</select></label>
      <label>Montant payé (F)<input name="paid" inputmode="decimal" placeholder="Laissez vide si tout est payé"></label>
      <button class="btn primary big">Enregistrer l’achat</button>
    </form>`);
  const form = $('form', s.el);

  const total = () => {
    $('#ptotal', s.el).textContent = money(lines.reduce((t, l) => t + roundMoney((parseNumber(l.units) || 0) * (parseNumber(l.unitPrice) || 0)), 0));
  };
  const draw = () => {
    render($('#plines', s.el), html`${lines.map((l, i) => {
      const p = find(l.productId);
      return html`<div class="pline" data-line="${i}">
        <label>Produit<select data-field="productId"><option value="">Choisir…</option>${products.map((x) => html`<option value="${x.id}" ${x.id === l.productId ? 'selected' : ''}>${x.name}</option>`)}</select></label>
        ${p?.packSize > 1 ? html`<label class="check"><input type="checkbox" data-field="pack" ${l.pack ? 'checked' : ''}> Acheté par ${p.packName} de ${qty(p.packSize)}</label>` : ''}
        <div class="grid2">
          <label>Quantité${p ? ` (${l.pack ? p.packName : p.unit})` : ''}<input data-field="units" inputmode="decimal" value="${l.units}"></label>
          <label>Prix payé pour 1<input data-field="unitPrice" inputmode="decimal" value="${l.unitPrice}"></label>
        </div>
      </div>`;
    })}`);
    total();
  };
  $('#plines', s.el).addEventListener('input', (e) => {
    const i = e.target.closest('[data-line]').dataset.line;
    const field = e.target.dataset.field;
    lines[i][field] = field === 'pack' ? e.target.checked : e.target.value;
    if (field === 'productId') lines[i].pack = false;
    if (field === 'productId' || field === 'pack') draw(); else total();
  });
  actions(s.body, { more: () => { lines.push({ productId: '', pack: false, units: '', unitPrice: '' }); draw(); } });
  onSubmit(form, async (data) => {
    const items = lines.filter((l) => l.productId).map((l) => ({
      productId: l.productId, pack: l.pack, units: num(l.units, 'Quantité'), unitPrice: num(l.unitPrice, 'Prix payé'),
    }));
    if (items.some((l) => l.unitPrice === '')) throw new Error('Écrivez le prix payé pour chaque produit.');
    await commit((st) => recordPurchase(st, {
      items, supplierName: data.supplierName, method: data.method,
      paid: data.method === 'credit' ? '' : num(data.paid, 'Montant payé'),
    }));
    s.close(); done(); toast('Achat enregistré, stock mis à jour');
  });
  draw();
}

export function viewInventory(el) {
  const products = activeProducts(app.state).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  render(el, html`${back}<div class="page-head"><h1>Inventaire</h1></div>
    <p class="muted">Comptez ce qu’il y a vraiment dans la boutique. Remplissez seulement les produits que vous avez comptés.</p>
    ${products.length ? html`<form novalidate>
      <ul class="list">${products.map((p) => html`<li class="count-row">
        <label><span class="grow"><strong>${p.name}</strong><small>WAARI compte ${amount(p.stock, p.unit)}</small></span>
        <input name="${p.id}" inputmode="decimal" placeholder="Compté" aria-label="Quantité comptée de ${p.name}"></label></li>`)}</ul>
      <button class="btn primary big">Valider l’inventaire</button>
    </form>` : html`<p class="empty">Aucun produit à compter.</p>`}`);
  actions(el, {});
  const form = $('form', el);
  if (!form) return;
  onSubmit(form, async () => {
    if (!canWrite()) return;
    const counts = $$('input', form).filter((i) => i.value.trim() !== '')
      .map((i) => ({ productId: i.name, counted: num(i.value, 'Quantité comptée') }));
    if (!counts.length) throw new Error('Écrivez au moins une quantité comptée.');
    if (!(await confirmAsk(`Corriger le stock d’après les ${counts.length} produit(s) comptés ?`, 'Corriger'))) return;
    const changed = await commit((st) => applyInventory(st, counts));
    viewInventory(el);
    toast(changed ? `${changed} stock(s) corrigé(s)` : 'Tout est juste, aucune correction');
  });
}

export function viewExpenses(el) {
  const redraw = () => viewExpenses(el);
  const list = [...app.state.expenses].reverse().slice(0, 200);
  render(el, html`${back}<div class="page-head"><h1>Dépenses</h1></div>
    <form class="panel" novalidate>
      <div class="grid2">
        <label>Pour quoi<select name="category">${EXPENSE_CATEGORIES.map((c) => html`<option>${c}</option>`)}</select></label>
        <label>Montant (F)<input name="amount" inputmode="decimal" required></label>
        <label>Payé par<select name="method">${PAYMENT_METHODS.filter((m) => m.id !== 'credit').map((m) => html`<option value="${m.id}">${m.label}</option>`)}</select></label>
        <label>Remarque<input name="note" autocomplete="off"></label>
      </div>
      <button class="btn primary big">Ajouter la dépense</button>
    </form>
    <ul class="history">${list.length ? list.map((e) => html`<li>
      <span class="grow">${e.category}<small>${dateFr(e.date)}, ${methodLabel(e.method)}${e.note ? `, ${e.note}` : ''}</small></span>
      <span class="neg">${money(e.amount)}</span>
      <button type="button" class="icon-btn" data-action="remove" data-id="${e.id}" aria-label="Supprimer cette dépense">✕</button></li>`)
      : html`<li class="empty">Aucune dépense notée.</li>`}</ul>`);
  actions(el, {
    remove: async ({ id }) => {
      if (!(await confirmAsk('Supprimer cette dépense ?', 'Supprimer', true))) return;
      await commit((st) => deleteExpense(st, id));
      redraw();
    },
  });
  onSubmit($('form', el), async (data) => {
    if (!canWrite()) return;
    await commit((st) => addExpense(st, { ...data, amount: num(data.amount, 'Montant') }));
    redraw(); toast('Dépense ajoutée');
  });
}
