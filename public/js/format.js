// Formatage (FCFA, quantités, dates) et échappement HTML.

export const roundMoney = (n) => Math.round(Number(n) || 0);
export const roundQty = (n) => Math.round((Number(n) || 0) * 1000) / 1000;
export const roundCost = (n) => Math.round((Number(n) || 0) * 100) / 100;

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const qf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });

export const money = (n) => `${nf.format(roundMoney(n))} F`;
export const qty = (n) => qf.format(roundQty(n));

/** « 1 sac », « 3 sacs », « 5 kg » : en français, le pluriel commence à 2. */
export const unitName = (n, unit) => (Math.abs(Number(n)) >= 2 && unit !== 'kg' && !/[sxz]$/i.test(unit) ? `${unit}s` : unit);
export const amount = (n, unit) => `${qty(n)} ${unitName(roundQty(n), unit)}`;

/** Lit un nombre tapé par l'utilisateur : « 12 500 » ou « 2,5 ». Vide ou invalide : NaN. */
export function parseNumber(value) {
  if (typeof value === 'number') return value;
  const cleaned = String(value ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (cleaned === '') return NaN;
  return Number(cleaned);
}

const pad = (n) => String(n).padStart(2, '0');

/** Jour local au format AAAA-MM-JJ. */
export function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const dateFr = (date) => new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const timeFr = (date) => new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const dateTimeFr = (date) => `${dateFr(date)} ${timeFr(date)}`;

/** Numéro pour wa.me : un numéro malien à 8 chiffres reçoit l'indicatif 223. */
export function whatsappNumber(phone) {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 8) digits = `223${digits}`;
  return digits;
}

export function whatsappLink(phone, text) {
  return `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;
}

export const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

class Safe {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = (s) => new Safe(String(s));

/** Gabarit HTML : toute valeur insérée est échappée, sauf le résultat de html`` ou raw(). */
export function html(strings, ...values) {
  const render = (v) => {
    if (v instanceof Safe) return v.s;
    if (Array.isArray(v)) return v.map(render).join('');
    if (v === null || v === undefined || v === false) return '';
    return escapeHtml(v);
  };
  let out = strings[0];
  values.forEach((v, i) => { out += render(v) + strings[i + 1]; });
  return new Safe(out);
}
