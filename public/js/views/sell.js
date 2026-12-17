import { app, commit, canWrite } from '../context.js';
import { $, $$, render, actions, sheet, toast, onSubmit, num, html, canScan, scanBarcode } from '../ui.js';
import { money, qty, amount, unitName, parseNumber, roundMoney, roundQty } from '../format.js';
import { activeProducts, recordSale, PAYMENT_METHODS } from '../core.js';
import { showReceipt } from './receipt.js';

const cart = [];
export const clearCart = () => { cart.length = 0; };

const productById = (id) => app.state.products.find((p) => p.id === id);
const lineTotal = (l) => roundMoney((Number(l.units) || 0) * (Number(l.unitPrice) || 0));
const cartTotal = () => cart.reduce((s, l) => s + lineTotal(l), 0);

function addToCart(productId) {
  const p = productById(productId);
  const used = cart.filter((l) => l.productId === productId)
    .reduce((s, l) => s + (l.units || 0) * (l.pack ? p.packSize : 1), 0);
  const left = roundQty(p.stock - used);
  if (left <= 0) { toast(`Plus de stock pour ${p.name}.`, 'error'); return; }
  const line = cart.find((l) => l.productId === productId && !l.pack);
  if (line) line.units = roundQty((line.units || 0) + Math.min(1, left));
  else cart.push({ productId, pack: false, units: Math.min(1, left), unitPrice: p.price });
}

export function viewSell(el) {
  // Les produits retirés ou une sauvegarde restaurée ne doivent pas rester au panier.
  for (let i = cart.length - 1; i >= 0; i -= 1) {
    const p = productById(cart[i].productId);
    if (!p || p.archived || !(cart[i].units > 0)) cart.splice(i, 1);
  }
  render(el, html`
    <div class="searchbar">
      <input type="search" id="q" placeholder="Chercher un produit" aria-label="Chercher un produit" autocomplete="off">
      ${canScan() ? html`<button type="button" class="btn" data-action="scan">Scanner</button>` : ''}
    </div>
    <ul class="list" id="products"></ul>
    <div id="cartbar"></div>`);

  const drawList = () => {
    // Une ligne dont la quantité a été effacée est retirée.
    for (let i = cart.length - 1; i >= 0; i -= 1) if (!(cart[i].units > 0)) cart.splice(i, 1);
    const q = $('#q', el).value.trim().toLowerCase();
    const all = activeProducts(app.state).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const found = all.filter((p) => !q || p.name.toLowerCase().includes(q) || p.barcode.includes(q) || p.category.toLowerCase().includes(q));
    render($('#products', el), found.length
      ? html`${found.map((p) => {
        const inCart = cart.filter((l) => l.productId === p.id).reduce((s, l) => s + l.units, 0);
        return html`<li><button type="button" class="item ${p.stock <= 0 ? 'out' : ''}" data-action="add" data-id="${p.id}">
          <span class="grow"><strong>${p.name}</strong><small>${p.stock > 0 ? `${amount(p.stock, p.unit)} en stock` : 'Rupture de stock'}</small></span>
          <span class="amount">${money(p.price)}</span>
          ${inCart ? html`<span class="count">${qty(inCart)}</span>` : ''}
        </button></li>`;
      })}`
      : html`<li class="empty">${all.length ? 'Aucun produit trouvé.' : 'Ajoutez d’abord vos produits dans « Stock ».'}</li>`);
    render($('#cartbar', el), cart.length
      ? html`<button type="button" class="cartbar" data-action="checkout"><span>${cart.length} ligne${cart.length > 1 ? 's' : ''} au panier</span><strong>Encaisser ${money(cartTotal())}</strong></button>`
      : '');
  };

  $('#q', el).addEventListener('input', drawList);
  actions(el, {
    add: ({ id }) => { if (canWrite()) { addToCart(id); drawList(); } },
    scan: async () => {
      const code = await scanBarcode();
      if (!code) return;
      const p = activeProducts(app.state).find((x) => x.barcode === code);
      if (p) { if (canWrite()) { addToCart(p.id); drawList(); toast(`${p.name} ajouté`); } }
      else toast(`Code ${code} inconnu. Ajoutez-le sur la fiche du produit.`, 'error');
    },
    checkout: () => checkout(drawList),
  });
  drawList();
}

