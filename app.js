'use strict';
const FILES = {
  amex: {
    name: 'amex.csv', about: 'A bank we know', bank: 'Amex', positive: 'out',
    cols: ['Date', 'Date Processed', 'Description', 'Amount'], map: { date: 0, desc: 2, amount: 3 },
    rows: [
      ['14/12/2026', '15/12/2026', 'WOOLWORTHS, SYDNEY', '86.40'],
      ['13/12/2026', '14/12/2026', 'SHELL COBURG', '62.15'],
      ['11/12/2026', '12/12/2026', 'AMAZON AU REFUND', '-24.95', 'Refund'],
      ['10/12/2026', '10/12/2026', 'DIRECT DEBIT RECEIVED', '-500.00', 'Card repayment, not income'],
      ['08/12/2026', '09/12/2026', 'CHEMIST WAREHOUSE', '23.50', 'Already imported']]
  },
  card: {
    name: 'card-statement.csv', about: 'A bank we don’t know', bank: '', positive: null,
    cols: ['Trans Date', 'Details', 'Value'], map: { date: 0, desc: 1, amount: 2 },
    rows: [
      ['18/12/2026', 'KMART MELBOURNE', '45.00'],
      ['17/12/2026', 'UBER TRIP', '21.30'],
      ['16/12/2026', 'JB HI-FI REFUND', '-35.00', 'Refund'],
      ['15/12/2026', 'PAYMENT RECEIVED', '-420.00', 'Card repayment, not income'],
      ['13/12/2026', 'ALDI BRUNSWICK', '58.75']]
  }
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const app = document.querySelector('#app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isAmount = v => /^-?\d+(\.\d+)?$/.test(v), isDate = v => /^\d\d\/\d\d\/\d{4}$/.test(v);
const day = v => isDate(v) ? `${+v.slice(0, 2)} ${MONTHS[v.slice(3, 5) - 1]}` : v;
let S = null;

function show(html, focus) {
  app.innerHTML = html;
  const el = focus && document.querySelector(focus);
  if (el) el.focus(); else { app.focus(); scrollTo(0, 0); }
}
function start() {
  S = null;
  show(`<h1>Import a statement</h1><p class="lead">Choose a sample file.</p><div class="choices">${Object.entries(FILES).map(([k, f]) => `<button type="button" data-file="${k}">${f.name}<small>${f.about}</small></button>`).join('')}</div>`);
}
// Ask one thing at a time, and only what the file can't tell us.
function next(focus) {
  if (!S.bank) return show(`<h1>Which bank is this from?</h1><p class="lead">${S.f.name}</p><div class="choices two">${['ANZ', 'CBA', 'Citi', 'NAB', 'Westpac', 'Other'].map(b => `<button type="button" data-bank="${b}">${b}</button>`).join('')}</div>`);
  if (!S.positive) {
    const r = S.f.rows[0];
    return show(`<h1>Did you spend or receive this?</h1><p class="lead">We’ll read the rest of the file the same way.</p><p class="sample"><span>${esc(r[S.map.desc])}</span><span>$${r[S.map.amount]}</span></p><div class="choices two"><button type="button" data-way="out">I spent it</button><button type="button" data-way="in">I received it</button></div>`);
  }
  check(focus);
}
function check(focus) {
  const { f, map } = S, usable = f.rows.every(r => isDate(r[map.date]) && isAmount(r[map.amount])) && ![map.date, map.amount].includes(map.desc);
  const rows = f.rows.map(r => {
    const spent = (parseFloat(r[map.amount]) > 0) === (S.positive === 'out'), skip = r.at(-1) === 'Already imported';
    const note = r.length > f.cols.length ? r.at(-1) : '';
    return { skip, html: `<li class="${skip ? 'skip' : ''}"><span><b>${esc(r[map.desc])}</b><small>${day(r[map.date])}${note ? `, ${note.charAt(0).toLowerCase()}${note.slice(1)}` : ''}</small></span><span class="amt ${spent || skip ? '' : 'in'}">${spent ? '-' : '+'}$${Math.abs(parseFloat(r[map.amount])).toFixed(2)}</span></li>` };
  });
  S.count = rows.filter(r => !r.skip).length;
  const pick = (k, label) => `<label>${label}<select data-map="${k}">${f.cols.map((c, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>${c}</option>`).join('')}</select></label>`;
  show(`<h1>Does this look right?</h1><p class="lead">${f.name}, from ${esc(S.bank)}</p>
  ${usable ? `<ul class="list">${rows.map(r => r.html).join('')}</ul>` : '<p class="err" role="alert">Those columns don’t match the file. Choose different ones below.</p>'}
  <button type="button" class="main" id="import" ${usable ? '' : 'disabled'}>Import ${S.count} transactions</button>
  <button type="button" class="link" id="wrong" aria-expanded="${S.fix}">Something’s wrong</button>
  ${S.fix ? `<div class="fix"><button type="button" id="swap">Swap money in and money out</button><label>Bank<input id="bank" value="${esc(S.bank)}"></label>${pick('date', 'Date')}${pick('desc', 'Description')}${pick('amount', 'Amount')}</div>` : ''}`, focus);
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'restart' || b.id === 'again') start();
  else if (b.dataset.file) { const f = FILES[b.dataset.file]; S = { f, bank: f.bank, positive: f.positive, map: { ...f.map }, fix: false }; next(); }
  else if (b.dataset.bank) { S.bank = b.dataset.bank; next(); }
  else if (b.dataset.way) { S.positive = b.dataset.way; next(); }
  else if (b.id === 'wrong') { S.fix = !S.fix; check('#wrong'); }
  else if (b.id === 'swap') { S.positive = S.positive === 'out' ? 'in' : 'out'; check('#swap'); }
  else if (b.id === 'import') show(`<h1>${S.count} transactions imported</h1><p class="lead">Saved under ${esc(S.bank)}.</p><button type="button" class="main" id="again">Import another file</button>`);
});
document.addEventListener('change', e => {
  if (e.target.dataset.map) { S.map[e.target.dataset.map] = +e.target.value; check(`[data-map="${e.target.dataset.map}"]`); }
  else if (e.target.id === 'bank' && e.target.value.trim()) { S.bank = e.target.value.trim(); check('#bank'); }
});
start();
