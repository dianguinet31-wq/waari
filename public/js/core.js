// Logique métier de WAARI. Aucune dépendance à l'écran : testée avec `npm test`.
// Chaque fonction vérifie tout AVANT de modifier les données.
import { roundMoney, roundQty, roundCost, dayKey, amount as withUnit } from './format.js';

export const PAYMENT_METHODS = [
  { id: 'especes', label: 'Espèces' },
  { id: 'orange', label: 'Orange Money' },
  { id: 'wave', label: 'Wave' },
  { id: 'moov', label: 'Moov Money' },
  { id: 'sama', label: 'Sama Money' },
  { id: 'carte', label: 'Carte bancaire' },
  { id: 'credit', label: 'À crédit' },
];
export const methodLabel = (id) => PAYMENT_METHODS.find((m) => m.id === id)?.label ?? id;

export const UNITS = ['pièce', 'kg', 'litre', 'sac', 'carton', 'paquet', 'boîte', 'bidon', 'mètre', 'douzaine'];

export const ADJUST_TYPES = {
  perte: { label: 'Perte ou vol', sign: -1 },
  casse: { label: 'Casse ou abîmé', sign: -1 },
  perime: { label: 'Périmé', sign: -1 },
  perso: { label: 'Consommation personnelle', sign: -1 },
  retour: { label: 'Retour au stock', sign: 1 },
};
export const MOVEMENT_LABELS = {
  initial: 'Stock de départ',
  vente: 'Vente',
  achat: 'Achat',
  'annulation-vente': 'Vente annulée',
  'annulation-achat': 'Achat annulé',
  inventaire: 'Inventaire',
  ...Object.fromEntries(Object.entries(ADJUST_TYPES).map(([k, v]) => [k, v.label])),
};
export const EXPENSE_CATEGORIES = ['Loyer', 'Transport', 'Électricité et eau', 'Salaires', 'Impôts et taxes', 'Téléphone', 'Autre'];

export function newId() {
  const bytes = new Uint8Array(9);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
}

export function createState() {
  return {
    version: 1,
    shop: { name: '', phone: '', address: '' },
    settings: { pinHash: null, pinSalt: null, lastBackupAt: null },
    device: { id: null, installedAt: null, lastSeenAt: null, licenseCode: null },
    counters: { sale: 0, purchase: 0 },
    products: [],
    sales: [],
    purchases: [],
    movements: [],
    customers: [],
    suppliers: [],
    entries: [],
    expenses: [],
  };
}

const iso = (now) => new Date(now).toISOString();
const text = (v) => String(v ?? '').trim();
const fail = (message) => { throw new Error(message); };

function positive(value, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) fail(`${label} : entrez un nombre plus grand que 0.`);
  return n;
}
function notNegative(value, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) fail(`${label} : entrez un nombre (0 ou plus).`);
  return n;
}
const checkMethod = (m) => (PAYMENT_METHODS.some((p) => p.id === m) ? m : fail('Choisissez un moyen de paiement.'));

export function findProduct(state, id) {
  return state.products.find((p) => p.id === id) ?? fail('Produit introuvable.');
}

function move(state, product, type, delta, now, extra = {}) {
  product.stock = roundQty(product.stock + delta);
  state.movements.push({
    id: newId(), date: iso(now), productId: product.id, type,
    delta: roundQty(delta), stockAfter: product.stock, cost: product.cost,
    ref: extra.ref ?? null, note: extra.note ?? '',
  });
}

export function saveProduct(state, data, now = Date.now()) {
  const name = text(data.name) || fail('Le nom du produit est obligatoire.');
  const price = roundMoney(positive(data.price, 'Prix de vente'));
  const cost = roundCost(notNegative(data.cost || 0, "Prix d'achat"));
  const minStock = roundQty(notNegative(data.minStock || 0, "Seuil d'alerte"));
  const packSize = roundQty(notNegative(data.packSize || 0, 'Quantité par carton'));
  const packPrice = roundMoney(notNegative(data.packPrice || 0, 'Prix du carton'));
  const barcode = text(data.barcode);
  const others = state.products.filter((p) => p.id !== data.id && !p.archived);
  if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail(`« ${name} » existe déjà.`);
  if (barcode && others.some((p) => p.barcode === barcode)) fail('Ce code-barres est déjà utilisé par un autre produit.');
  const initial = data.id ? 0 : roundQty(notNegative(data.stock || 0, 'Stock actuel'));

  const fields = {
    name, price, cost, minStock, barcode,
    packSize: packSize > 1 ? packSize : 0,
    packName: text(data.packName) || 'carton',
    packPrice: packSize > 1 ? packPrice : 0,
    category: text(data.category),
    unit: text(data.unit) || 'pièce',
    expiry: text(data.expiry),
  };
  if (data.id) return Object.assign(findProduct(state, data.id), fields);

  const product = { id: newId(), ...fields, stock: 0, archived: false, createdAt: iso(now) };
  state.products.push(product);
  if (initial > 0) move(state, product, 'initial', initial, now);
  return product;
}

