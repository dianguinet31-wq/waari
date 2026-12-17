import { app, commit, isOwner } from '../context.js';
import { $, render, actions, sheet, toast, onSubmit, num, html } from '../ui.js';
import { money, dateFr, whatsappLink } from '../format.js';
import { partyBalance, totalDebt, saveParty, addEntry, PAYMENT_METHODS, methodLabel } from '../core.js';
import { showReceipt } from './receipt.js';

let tab = 'client';

export function viewDebts(el) {
  if (!isOwner()) tab = 'client';
  render(el, html`
    <div class="page-head"><h1>Dettes</h1><button type="button" class="btn primary" data-action="new">${tab === 'client' ? 'Ajouter un client' : 'Ajouter un fournisseur'}</button></div>
    ${isOwner() ? html`<div class="chips">
      <button type="button" class="chip-btn ${tab === 'client' ? 'on' : ''}" data-action="tab" data-id="client">Clients</button>
      <button type="button" class="chip-btn ${tab === 'fournisseur' ? 'on' : ''}" data-action="tab" data-id="fournisseur">Fournisseurs</button>
    </div>` : ''}
    <p class="total">${tab === 'client' ? 'Les clients vous doivent' : 'Vous devez aux fournisseurs'} <strong>${money(totalDebt(app.state, tab))}</strong></p>
    <ul class="list" id="parties"></ul>`);
  const list = tab === 'client' ? app.state.customers : app.state.suppliers;
  const rows = list.map((p) => ({ ...p, balance: partyBalance(app.state, tab, p.id) })).sort((a, b) => b.balance - a.balance);
  render($('#parties', el), rows.length
    ? html`${rows.map((p) => html`<li><button type="button" class="item" data-action="open" data-id="${p.id}">
        <span class="grow"><strong>${p.name}</strong><small>${p.phone || 'Pas de numéro'}</small></span>
        <span class="amount ${p.balance > 0 ? 'neg' : 'pos'}">${p.balance > 0 ? money(p.balance) : p.balance < 0 ? `Avance ${money(-p.balance)}` : 'Rien à payer'}</span>
      </button></li>`)}`
    : html`<li class="empty">${tab === 'client' ? 'Les ventes à crédit apparaîtront ici.' : 'Les achats à crédit apparaîtront ici.'}</li>`);

  const redraw = () => viewDebts(el);
  actions(el, {
    tab: ({ id }) => { tab = id; redraw(); },
    new: () => partyForm(redraw),
    open: ({ id }) => partyDetail(tab, id, redraw),
  });
}

function partyForm(done) {
  const type = tab;
  const s = sheet(type === 'client' ? 'Nouveau client' : 'Nouveau fournisseur', html`
    <form novalidate>
      <label>Nom<input name="name" autocomplete="off" required></label>
      <label>Téléphone<input name="phone" type="tel"></label>
      <button class="btn primary big">Enregistrer</button>
    </form>`);
  onSubmit($('form', s.el), async (data) => {
    const party = await commit((st) => saveParty(st, type, data));
    s.close(); done(); partyDetail(type, party.id, done);
  });
}

function partyDetail(type, id, redraw) {
  const party = (type === 'client' ? app.state.customers : app.state.suppliers).find((p) => p.id === id);
  const balance = partyBalance(app.state, type, id);
  const docs = (type === 'client' ? app.state.sales : app.state.purchases)
    .filter((d) => !d.cancelledAt && d[type === 'client' ? 'customerId' : 'supplierId'] === id && d.total > d.paid);
  const history = [
    ...docs.map((d) => ({ date: d.date, label: `${type === 'client' ? 'Vente' : 'Achat'} ${d.no} à crédit`, amount: d.total - d.paid, saleId: type === 'client' ? d.id : null })),
    ...app.state.entries.filter((e) => e.partyType === type && e.partyId === id).map((e) => ({
      date: e.date,
      label: e.kind === 'ancienne' ? `Dette ajoutée${e.note ? ` (${e.note})` : ''}` : `Paiement ${methodLabel(e.method)}`,
      amount: e.kind === 'ancienne' ? e.amount : -e.amount,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const shop = app.state.shop.name || 'la boutique';

  const s = sheet(party.name, html`
    <p class="total">${type === 'client' ? 'Il vous doit' : 'Vous lui devez'} <strong>${money(Math.max(0, balance))}</strong></p>
    <div class="stack">
      ${balance > 0 ? html`<button type="button" class="btn primary" data-action="pay">${type === 'client' ? 'Il a payé' : 'J’ai payé'}</button>` : ''}
      <button type="button" class="btn" data-action="old">Ajouter une ancienne dette</button>
      ${type === 'client' && balance > 0 && party.phone ? html`<a class="btn" target="_blank" rel="noopener"
        href="${whatsappLink(party.phone, `Bonjour ${party.name}, petit rappel : il reste ${money(balance)} à payer à ${shop}. Merci !`)}">Rappeler sur WhatsApp</a>` : ''}
      <button type="button" class="btn" data-action="edit">Modifier le nom ou le numéro</button>
    </div>
    <h3>Historique</h3>
    <ul class="history">${history.length ? history.map((h) => html`<li>
      <span class="grow">${h.saleId ? html`<button type="button" class="link" data-action="receipt" data-id="${h.saleId}">${h.label}</button>` : h.label}<small>${dateFr(h.date)}</small></span>
      <span class="${h.amount > 0 ? 'neg' : 'pos'}">${h.amount > 0 ? '+' : ''}${money(h.amount)}</span></li>`) : html`<li class="empty">Rien pour le moment.</li>`}</ul>`);

  const reopen = () => { s.close(); redraw(); partyDetail(type, id, redraw); };
  actions(s.body, {
    receipt: ({ id: saleId }) => showReceipt(saleId, { onChange: reopen }),
    pay: () => entryForm(type, id, 'paiement', balance, reopen),
    old: () => entryForm(type, id, 'ancienne', balance, reopen),
    edit: () => {
      const f = sheet('Modifier', html`<form novalidate>
        <label>Nom<input name="name" value="${party.name}" required></label>
        <label>Téléphone<input name="phone" type="tel" value="${party.phone}"></label>
        <button class="btn primary big">Enregistrer</button></form>`);
      onSubmit($('form', f.el), async (data) => {
        await commit((st) => saveParty(st, type, { ...data, id }));
        f.close(); reopen();
      });
    },
  });
}

function entryForm(type, partyId, kind, balance, done) {
  const paying = kind === 'paiement';
  const s = sheet(paying ? 'Enregistrer un paiement' : 'Ajouter une ancienne dette', html`
    <form novalidate>
      <label>Montant (F)<input name="amount" inputmode="decimal" value="${paying ? balance : ''}" required></label>
      ${paying ? html`<label>Payé par<select name="method">${PAYMENT_METHODS.filter((m) => m.id !== 'credit').map((m) => html`<option value="${m.id}">${m.label}</option>`)}</select></label>`
        : html`<label>Remarque<input name="note" placeholder="Exemple : cahier de novembre"></label>`}
      <button class="btn primary big">Enregistrer</button>
    </form>`);
  onSubmit($('form', s.el), async (data) => {
    await commit((st) => addEntry(st, { partyType: type, partyId, kind, amount: num(data.amount, 'Montant'), method: data.method, note: data.note }));
    s.close(); toast(paying ? 'Paiement enregistré' : 'Dette ajoutée'); done();
  });
}