function checkout(redraw) {
  if (!canWrite()) return;
  const s = sheet('Encaisser', html`
    <form id="sale" novalidate>
      <ul class="lines" id="lines"></ul>
      <label>Remise (F)<input name="discount" inputmode="decimal" placeholder="0"></label>
      <p class="total">Total à payer <strong id="total"></strong></p>
      <fieldset><legend>Moyen de paiement</legend><div class="chips">
        ${PAYMENT_METHODS.map((m, i) => html`<label class="chip"><input type="radio" name="method" value="${m.id}" ${i === 0 ? 'checked' : ''}><span>${m.label}</span></label>`)}
      </div></fieldset>
      <label id="received-field">Argent reçu (F)<input name="received" inputmode="decimal" placeholder="Laissez vide si montant exact"></label>
      <p id="hint" class="hint" aria-live="polite"></p>
      <label>Nom du client (obligatoire pour un crédit)<input name="customerName" list="customers" autocomplete="off"></label>
      <datalist id="customers">${app.state.customers.map((c) => html`<option value="${c.name}"></option>`)}</datalist>
      <label>Téléphone du client (facultatif)<input name="customerPhone" type="tel" autocomplete="off"></label>
      <button class="btn primary big">Valider la vente</button>
      <button type="button" class="btn" data-action="empty">Vider le panier</button>
    </form>`);
  const form = $('#sale', s.el);

  const drawTotals = () => {
    const discount = parseNumber(form.discount.value) || 0;
    const total = Math.max(0, cartTotal() - discount);
    $('#total', s.el).textContent = money(total);
    const method = form.method.value;
    $('#received-field', s.el).hidden = method === 'credit';
    const received = method === 'credit' ? 0 : parseNumber(form.received.value);
    let hint = '';
    if (method === 'credit') hint = `Le client devra ${money(total)}.`;
    else if (Number.isFinite(received) && received > total) hint = `Monnaie à rendre : ${money(received - total)}`;
    else if (Number.isFinite(received) && received < total) hint = `Le reste (${money(total - received)}) sera noté comme dette.`;
    $('#hint', s.el).textContent = hint;
  };

  const drawLines = () => {
    render($('#lines', s.el), html`${cart.map((l, i) => {
      const p = productById(l.productId);
      return html`<li data-line="${i}">
        <div class="line-head"><strong>${p.name}</strong><span class="amount" data-sum>${money(lineTotal(l))}</span></div>
        ${p.packSize > 1 ? html`<div class="chips small">
          <button type="button" class="chip-btn ${l.pack ? '' : 'on'}" data-action="unit" data-i="${i}">Par ${p.unit}</button>
          <button type="button" class="chip-btn ${l.pack ? 'on' : ''}" data-action="pack" data-i="${i}">Par ${p.packName} de ${qty(p.packSize)}</button>
        </div>` : ''}
        <div class="line-fields">
          <div class="stepper">
            <button type="button" data-action="less" data-i="${i}" aria-label="Moins">−</button>
            <input inputmode="decimal" data-field="units" value="${Number.isFinite(l.units) ? String(l.units).replace('.', ',') : ''}" aria-label="Quantité de ${p.name}">
            <button type="button" data-action="more" data-i="${i}" aria-label="Plus">+</button>
          </div>
          <label class="price">Prix<input inputmode="decimal" data-field="unitPrice" value="${Number.isFinite(l.unitPrice) ? l.unitPrice : ''}" aria-label="Prix de ${p.name}"></label>
        </div>
      </li>`;
    })}`);
    drawTotals();
  };

  $('#lines', s.el).addEventListener('input', (e) => {
    const li = e.target.closest('[data-line]');
    const line = cart[li.dataset.line];
    line[e.target.dataset.field] = parseNumber(e.target.value);
    $('[data-sum]', li).textContent = money(lineTotal(line));
    drawTotals();
  });
  form.addEventListener('input', drawTotals);

  const setPack = (i, pack) => {
    const line = cart[i];
    const p = productById(line.productId);
    line.pack = pack;
    line.units = 1;
    line.unitPrice = pack ? p.packPrice || roundMoney(p.price * p.packSize) : p.price;
    drawLines();
  };
  actions(s.body, {
    unit: ({ i }) => setPack(i, false),
    pack: ({ i }) => setPack(i, true),
    more: ({ i }) => { cart[i].units = roundQty((cart[i].units || 0) + 1); drawLines(); },
    less: ({ i }) => {
      cart[i].units = roundQty((cart[i].units || 0) - 1);
      if (cart[i].units <= 0) cart.splice(i, 1);
      if (cart.length) drawLines(); else { s.close(); redraw(); }
    },
    empty: () => { clearCart(); s.close(); redraw(); },
  });
  $$('[data-close]', s.el).forEach((b) => b.addEventListener('click', redraw));
  s.el.addEventListener('cancel', redraw);

  onSubmit(form, async (data) => {
    const sale = await commit((st) => recordSale(st, {
      items: cart,
      discount: num(data.discount, 'Remise'),
      method: data.method,
      received: data.method === 'credit' ? '' : num(data.received, 'Argent reçu'),
      customerName: data.customerName,
      customerPhone: data.customerPhone,
    }));
    clearCart();
    s.close();
    redraw();
    showReceipt(sale.id, { justSold: true });
  });
  drawLines();
}
