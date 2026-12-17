import { app, commit, canWrite, isOwner } from '../context.js';
import { $, render, actions, sheet, toast, confirmAsk, onSubmit, num, html, canScan, scanBarcode } from '../ui.js';
import { money, qty, amount, dateTimeFr, dateFr } from '../format.js';
import {
  activeProducts, lowStock, expiringSoon, stockValue, saveProduct, archiveProduct, adjustStock,
  UNITS, ADJUST_TYPES, MOVEMENT_LABELS,
} from '../core.js';

let filter = 'all';
export const setStockFilter = (f) => { filter = f; };

export function viewStock(el) {
  render(el, html`
    <div class="page-head"><h1>Stock</h1>
      ${isOwner() ? html`<button type="button" class="btn primary" data-action="new">Ajouter un produit</button>` : ''}</div>
    ${isOwner() ? html`<p class="muted">Valeur du stock au prix d’achat : <strong>${money(stockValue(app.state))}</strong></p>` : ''}
    <div class="searchbar">
      <input type="search" id="q" placeholder="Chercher un produit" aria-label="Chercher un produit">
      ${canScan() ? html`<button type="button" class="btn" data-action="scan">Scanner</button>` : ''}
    </div>
    <div class="chips" id="filters"></div>
    <ul class="list" id="products"></ul>`);

  const draw = () => {
    const q = $('#q', el).value.trim().toLowerCase();
    const low = lowStock(app.state);
    const exp = expiringSoon(app.state);
    render($('#filters', el), html`${[['all', 'Tous'], ['low', `Stock faible (${low.length})`], ['exp', `Périme bientôt (${exp.length})`]]
      .map(([id, label]) => html`<button type="button" class="chip-btn ${filter === id ? 'on' : ''}" data-action="filter" data-id="${id}">${label}</button>`)}`);
    const source = filter === 'low' ? low : filter === 'exp' ? exp : activeProducts(app.state);
    const found = source
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.barcode.includes(q) || p.category.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    render($('#products', el), found.length
      ? html`${found.map((p) => html`<li><button type="button" class="item" data-action="open" data-id="${p.id}">
          <span class="grow"><strong>${p.name}</strong><small>${money(p.price)} par ${p.unit}${p.expiry ? `, périme le ${dateFr(p.expiry)}` : ''}</small></span>
          <span class="badge ${p.stock <= 0 ? 'bad' : p.stock <= p.minStock ? 'warn' : 'ok'}">${amount(p.stock, p.unit)}</span>
        </button></li>`)}`
      : html`<li class="empty">${activeProducts(app.state).length ? 'Aucun produit ici.' : 'Aucun produit. Touchez « Ajouter un produit ».'}</li>`);
  };

  $('#q', el).addEventListener('input', draw);
  actions(el, {
    new: () => productForm(null, draw),
    open: ({ id }) => productDetail(id, draw),
    filter: ({ id }) => { filter = id; draw(); },
    scan: async () => {
      const code = await scanBarcode();
      if (!code) return;
      const p = activeProducts(app.state).find((x) => x.barcode === code);
      if (p) productDetail(p.id, draw);
      else if (isOwner()) productForm(null, draw, code);
      else toast('Produit inconnu.', 'error');
    },
  });
  draw();
}

function productDetail(id, redraw) {
  const p = app.state.products.find((x) => x.id === id);
  const moves = app.state.movements.filter((m) => m.productId === id).slice(-30).reverse();
  const s = sheet(p.name, html`
    <dl class="facts">
      <div><dt>En stock</dt><dd>${amount(p.stock, p.unit)}</dd></div>
      <div><dt>Prix de vente</dt><dd>${money(p.price)}</dd></div>
      ${isOwner() ? html`<div><dt>Prix d’achat moyen</dt><dd>${money(p.cost)}</dd></div>
      <div><dt>Gain par ${p.unit}</dt><dd>${money(p.price - p.cost)}</dd></div>` : ''}
      <div><dt>Alerte à partir de</dt><dd>${amount(p.minStock, p.unit)}</dd></div>
      ${p.packSize > 1 ? html`<div><dt>1 ${p.packName}</dt><dd>${amount(p.packSize, p.unit)}</dd></div>` : ''}
    </dl>
    ${isOwner() ? html`<div class="row">
      <button type="button" class="btn primary" data-action="edit">Modifier</button>
      <button type="button" class="btn" data-action="adjust">Corriger le stock</button>
    </div>
    <button type="button" class="btn danger" data-action="remove">Retirer ce produit</button>` : ''}
    <h3>Mouvements</h3>
    <ul class="history">${moves.length ? moves.map((m) => html`<li>
      <span class="grow">${MOVEMENT_LABELS[m.type] ?? m.type}<small>${dateTimeFr(m.date)}${m.ref ? `, ${m.ref}` : ''}${m.note ? `, ${m.note}` : ''}</small></span>
      <span class="${m.delta < 0 ? 'neg' : 'pos'}">${m.delta > 0 ? '+' : ''}${qty(m.delta)}</span></li>`) : html`<li class="empty">Aucun mouvement.</li>`}</ul>`);
  actions(s.body, {
    edit: () => { if (canWrite()) { s.close(); productForm(id, redraw); } },
    adjust: () => { if (canWrite()) { s.close(); adjustForm(id, redraw); } },
    remove: async () => {
      if (!(await confirmAsk(`Retirer « ${p.name} » de la liste ? Les anciennes ventes sont gardées.`, 'Retirer', true))) return;
      await commit((st) => archiveProduct(st, id));
      s.close(); redraw(); toast('Produit retiré');
    },
  });
}