export function archiveProduct(state, id) {
  findProduct(state, id).archived = true;
}

const partyList = (state, type) => (type === 'client' ? state.customers : state.suppliers);

export function saveParty(state, type, { id, name, phone }) {
  const list = partyList(state, type);
  const clean = text(name) || fail('Le nom est obligatoire.');
  const existing = id
    ? list.find((p) => p.id === id)
    : list.find((p) => p.name.toLowerCase() === clean.toLowerCase());
  if (existing) {
    existing.name = clean;
    if (id || text(phone)) existing.phone = text(phone);
    return existing;
  }
  const party = { id: newId(), name: clean, phone: text(phone) };
  list.push(party);
  return party;
}

/** Dette actuelle : ce que le client nous doit, ou ce que nous devons au fournisseur. */
export function partyBalance(state, type, id) {
  const docs = type === 'client' ? state.sales : state.purchases;
  const key = type === 'client' ? 'customerId' : 'supplierId';
  let total = 0;
  for (const d of docs) if (!d.cancelledAt && d[key] === id) total += d.total - d.paid;
  for (const e of state.entries) {
    if (e.partyType === type && e.partyId === id) total += e.kind === 'ancienne' ? e.amount : -e.amount;
  }
  return roundMoney(total);
}

export function totalDebt(state, type) {
  return partyList(state, type).reduce((sum, p) => sum + Math.max(0, partyBalance(state, type, p.id)), 0);
}

export function addEntry(state, { partyType, partyId, amount, kind, method, note }, now = Date.now()) {
  if (!partyList(state, partyType).some((p) => p.id === partyId)) fail('Personne introuvable.');
  const value = roundMoney(positive(amount, 'Montant'));
  if (kind === 'paiement') {
    checkMethod(method);
    if (method === 'credit') fail('Choisissez comment l’argent a été payé.');
    const due = partyBalance(state, partyType, partyId);
    if (value > due) fail(`Le montant dépasse la dette (${Math.max(0, due)} F).`);
  } else if (kind !== 'ancienne') fail('Type inconnu.');
  const entry = { id: newId(), date: iso(now), partyType, partyId, amount: value, kind, method: kind === 'paiement' ? method : null, note: text(note) };
  state.entries.push(entry);
  return entry;
}

/** Transforme les lignes saisies (unités ou cartons) en lignes chiffrées. */
function buildLines(state, items, label) {
  if (!Array.isArray(items) || items.length === 0) fail('Ajoutez au moins un produit.');
  return items.map((item) => {
    const product = findProduct(state, item.productId);
    const pack = Boolean(item.pack);
    if (pack && !(product.packSize > 1)) fail(`${product.name} n’a pas de carton défini.`);
    const units = roundQty(positive(item.units, `Quantité de ${product.name}`));
    const unitPrice = roundCost(notNegative(item.unitPrice, `${label} de ${product.name}`));
    return {
      productId: product.id,
      name: product.name,
      pack,
      unit: pack ? product.packName : product.unit,
      units,
      qty: roundQty(pack ? units * product.packSize : units),
      unitPrice,
      total: roundMoney(units * unitPrice),
    };
  });
}

function sumByProduct(lines) {
  const map = new Map();
  for (const l of lines) map.set(l.productId, roundQty((map.get(l.productId) ?? 0) + l.qty));
  return map;
}

