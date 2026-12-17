import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../public/js/core.js';
import { parseNumber, whatsappNumber, html, dayKey, amount } from '../public/js/format.js';
import { addExamples } from '../public/js/demo.js';

const NOW = new Date('2026-12-17T10:00:00Z').getTime();
const TODAY = dayKey(NOW);

function shop() {
  const s = core.createState();
  const p = core.saveProduct(s, { name: 'Savon', price: 350, cost: 250, stock: 10, minStock: 3, packSize: 24, packPrice: 7800 }, NOW);
  return { s, p };
}
const sell = (s, p, extra = {}, units = 2) => core.recordSale(s, { items: [{ productId: p.id, units, unitPrice: 350 }], method: 'especes', ...extra }, NOW);

test('une vente baisse le stock et calcule le bénéfice', () => {
  const { s, p } = shop();
  const sale = sell(s, p);
  assert.equal(sale.total, 700);
  assert.equal(sale.paid, 700);
  assert.equal(p.stock, 8);
  const r = core.report(s, TODAY, TODAY);
  assert.equal(r.revenue, 700);
  assert.equal(r.grossProfit, 200);
  assert.deepEqual(r.cash.especes, { in: 700, out: 0 });
});

test('on ne peut pas vendre plus que le stock, même sur deux lignes', () => {
  const { s, p } = shop();
  const items = [{ productId: p.id, units: 6, unitPrice: 350 }, { productId: p.id, units: 5, unitPrice: 350 }];
  assert.throws(() => core.recordSale(s, { items, method: 'especes' }), /Stock insuffisant/);
  assert.equal(p.stock, 10);
  assert.equal(s.sales.length, 0);
  assert.equal(s.counters.sale, 0);
});

test('monnaie, remise et crédit', () => {
  const { s, p } = shop();
  const cash = sell(s, p, { received: 1000, discount: 50 });
  assert.deepEqual([cash.total, cash.paid, cash.change], [650, 650, 350]);
  assert.throws(() => sell(s, p, { method: 'credit' }), /nom du client/);
  const credit = sell(s, p, { received: 200, customerName: 'Awa' });
  assert.equal(credit.paid, 200);
  assert.equal(core.partyBalance(s, 'client', credit.customerId), 500);
  assert.throws(() => core.addEntry(s, { partyType: 'client', partyId: credit.customerId, amount: 900, kind: 'paiement', method: 'orange' }), /dépasse/);
  core.addEntry(s, { partyType: 'client', partyId: credit.customerId, amount: 500, kind: 'paiement', method: 'orange' }, NOW);
  assert.equal(core.partyBalance(s, 'client', credit.customerId), 0);
  assert.equal(core.report(s, TODAY, TODAY).cash.orange.in, 500);
});

test('une vente en carton retire le bon nombre de pièces', () => {
  const { s, p } = shop();
  core.recordPurchase(s, { items: [{ productId: p.id, pack: true, units: 2, unitPrice: 6000 }], method: 'especes' }, NOW);
  assert.equal(p.stock, 58);
  assert.equal(p.cost, 250);
  core.recordSale(s, { items: [{ productId: p.id, pack: true, units: 1, unitPrice: 7800 }], method: 'wave' }, NOW);
  assert.equal(p.stock, 34);
  assert.equal(core.report(s, TODAY, TODAY).grossProfit, 7800 - 24 * 250);
});

test('le prix d’achat moyen suit les arrivages, et l’annulation le rétablit', () => {
  const { s, p } = shop();
  const a = core.recordPurchase(s, { items: [{ productId: p.id, units: 10, unitPrice: 350 }], method: 'credit', supplierName: 'Grossiste' }, NOW);
  assert.equal(p.cost, 300);
  assert.equal(core.partyBalance(s, 'fournisseur', a.supplierId), 3500);
  core.cancelPurchase(s, a.id, NOW);
  assert.deepEqual([p.stock, p.cost], [10, 250]);
  assert.equal(core.partyBalance(s, 'fournisseur', a.supplierId), 0);
});

test('annuler une vente rend le stock et efface la dette', () => {
  const { s, p } = shop();
  const sale = sell(s, p, { method: 'credit', customerName: 'Moussa' });
  core.cancelSale(s, sale.id, NOW);
  assert.equal(p.stock, 10);
  assert.equal(core.partyBalance(s, 'client', sale.customerId), 0);
  assert.equal(core.report(s, TODAY, TODAY).revenue, 0);
  assert.throws(() => core.cancelSale(s, sale.id), /déjà annulée/);
});

test('pertes, inventaire et dépenses réduisent le bénéfice net', () => {
  const { s, p } = shop();
  sell(s, p);
  core.adjustStock(s, { productId: p.id, type: 'casse', qty: 1 }, NOW);
  core.applyInventory(s, [{ productId: p.id, counted: 5 }], NOW);
  core.addExpense(s, { category: 'Transport', amount: 100, method: 'especes' }, NOW);
  assert.equal(p.stock, 5);
  const r = core.report(s, TODAY, TODAY);
  assert.equal(r.losses, 750);
  assert.equal(r.netProfit, 200 - 750 - 100);
  assert.throws(() => core.adjustStock(s, { productId: p.id, type: 'perte', qty: 6 }), /seulement/);
});

test('contrôles des produits', () => {
  const { s } = shop();
  assert.throws(() => core.saveProduct(s, { name: 'savon', price: 10 }), /existe déjà/);
  assert.throws(() => core.saveProduct(s, { name: 'Riz', price: 0 }), /plus grand que 0/);
  addExamples(s, NOW);
  addExamples(s, NOW);
  assert.equal(core.activeProducts(s).length, 6); // « Savon » existait déjà : pas de doublon
  assert.deepEqual(core.lowStock(s).map((p) => p.name), ['Lait en poudre 400 g']);
});

test('sauvegarde puis restauration', () => {
  const { s, p } = shop();
  sell(s, p);
  const copy = core.parseBackup(core.makeBackup(s));
  assert.deepEqual(copy, s);
  assert.throws(() => core.parseBackup('bonjour'), /pas une sauvegarde/);
  assert.throws(() => core.parseBackup('{"app":"WAARI","state":{"version":1,"products":3}}'), /abîmée/);
});

test('formats', () => {
  assert.equal(parseNumber('12 500'), 12500);
  assert.equal(parseNumber('2,5'), 2.5);
  assert.ok(Number.isNaN(parseNumber('')));
  assert.equal(whatsappNumber('76 12 34 56'), '22376123456');
  assert.equal(whatsappNumber('+223 76123456'), '22376123456');
  assert.equal(String(html`<b>${'<img src=x>'}</b>`), '<b>&lt;img src=x&gt;</b>');
  assert.match(core.toCsv([['=1+1', 2.5]]), /'=1\+1;2,5/);
});

test('pluriels, et une ligne sans prix n’est jamais vendue gratuitement', () => {
  assert.equal(amount(1, 'sac'), '1 sac');
  assert.equal(amount(3, 'sac'), '3 sacs');
  assert.equal(amount(5, 'kg'), '5 kg');
  const { s, p } = shop();
  assert.throws(() => core.recordSale(s, { items: [{ productId: p.id, units: 1, unitPrice: NaN }], method: 'especes' }), /entrez un nombre/);
  assert.equal(s.sales.length, 0);
});