export function productForm(id, done, barcode = '') {
  if (!canWrite()) return;
  const p = id ? app.state.products.find((x) => x.id === id) : null;
  const val = (v) => (v ? String(v).replace('.', ',') : '');
  const categories = [...new Set(app.state.products.map((x) => x.category).filter(Boolean))];
  const s = sheet(p ? 'Modifier le produit' : 'Nouveau produit', html`
    <form novalidate>
      <label>Nom du produit<input name="name" value="${p?.name}" autocomplete="off" required></label>
      <div class="grid2">
        <label>Prix d’achat (F)<input name="cost" inputmode="decimal" value="${val(p?.cost)}"></label>
        <label>Prix de vente (F)<input name="price" inputmode="decimal" value="${val(p?.price)}" required></label>
        ${p ? '' : html`<label>Quantité en stock<input name="stock" inputmode="decimal" placeholder="0"></label>`}
        <label>Compté en<select name="unit">${UNITS.map((u) => html`<option ${(p?.unit ?? 'pièce') === u ? 'selected' : ''}>${u}</option>`)}</select></label>
        <label>Alerte quand il reste<input name="minStock" inputmode="decimal" value="${val(p?.minStock)}" placeholder="0"></label>
        <label>Catégorie<input name="category" list="cats" value="${p?.category}" autocomplete="off"></label>
      </div>
      <datalist id="cats">${categories.map((c) => html`<option value="${c}"></option>`)}</datalist>
      <details ${p?.packSize ? 'open' : ''}><summary>Vendu aussi par carton ou par sac ?</summary>
        <div class="grid2">
          <label>Nom du lot<input name="packName" value="${p?.packName ?? 'carton'}"></label>
          <label>Quantité dans 1 lot<input name="packSize" inputmode="decimal" value="${val(p?.packSize)}"></label>
          <label>Prix de vente du lot (F)<input name="packPrice" inputmode="decimal" value="${val(p?.packPrice)}"></label>
        </div>
      </details>
      <details ${p?.barcode || p?.expiry || barcode ? 'open' : ''}><summary>Code-barres et date de péremption</summary>
        <label>Code-barres<input name="barcode" inputmode="numeric" value="${p?.barcode ?? barcode}"></label>
        ${canScan() ? html`<button type="button" class="btn" data-action="scan">Scanner le code</button>` : ''}
        <label>Date de péremption<input name="expiry" type="date" value="${p?.expiry}"></label>
      </details>
      <button class="btn primary big" value="save">Enregistrer</button>
      ${p ? '' : html`<button class="btn" value="again">Enregistrer et ajouter un autre</button>`}
    </form>`);
  const form = $('form', s.el);
  actions(s.body, {
    scan: async () => { const code = await scanBarcode(); if (code) form.barcode.value = code; },
  });
  onSubmit(form, async (data, button) => {
    const number = (k, label) => num(data[k], label);
    await commit((st) => saveProduct(st, {
      ...data, id,
      cost: number('cost', "Prix d'achat"), price: number('price', 'Prix de vente'),
      stock: p ? 0 : number('stock', 'Quantité'), minStock: number('minStock', 'Alerte'),
      packSize: number('packSize', 'Quantité du lot'), packPrice: number('packPrice', 'Prix du lot'),
    }));
    s.close();
    done();
    toast('Produit enregistré');
    if (button?.value === 'again') productForm(null, done);
  });
}

function adjustForm(id, redraw) {
  const p = app.state.products.find((x) => x.id === id);
  const s = sheet(`Corriger : ${p.name}`, html`
    <p class="muted">En stock : ${amount(p.stock, p.unit)}. Pour un nouvel arrivage, utilisez « Achats ».</p>
    <form novalidate>
      <label>Motif<select name="type">${Object.entries(ADJUST_TYPES).map(([k, v]) => html`<option value="${k}">${v.label}</option>`)}</select></label>
      <label>Quantité (${p.unit})<input name="qty" inputmode="decimal" required></label>
      <label>Remarque<input name="note" autocomplete="off"></label>
      <button class="btn primary big">Enregistrer la correction</button>
    </form>`);
  onSubmit($('form', s.el), async (data) => {
    await commit((st) => adjustStock(st, { productId: id, type: data.type, qty: num(data.qty, 'Quantité'), note: data.note }));
    s.close(); redraw(); toast('Stock corrigé');
  });
}