export function recordSale(state, data, now = Date.now()) {
  const lines = buildLines(state, data.items, 'Prix');
  for (const [productId, needed] of sumByProduct(lines)) {
    const p = findProduct(state, productId);
    if (needed > p.stock) fail(`Stock insuffisant : il reste ${withUnit(p.stock, p.unit)} de ${p.name}.`);
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const discount = roundMoney(notNegative(data.discount || 0, 'Remise'));
  if (discount > subtotal) fail('La remise dépasse le total.');
  const total = subtotal - discount;
  const method = checkMethod(data.method);
  const received = method === 'credit' ? 0
    : data.received === undefined || data.received === '' || data.received === null ? total
      : roundMoney(notNegative(data.received, 'Montant reçu'));
  const paid = Math.min(received, total);
  const customerName = text(data.customerName);
  if (paid < total && !customerName && !data.customerId) fail('Pour un crédit, écrivez le nom du client.');

  let customerId = data.customerId || null;
  if (!customerId && customerName) customerId = saveParty(state, 'client', { name: customerName, phone: data.customerPhone }).id;

  state.counters.sale += 1;
  const sale = {
    id: newId(),
    no: `V-${String(state.counters.sale).padStart(6, '0')}`,
    date: iso(now),
    items: lines.map((l) => ({ ...l, cost: findProduct(state, l.productId).cost })),
    discount, total, paid,
    change: Math.max(0, received - total),
    method, customerId,
    cancelledAt: null,
  };
  state.sales.push(sale);
  for (const l of lines) move(state, findProduct(state, l.productId), 'vente', -l.qty, now, { ref: sale.no });
  return sale;
}

export function cancelSale(state, id, now = Date.now()) {
  const sale = state.sales.find((s) => s.id === id) ?? fail('Vente introuvable.');
  if (sale.cancelledAt) fail('Cette vente est déjà annulée.');
  sale.cancelledAt = iso(now);
  for (const l of sale.items) move(state, findProduct(state, l.productId), 'annulation-vente', l.qty, now, { ref: sale.no });
  return sale;
}

export function recordPurchase(state, data, now = Date.now()) {
  const lines = buildLines(state, data.items, "Prix d'achat");
  const total = lines.reduce((s, l) => s + l.total, 0);
  const method = checkMethod(data.method);
  const paid = method === 'credit' ? 0
    : data.paid === undefined || data.paid === '' || data.paid === null ? total
      : roundMoney(notNegative(data.paid, 'Montant payé'));
  if (paid > total) fail('Le montant payé dépasse le total.');
  const supplierName = text(data.supplierName);
  if (paid < total && !supplierName && !data.supplierId) fail('Pour un achat à crédit, écrivez le nom du fournisseur.');

  let supplierId = data.supplierId || null;
  if (!supplierId && supplierName) supplierId = saveParty(state, 'fournisseur', { name: supplierName }).id;

  state.counters.purchase += 1;
  const purchase = {
    id: newId(),
    no: `A-${String(state.counters.purchase).padStart(6, '0')}`,
    date: iso(now),
    items: lines,
    total, paid, method, supplierId,
    cancelledAt: null,
  };
  state.purchases.push(purchase);
  for (const l of lines) {
    const p = findProduct(state, l.productId);
    // Coût moyen pondéré : mélange l'ancien stock et le nouvel arrivage.
    const unitCost = l.total / l.qty;
    const oldStock = Math.max(0, p.stock);
    p.cost = roundCost((oldStock * p.cost + l.qty * unitCost) / (oldStock + l.qty));
    move(state, p, 'achat', l.qty, now, { ref: purchase.no });
  }
  return purchase;
}

export function cancelPurchase(state, id, now = Date.now()) {
  const purchase = state.purchases.find((p) => p.id === id) ?? fail('Achat introuvable.');
  if (purchase.cancelledAt) fail('Cet achat est déjà annulé.');
  for (const [productId, needed] of sumByProduct(purchase.items)) {
    const p = findProduct(state, productId);
    if (needed > p.stock) fail(`Impossible : une partie de ${p.name} est déjà vendue.`);
  }
  purchase.cancelledAt = iso(now);
  for (const l of purchase.items) {
    const p = findProduct(state, l.productId);
    const rest = p.stock - l.qty;
    if (rest > 0) p.cost = roundCost(Math.max(0, p.stock * p.cost - l.total) / rest);
    move(state, p, 'annulation-achat', -l.qty, now, { ref: purchase.no });
  }
  return purchase;
}

export function adjustStock(state, { productId, type, qty, note }, now = Date.now()) {
  const product = findProduct(state, productId);
  const kind = ADJUST_TYPES[type] ?? fail('Choisissez un motif.');
  const amount = roundQty(positive(qty, 'Quantité'));
  if (kind.sign < 0 && amount > product.stock) fail(`Il reste seulement ${withUnit(product.stock, product.unit)}.`);
  move(state, product, type, kind.sign * amount, now, { note: text(note) });
}

/** Inventaire : counts = [{ productId, counted }]. Retourne le nombre de corrections. */
export function applyInventory(state, counts, now = Date.now()) {
  const checked = counts.map(({ productId, counted }) => ({
    product: findProduct(state, productId),
    counted: roundQty(notNegative(counted, 'Quantité comptée')),
  }));
  let changed = 0;
  for (const { product, counted } of checked) {
    const delta = roundQty(counted - product.stock);
    if (delta !== 0) { move(state, product, 'inventaire', delta, now); changed += 1; }
  }
  return changed;
}

export function addExpense(state, { category, amount, method, note }, now = Date.now()) {
  const value = roundMoney(positive(amount, 'Montant'));
  checkMethod(method);
  if (method === 'credit') fail('Choisissez comment la dépense a été payée.');
  const expense = { id: newId(), date: iso(now), category: text(category) || 'Autre', amount: value, method, note: text(note) };
  state.expenses.push(expense);
  return expense;
}

export function deleteExpense(state, id) {
  state.expenses = state.expenses.filter((e) => e.id !== id);
}

export const activeProducts = (state) => state.products.filter((p) => !p.archived);
export const lowStock = (state) => activeProducts(state).filter((p) => p.stock <= p.minStock);
export const stockValue = (state) => roundMoney(activeProducts(state).reduce((s, p) => s + Math.max(0, p.stock) * p.cost, 0));

export function expiringSoon(state, now = Date.now(), days = 30) {
  const limit = dayKey(new Date(now).getTime() + days * 86400000);
  return activeProducts(state)
    .filter((p) => p.expiry && p.stock > 0 && p.expiry <= limit)
    .sort((a, b) => a.expiry.localeCompare(b.expiry));
}

/** Rapport entre deux jours inclus (AAAA-MM-JJ). */
export function report(state, from, to) {
  const inRange = (d) => { const k = dayKey(d); return k >= from && k <= to; };
  const r = {
    salesCount: 0, revenue: 0, costOfGoods: 0, grossProfit: 0, losses: 0, expenses: 0, netProfit: 0,
    creditGiven: 0, purchases: 0, cash: {}, top: [],
  };
  const cash = (method, inAmount, outAmount) => {
    if (!inAmount && !outAmount) return;
    const c = (r.cash[method] ??= { in: 0, out: 0 });
    c.in += inAmount;
    c.out += outAmount;
  };
  const top = new Map();

  for (const s of state.sales) {
    if (s.cancelledAt || !inRange(s.date)) continue;
    r.salesCount += 1;
    r.revenue += s.total;
    r.creditGiven += s.total - s.paid;
    cash(s.method, s.paid, 0);
    for (const l of s.items) {
      r.costOfGoods += l.qty * l.cost;
      const t = top.get(l.productId) ?? { name: l.name, qty: 0, total: 0 };
      t.qty = roundQty(t.qty + l.qty);
      t.total += l.total;
      top.set(l.productId, t);
    }
  }
  for (const p of state.purchases) {
    if (p.cancelledAt || !inRange(p.date)) continue;
    r.purchases += p.total;
    cash(p.method, 0, p.paid);
  }
  for (const e of state.entries) {
    if (e.kind !== 'paiement' || !inRange(e.date)) continue;
    cash(e.method, e.partyType === 'client' ? e.amount : 0, e.partyType === 'client' ? 0 : e.amount);
  }
  for (const e of state.expenses) {
    if (!inRange(e.date)) continue;
    r.expenses += e.amount;
    cash(e.method, 0, e.amount);
  }
  for (const m of state.movements) {
    const isLoss = m.type === 'inventaire' || (ADJUST_TYPES[m.type]?.sign === -1);
    if (isLoss && inRange(m.date)) r.losses += -m.delta * m.cost;
  }

  r.costOfGoods = roundMoney(r.costOfGoods);
  r.losses = roundMoney(r.losses);
  r.grossProfit = r.revenue - r.costOfGoods;
  r.netProfit = r.grossProfit - r.losses - r.expenses;
  r.top = [...top.values()].sort((a, b) => b.total - a.total).slice(0, 10);
  return r;
}

/** Fichier CSV lisible par Excel en français. */
export function toCsv(rows) {
  const cell = (v) => {
    let s = typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? '');
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}`;
}

/** Vérifie un fichier de sauvegarde avant de remplacer les données. */
export function parseBackup(json) {
  let data;
  try { data = JSON.parse(json); } catch { fail('Ce fichier n’est pas une sauvegarde WAARI.'); }
  const s = data?.app === 'WAARI' ? data.state : null;
  if (!s || s.version !== 1) fail('Ce fichier n’est pas une sauvegarde WAARI.');
  const base = createState();
  const out = {
    ...base,
    shop: { ...base.shop, ...s.shop },
    settings: { ...base.settings, ...s.settings },
    device: { ...base.device, ...s.device },
    counters: { ...base.counters, ...s.counters },
  };
  for (const key of ['products', 'sales', 'purchases', 'movements', 'customers', 'suppliers', 'entries', 'expenses']) {
    if (!Array.isArray(s[key]) || s[key].some((x) => !x || typeof x !== 'object')) fail('Sauvegarde abîmée.');
    out[key] = s[key];
  }
  return out;
}

export const makeBackup = (state, now = Date.now()) => JSON.stringify({ app: 'WAARI', exportedAt: iso(now), state });
