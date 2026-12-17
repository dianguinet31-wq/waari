import { app, commit, isOwner } from '../context.js';
import { $, actions, sheet, toast, confirmAsk, html } from '../ui.js';
import { money, amount, dateTimeFr, whatsappLink } from '../format.js';
import { cancelSale, methodLabel } from '../core.js';

export function receiptText(sale) {
  const { shop, customers } = app.state;
  const customer = customers.find((c) => c.id === sale.customerId);
  const lines = [
    shop.name || 'Ma boutique',
    [shop.address, shop.phone].filter(Boolean).join(' - '),
    `Reçu ${sale.no} du ${dateTimeFr(sale.date)}`,
    customer ? `Client : ${customer.name}` : '',
    '--------------------------------',
    ...sale.items.map((l) => `${l.name}\n  ${amount(l.units, l.unit)} x ${money(l.unitPrice)} = ${money(l.total)}`),
    '--------------------------------',
    sale.discount ? `Remise : ${money(sale.discount)}` : '',
    `TOTAL : ${money(sale.total)}`,
    `Payé (${methodLabel(sale.method)}) : ${money(sale.paid)}`,
    sale.total > sale.paid ? `Reste à payer : ${money(sale.total - sale.paid)}` : '',
    sale.change ? `Monnaie rendue : ${money(sale.change)}` : '',
    sale.cancelledAt ? '*** VENTE ANNULÉE ***' : '',
    'Merci et à bientôt !',
  ];
  return lines.filter(Boolean).join('\n');
}

export function showReceipt(saleId, { justSold = false, onChange } = {}) {
  const sale = app.state.sales.find((s) => s.id === saleId);
  const customer = app.state.customers.find((c) => c.id === sale.customerId);
  const content = receiptText(sale);
  const s = sheet(justSold ? 'Vente enregistrée' : `Reçu ${sale.no}`, html`
    ${justSold && sale.change ? html`<p class="change">Rendre au client : <strong>${money(sale.change)}</strong></p>` : ''}
    <pre class="receipt">${content}</pre>
    <div class="stack">
      <a class="btn primary" target="_blank" rel="noopener"
         href="${customer?.phone ? whatsappLink(customer.phone, content) : `https://wa.me/?text=${encodeURIComponent(content)}`}">Envoyer par WhatsApp</a>
      <button type="button" class="btn" data-action="print">Imprimer</button>
      ${!justSold && isOwner() && !sale.cancelledAt ? html`<button type="button" class="btn danger" data-action="cancel">Annuler cette vente</button>` : ''}
      <button type="button" class="btn" data-action="close">${justSold ? 'Nouvelle vente' : 'Fermer'}</button>
    </div>`);
  actions(s.body, {
    print: () => { $('#print').textContent = content; window.print(); },
    close: () => s.close(),
    cancel: async () => {
      if (!(await confirmAsk(`Annuler la vente ${sale.no} ? Les produits reviennent en stock.`, 'Annuler la vente', true))) return;
      await commit((st) => cancelSale(st, sale.id));
      s.close();
      toast('Vente annulée');
      onChange?.();
    },
  });
}
