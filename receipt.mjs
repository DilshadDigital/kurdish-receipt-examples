// Turns the fictional sale into receipt HTML. `broken: true` gives the same receipt with the three usual mistakes.
import { readFileSync } from 'node:fs';

const load = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
export const sale = load('sale.json');
export const strings = load('strings.json');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// FIX 1: anything that must read left to right gets its own isolated run.
const ltr = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`;

// Product names are free text, so find the Latin or number runs inside them ("LED", "100W", "3x2.5").
const RUN = /[A-Za-z0-9]+(?:[-.,/+×][A-Za-z0-9]+)*%?/g;
const isolateRuns = (s) => s.split(new RegExp(`(${RUN.source})`)).map((part, i) => (i % 2 ? ltr(part) : esc(part))).join('');

// FIX 2: dinar has no decimals on a receipt, dollars have two. Both are stored as whole numbers (dinars, cents).
const group = (n, decimals) => n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
export const iqd = (n) => group(n, 0);
export const usd = (cents) => `$${group(cents / 100, 2)}`;

export function totals({ items, discountPercent, paidUsdCents, paidIqd, iqdPerUsd }) {
  const subtotal = items.reduce((sum, i) => sum + i.qty * i.priceIqd, 0);
  const discount = Math.round((subtotal * discountPercent) / 100);
  const total = subtotal - discount;
  const due = total - paidIqd - Math.round((paidUsdCents * iqdPerUsd) / 100);
  return { subtotal, discount, total, due };
}

export function receiptHtml(lang, size, { broken = false } = {}) {
  const t = strings[lang];
  const sum = totals(sale);
  const value = broken ? esc : ltr;
  const name = broken ? esc : isolateRuns;
  const dinar = (n) => `${value(broken ? group(n, 2) : iqd(n))} ${t.iqd}`;
  const pair = (label, html, cls = '') => `<p class="${cls}"><span>${label}:</span> <span>${html}</span></p>`;

  const rows = sale.items.map((i) => `
      <tr>
        <td class="name">${name(t.items[i.name])}<small>${t.sku}: ${value(i.sku)}</small></td>
        <td class="qty">${value(i.qty)}</td>
        <td class="price">${dinar(i.priceIqd)}</td>
        <td class="amount">${dinar(i.qty * i.priceIqd)}</td>
      </tr>`).join('');

  return `<!doctype html>
<html lang="${lang}" dir="${t.dir}" class="${size}${broken ? ' broken' : ''}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${t.receipt} (${size}${broken ? ', broken' : ''})</title>
<link rel="stylesheet" href="../receipt.css">
</head>
<body>
  <header>
    <p class="sample">${t.sample}</p>
    <h1>${t.shop}</h1>
    <h2>${t.receipt}</h2>
  </header>
  <section class="meta">
    ${pair(t.receiptNo, value(sale.receiptNo))}
    ${pair(t.date, value(sale.date))}
    ${pair(t.customer, t.customerName)}
    ${pair(t.phone, value(sale.phone))}
  </section>
  <table>
    <thead><tr><th>${t.item}</th><th>${t.qty}</th><th>${t.price}</th><th>${t.amount}</th></tr></thead>
    <tbody>${rows}
    </tbody>
  </table>
  <section class="totals">
    ${pair(t.subtotal, dinar(sum.subtotal))}
    ${pair(`${t.discount} ${value(`${sale.discountPercent}%`)}`, dinar(-sum.discount))}
    ${pair(t.total, dinar(sum.total), 'total')}
    ${pair(t.rate, `${value(usd(100))} = ${dinar(sale.iqdPerUsd)}`)}
    ${pair(t.paidUsd, value(usd(sale.paidUsdCents)))}
    ${pair(t.paidIqd, dinar(sale.paidIqd))}
    ${pair(t.due, dinar(sum.due), 'due')}
  </section>
  <footer>${t.thanks}</footer>
</body>
</html>
`;
}

// Every string a reader must see in this exact left-to-right order, whatever the language around it.
export function mustReadLeftToRight(lang) {
  const { subtotal, discount, total, due } = totals(sale);
  return [
    sale.receiptNo, sale.date, sale.phone, `${sale.discountPercent}%`,
    ...sale.items.flatMap((i) => [i.sku, iqd(i.priceIqd), iqd(i.qty * i.priceIqd)]),
    ...sale.items.flatMap((i) => strings[lang].items[i.name].match(RUN) ?? []),
    iqd(subtotal), iqd(-discount), iqd(total), iqd(sale.iqdPerUsd), iqd(sale.paidIqd), iqd(due),
    usd(100), usd(sale.paidUsdCents),
  ];
}
