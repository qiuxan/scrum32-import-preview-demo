'use strict';
// Made-up statements. "existing" marks rows the user already imported.
const FILES = {
  amex: {
    name: 'amex.csv', about: 'A format Swanpan knows. Nothing to answer.', bank: 'Amex', header: true, known: 'out',
    cols: ['Date', 'Date Processed', 'Description', 'Amount'], map: { date: 0, desc: 2, amount: 3 }, order: 'dmy',
    rows: [
      ['14/12/2026', '15/12/2026', 'WOOLWORTHS, SYDNEY', '86.40'],
      ['13/12/2026', '14/12/2026', 'SHELL COBURG', '62.15'],
      ['12/12/2026', '13/12/2026', 'NETFLIX.COM', '18.99'],
      ['11/12/2026', '12/12/2026', 'AMAZON AU REFUND', '-24.95'],
      ['10/12/2026', '10/12/2026', 'DIRECT DEBIT RECEIVED - THANK YOU', '-500.00'],
      ['09/12/2026', '10/12/2026', 'INCOME PROTECTION PREMIUM', '80.00'],
      ['08/12/2026', '09/12/2026', 'CHEMIST WAREHOUSE', '23.50']],
    notes: { 3: 'refund', 4: 'repayment', 6: 'existing' }, flags: {}
  },
  card: {
    name: 'card-statement.csv', about: 'An unknown card. Swanpan asks which way the money went.', bank: '', header: true, known: null,
    cols: ['Trans Date', 'Details', 'Value'], map: { date: 0, desc: 1, amount: 2 }, order: 'dmy',
    hint: 'We think positive means spent, because most of these rows read like purchases. Please confirm.',
    rows: [
      ['18/12/2026', 'KMART MELBOURNE', '45.00'],
      ['17/12/2026', 'UBER TRIP', '21.30'],
      ['16/12/2026', 'JB HI-FI REFUND', '-35.00'],
      ['15/12/2026', 'PAYMENT RECEIVED', '-420.00'],
      ['14/12/2026', 'INTEREST', '12.40'],
      ['13/12/2026', 'ALDI BRUNSWICK', '58.75']],
    notes: { 2: 'refund', 3: 'repayment' },
    flags: { 4: { ask: 'Interest can be earned or charged. Which is this?', options: [['Charged to me', { side: 'out' }], ['Paid to me', { side: 'in' }]] } }
  },
  everyday: {
    name: 'everyday-account.csv', about: 'No column names, unclear dates and rows to check.', bank: '', header: false, known: null,
    cols: ['Column 1', 'Column 2', 'Column 3'], map: { date: 0, desc: 2, amount: 1 }, order: null,
    hint: 'We think negative means spent, because the salary row is positive. Please confirm.',
    rows: [
      ['11/12/2026', '-64.20', 'COLES GLENROY'],
      ['10/12/2026', '3000.00', 'SALARY ACME PTY LTD'],
      ['09/12/2026', '-150.00', 'TRANSFER TO J SMITH'],
      ['08/12/2026', '-500.00', 'CREDIT CARD PAYMENT'],
      ['05/12/2026', '0.00', 'MONTHLY FEE WAIVED'],
      ['03/12/2026', '-38.90', 'ORIGIN ENERGY']],
    notes: { 3: 'repayment', 4: 'zero' },
    flags: { 2: { ask: 'Is this a payment to someone, or a move between your own accounts?', options: [['Payment to someone', {}], ['Between my accounts', { note: 'transfer' }]] } }
  }
};
const NOTES = {
  refund: 'Refund. Lowers your spending, not counted as income.',
  repayment: 'Card repayment. Saved, but not counted as spending or income.',
  transfer: 'Between your accounts. Saved, but not counted as spending or income.',
  existing: 'Already imported. We’ll skip it.',
  zero: 'No money moved. We’ll leave it out.',
  left: 'You chose to leave this out.'
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = c => '$' + (Math.abs(c) / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cents = v => /^-?\d+(\.\d+)?$/.test(v) ? Math.round(parseFloat(v) * 100) : null;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
let S = null, sides = {};

function open(key) {
  const f = FILES[key];
  S = { f, bank: f.bank, map: { ...f.map }, positive: f.known, order: f.order, answers: {}, filter: 'all', raw: false };
  sides = {}; review(); app.focus(); scrollTo(0, 0);
}
function date(v, order = S.order) {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(v); if (!m) return null;
  if (!order) return v;
  const [d, mo] = order === 'dmy' ? [m[1], m[2]] : [m[2], m[1]];
  return +mo > 12 ? null : `${+d} ${MONTHS[mo - 1]} ${m[3]}`;
}
// Everything on screen is worked out from the original values each time.
function compute() {
  const { f, map } = S, errors = [];
  if (!f.rows.some(r => date(r[map.date], 'dmy'))) errors.push(`${f.cols[map.date]} doesn’t contain dates. Choose another column.`);
  if (!f.rows.some(r => cents(r[map.amount]) !== null)) errors.push(`${f.cols[map.amount]} doesn’t contain amounts. Choose another column.`);
  if (map.desc === map.date || map.desc === map.amount) errors.push('Choose a different column for the description.');
  const rows = f.rows.map((r, i) => {
    const raw = cents(r[map.amount]), flag = f.flags[i], a = S.answers[i], pick = a >= 0 ? flag.options[a][1] : {};
    const note = a === 'skip' ? 'left' : pick.note || f.notes[i];
    let side = raw === null || !S.positive ? null : (raw > 0) === (S.positive === 'out') ? 'out' : 'in';
    if (side && pick.side) side = pick.side;
    const skip = ['existing', 'zero', 'left'].includes(note);
    return { i, raw, side, note, flag, answer: a, skip, open: !!flag && a === undefined, date: date(r[map.date]) || r[map.date], desc: r[map.desc], file: r[map.amount] };
  });
  const live = rows.filter(r => !r.skip && r.side && !r.open), sum = (t) => live.filter(t).reduce((n, r) => n + Math.abs(r.raw), 0);
  const uncounted = r => r.note === 'repayment' || r.note === 'transfer';
  const refunds = sum(r => r.note === 'refund' && r.side === 'in');
  const todo = [];
  if (errors.length) todo.push('Fix the columns');
  if (!S.bank.trim()) todo.push('Enter the bank');
  if (!S.order) todo.push('Confirm the dates');
  if (!S.positive) todo.push('Confirm which way the money went');
  const flagged = rows.filter(r => r.open).length; if (flagged) todo.push(`Check ${plural(flagged, 'row')}`);
  return { rows, errors, todo, flagged, refunds, out: sum(r => r.side === 'out' && !uncounted(r)) - refunds, in: sum(r => r.side === 'in' && !uncounted(r) && r.note !== 'refund'), not: sum(uncounted), count: rows.filter(r => !r.skip).length };
}
const select = (k, label) => `<select data-map="${k}" aria-label="${label}">${S.f.cols.map((c, i) => `<option value="${i}" ${S.map[k] === i ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
const option = (name, value, checked, title, sub) => `<label class="opt"><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}><b>${title}</b><small>${sub}</small></label>`;

function rowHtml(r) {
  const amt = r.side ? `<span class="${r.side === 'out' ? 'o' : 'i'}" data-amt="${r.i}">${money(r.raw)}</span>` : '<span class="q">In or out?</span>';
  const fix = r.flag ? `<div class="fix">${r.open ? `<p>${r.flag.ask}</p>` : ''}${r.flag.options.map(([t], n) => `<button type="button" data-row="${r.i}" data-a="${n}" aria-pressed="${r.answer === n}">${t}</button>`).join('')}<button type="button" data-row="${r.i}" data-a="skip" aria-pressed="${r.answer === 'skip'}">Leave it out</button></div>` : '';
  return `<div class="row ${r.open ? 'flag' : ''} ${r.skip ? 'off' : ''}" role="row"><div class="date" role="cell">${esc(r.date)}</div><div class="desc" role="cell"><b>${esc(r.desc)}</b>${r.note ? `<span class="tag">${NOTES[r.note]}</span>` : ''}${fix}</div><div class="infile" role="cell">${esc(r.file)}</div><div class="beam" role="cell">${amt}</div></div>`;
}
function review() {
  const { f } = S, c = compute(), first = f.rows[0], a = cents(first[S.map.amount]), pos = f.rows.find(r => cents(r[S.map.amount]) > 0) || first;
  const ex = (row, spent) => `${esc(row[S.map.desc])} was ${money(cents(row[S.map.amount]) || 0)} ${spent ? 'you spent' : 'you received'}`;
  const example = S.f.known || a === null ? pos : first, exPos = (cents(example[S.map.amount]) || 0) > 0;
  const shown = c.rows.filter(r => S.filter === 'all' || (S.filter === 'check' ? r.flag : r.skip));
  const amb = f.rows[f.rows.length - 1][S.map.date];
  app.innerHTML = `
  <h1>Check before you import</h1><p class="lead">${esc(f.name)} has ${plural(f.rows.length, 'row')}. Nothing is saved until you choose Import.</p>
  <section class="read" aria-label="What we read from the file">
    <p class="sentence">This file is from <input id="bank" list="banks" value="${esc(S.bank)}" placeholder="Which bank?" aria-label="Bank" class="${S.bank.trim() ? '' : 'need'}">. The date is in ${select('date', 'Date column')}, the description is in ${select('desc', 'Description column')} and the amount is in ${select('amount', 'Amount column')}.</p>
    <datalist id="banks"><option>Amex<option>ANZ<option>CBA<option>ING<option>NAB<option>Westpac</datalist>
    ${c.errors.map(e => `<p class="err" role="alert">${esc(e)}</p>`).join('')}
    <button type="button" class="link more" id="raw" aria-expanded="${S.raw}">${S.raw ? 'Hide the original file' : 'Show the original file'}</button>
    ${S.raw ? `<div class="rawwrap"><table class="raw"><tr>${f.cols.map((h, i) => `<th class="${Object.values(S.map).includes(i) ? 'used' : ''}">${esc(h)}</th>`).join('')}</tr>${f.rows.map(r => `<tr>${r.map((v, i) => `<td class="${Object.values(S.map).includes(i) ? 'used' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}
  </section>
  ${f.order === null ? `<section class="ask ${S.order ? '' : 'open'}"><h2>What date is ${esc(amb)}?</h2><p>Every day in this file is 12 or lower, so we can’t tell the day from the month.</p><fieldset class="opts"><legend class="sr">Date order</legend>${option('order', 'dmy', S.order === 'dmy', date(amb, 'dmy') || amb, 'Day first')}${option('order', 'mdy', S.order === 'mdy', date(amb, 'mdy') || amb, 'Month first')}</fieldset></section>` : ''}
  <section class="ask ${S.positive ? '' : 'open'}"><h2>${S.positive ? 'Which way the money went' : 'We need you to check whether this is money in or money out'}</h2>
    <p>${f.known ? 'Amex shows purchases as positive amounts, so we set this for you.' : S.positive ? f.hint.replace(' Please confirm.', '') : f.hint}</p>
    <fieldset class="opts"><legend class="sr">Meaning of positive amounts</legend>
    ${option('positive', 'out', S.positive === 'out', 'Positive amounts are money I spent', ex(example, exPos))}
    ${option('positive', 'in', S.positive === 'in', 'Positive amounts are money I received', ex(example, !exPos))}</fieldset></section>
  <div class="tools"><h2>Transactions</h2>${[['all', `All ${c.rows.length}`], ['check', `To check ${c.flagged}`], ['skip', `Won’t import ${c.rows.filter(r => r.skip).length}`]].map(([k, t]) => `<button type="button" data-filter="${k}" aria-pressed="${S.filter === k}">${t}</button>`).join('')}</div>
  <div class="tbl" role="table" aria-label="Transactions to import"><div class="row head" role="row"><div class="date" role="columnheader">Date</div><div class="desc" role="columnheader">Description</div><div class="infile" role="columnheader">In the file</div><div class="beam" role="columnheader"><span class="o">Money out</span><span class="i">Money in</span></div></div>${shown.map(rowHtml).join('') || '<p class="empty">No rows here.</p>'}</div>
  <div class="bar" id="bar"></div>`;
  bar(c); slide(c);
}
function bar(c) {
  const known = S.positive && !c.errors.length;
  const s = (t, v) => `<div class="sum"><span>${t}</span><b>${known ? v : 'Not yet known'}</b></div>`;
  $('#bar').innerHTML = `${s(c.refunds ? 'Money out, after refunds' : 'Money out', (c.out < 0 ? '-' : '') + money(c.out))}${s('Money in', money(c.in))}${s('Not counted', money(c.not))}<div class="act">${c.todo.length ? `<p>${c.todo[0]}${c.todo.length > 1 ? `, then ${c.todo.length - 1} more` : ''}</p>` : ''}<button type="button" class="btn primary" id="import" ${c.todo.length ? 'disabled' : ''}>Import ${plural(c.count, 'transaction')}</button></div>`;
}
// Amounts cross the beam when their direction changes.
function slide(c) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  c.rows.forEach(r => {
    const el = $(`[data-amt="${r.i}"]`);
    if (el && !still && sides[r.i] && r.side && sides[r.i] !== r.side)
      el.animate([{ transform: `translateX(${r.side === 'in' ? -90 : 90}px)`, opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    sides[r.i] = r.side;
  });
}
function start() {
  S = null;
  app.innerHTML = `<h1>Import a statement</h1><p class="lead">Choose a sample file to see how Swanpan checks it with you. In the real app you would drop your own CSV here.</p><ul class="files">${Object.entries(FILES).map(([k, f]) => `<li><button type="button" data-file="${k}"><b>${f.name}</b><span>${f.about}</span><b>Open</b></button></li>`).join('')}</ul>`;
}
function done() {
  const c = compute(), n = k => c.rows.filter(r => r.note === k).length, li = (x, t) => x ? `<li><b>${x}</b><span>${t}</span></li>` : '';
  app.innerHTML = `<div class="done"><h1>${plural(c.count, 'transaction')} imported</h1><p class="lead">From ${esc(S.f.name)}, saved under ${esc(S.bank.trim())}.</p><ul>${li(n('existing'), 'skipped because you already had them')}${li(n('zero'), 'left out because no money moved')}${li(n('left'), 'left out by you')}${li(n('repayment') + n('transfer'), 'saved but not counted as spending or income')}${li(n('refund'), 'refund taken off your spending')}</ul><button type="button" class="btn primary" id="again">Import another file</button><button type="button" class="btn" id="back">Back to the preview</button></div>`;
  $('#live').textContent = `${plural(c.count, 'transaction')} imported`; app.focus(); scrollTo(0, 0);
}
function rerender(selector) { review(); const el = selector && $(selector); if (el) el.focus({ preventScroll: true }); }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'restart' || b.id === 'again') { start(); app.focus(); }
  else if (b.dataset.file) open(b.dataset.file);
  else if (b.id === 'raw') { S.raw = !S.raw; rerender('#raw'); }
  else if (b.dataset.filter) { S.filter = b.dataset.filter; rerender(`[data-filter="${S.filter}"]`); }
  else if (b.dataset.row) { const { row, a } = b.dataset; S.answers[row] = a === 'skip' ? a : +a; rerender(`[data-row="${row}"][data-a="${a}"]`); }
  else if (b.id === 'import') done();
  else if (b.id === 'back') { review(); app.focus(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.map) { S.map[t.dataset.map] = +t.value; rerender(`[data-map="${t.dataset.map}"]`); }
  else if (t.name === 'positive' || t.name === 'order') { S[t.name] = t.value; rerender(`[name="${t.name}"][value="${t.value}"]`); }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'bank') return;
  S.bank = e.target.value; e.target.classList.toggle('need', !S.bank.trim()); bar(compute());
});
start();
