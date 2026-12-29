{
const X = Model, { G, P, SEG, M, START, label } = X, $ = id => document.getElementById(id);
const YEARS = [0, 1, 2, 3, 4].map(y => START + y), MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const nice = m => `${MON[m % 12]} ${START + Math.floor(m / 12)}`, esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const int = v => Math.round(v).toLocaleString('en-US').replace(/^-0$/, '0'), usd = v => (Math.round(v) < 0 ? '−$' : '$') + int(Math.abs(v));
const big = v => { const a = Math.abs(v), s = v < 0 ? '−$' : '$'; return a >= 999500 ? s + (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? s + Math.round(a / 1e3) + 'K' : s + Math.round(a); };
const add = (x, i, j) => { let t = 0; for (let m = i; m <= j; m++) t += x[m]; return t; }, yr = (x, y) => add(x, y * 12, y * 12 + 11);
const VIEWS = [['summary', 'Summary'], ['assumptions', 'Assumptions'], ['existing-base', 'Existing base'], ['per-user', 'Revenue per user'], ['tiers', 'Pricing tiers'], ['detail', 'Detail'], ['actuals', 'Actuals'], ['checks', 'Checks and R']];
const SPLIT = k => ({ k, split: 1 });
const FORM = [
  ['Single-user subscriptions', [['sub_new', 'New users per month'], ['sub_renew', 'Renewal rate when a term ends, %', 1], ['sub_price', 'ANSP: average net selling price per user per month, $'], ['sub_new', 'Term chosen by new users, %', 2], ['sub_ren', 'Term chosen when users renew, %', 2]]],
  ['Enterprise servers', [['ent_new', 'New servers per year'], ['aca_renew', 'Academic customers: renewal rate when a term ends, %', 1], ['com_renew', 'Commercial customers: renewal rate when a term ends, %', 1], ['ent_academic', 'Academic share of new servers, %', 1], ['aca_base', 'Academic customers: monthly base fee, including 10 users, $'], ['com_base', 'Commercial customers: monthly base fee, including 10 users, $'], ['ent_setup', 'One-off setup fee, $'], ['ent_seats', 'Users on a new server, including the first 10'], ['ent_new', 'Term chosen for new servers, %', 2], ['ent_ren', 'Term chosen when servers renew, %', 2]]],
  ['Enterprise user accounts beyond the first 10', [['seat_add', 'Accounts added per live server per year'], ['aca_seat_renew', 'Academic customers: renewal rate when a term ends, %', 1], ['com_seat_renew', 'Commercial customers: renewal rate when a term ends, %', 1], ['aca_seat_fee', 'Academic customers: monthly fee per account, $'], ['com_seat_fee', 'Commercial customers: monthly fee per account, $'], ['seat_new', 'Term chosen for new accounts, %', 2], ['seat_ren', 'Term chosen when accounts renew, %', 2]]]
];
const KEY = 'saas-model-v5', start = {}, view = { name: 'summary', top: 'source', by: 'type', basis: 'year', reports: Tiers.TIERS.reports };
let S, undo = [], base, r, bud, saver = null, chartNo = 0;

// ---- State: assumptions, scenario, budget, and the CSV text of the two lists (null = starting data)
const fresh = () => ({ v: 5, a: X.defaults(), sc: X.scenarioDefaults(), on: 'Base', bud: null, base: null, act: start.act });
const isGrid = a => a && Object.entries(X.defaults()).every(([k, t]) => t.every((row, g) => row.every((_, y) => Number.isFinite(a[k]?.[g]?.[y]) && a[k][g][y] >= 0)));
function adopt(d) { // accept saved state only if every part is valid
  try {
    const f = fresh(); if (!d || !isGrid(d.a)) return f;
    f.a = d.a; if (isGrid(d.bud)) f.bud = d.bud; if (f.sc[d.on]) f.on = d.on;
    for (const s in f.sc) for (const k in f.sc[s]) if (Number.isFinite(d.sc?.[s]?.[k])) f.sc[s][k] = d.sc[s][k];
    if (typeof d.base === 'string' && !X.readBase(d.base).errors.length) f.base = d.base;
    if (typeof d.act === 'string' && (d.act === '' || !X.readActuals(d.act, rowsOf(f)).errors.length)) f.act = d.act;
    return f;
  } catch { return fresh(); }
}
const rowsOf = s => X.readBase(s.base ?? start.base).rows, actsOf = s => s.act ? X.readActuals(s.act, rowsOf(s)).rows : [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const note = (t, bad) => { $('note').textContent = t; $('note').className = bad ? 'bad' : 'soft'; };
function change(f, msg = '') { undo.push(JSON.stringify(S)); if (undo.length > 50) undo.shift(); f(); save(); note(msg); calc(); }
const scen = n => X.applyScenario(S.a, S.sc[n]);
let actuals;
function calc() {
  base = rowsOf(S); actuals = actsOf(S);
  r = X.run(scen(S.on), { base, actuals }); bud = X.run(S.bud || X.defaults(), { base }); paint();
}

// ---- Charts
const CSS = v => `var(--${v})`;
function ticks(max) { const raw = max / 4 || 1, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= raw) * p; return Array.from({ length: Math.ceil(max / s - 1e-9) + 1 }, (_, i) => i * s); }
// kind: 'area' (stacked), 'line', 'bar' (stacked). series: {name, color, v}
function chart(id, { kind, series, fmt, months, split = 0, ends, peak, yearly }) {
  const el = $(id); el._draw = () => {
    const W = el.clientWidth; if (!W) return;
    const H = parseFloat(getComputedStyle(el).getPropertyValue('--h')) || 340, L = 54, R = ends ? 134 : 10, T = 22, B = 26, n = months.length, w = W - L - R, h = H - T - B;
    const top = peak ?? (kind === 'line' ? Math.max(...series.flatMap(s => s.v)) : Math.max(...months.map((_, i) => series.reduce((t, s) => t + s.v[i], 0))));
    const tk = ticks(top || 1), max = tk.at(-1), x = i => L + (kind === 'bar' ? (i + .5) * w / n : i * w / (n - 1)), y = v => T + h - v / max * h, F = v => v.toFixed(1);
    let o = tk.map(t => `<line x1="${L}" x2="${L + w}" y1="${F(y(t))}" y2="${F(y(t))}" stroke="var(--rule)"/><text x="${L - 8}" y="${F(y(t) + 4)}" text-anchor="end">${fmt(t)}</text>`).join('');
    months.forEach((m, i) => { if (yearly) o += `<text x="${F(x(i))}" y="${H - 6}" text-anchor="middle">${START + i}</text>`; else if (m % 12 === 0) o += `<text x="${F(x(i) - (kind === 'bar' ? w / n / 2 : 0))}" y="${H - 6}">${W < 480 && n > 40 ? "'" + String(START + m / 12).slice(2) : START + m / 12}</text>`; });
    let low = months.map(() => 0);
    series.forEach(s => {
      if (kind === 'line') { o += `<polyline points="${s.v.map((v, i) => F(x(i)) + ',' + F(y(v))).join(' ')}" fill="none" stroke="${s.color}" stroke-width="${s.wide ? 3 : 2}" stroke-linejoin="round"/>`; return; }
      const hi = low.map((v, i) => v + s.v[i]);
      if (kind === 'area') o += `<path d="M${hi.map((v, i) => F(x(i)) + ',' + F(y(v))).join('L')}L${low.map((v, i) => F(x(i)) + ',' + F(y(v))).reverse().join('L')}Z" fill="${s.color}" stroke="var(--bg)" stroke-width="1.5"/>`;
      else hi.forEach((v, i) => { const t = y(v), b = y(low[i]); if (b - t > .4) o += `<rect x="${F(x(i) - w / n * .36)}" width="${F(w / n * .72)}" y="${F(t)}" height="${F(Math.max(.5, b - t - 1))}" fill="${s.color}"/>`; });
      low = hi;
    });
    if (yearly) low.forEach((v, i) => { o += `<text x="${F(x(i))}" y="${F(y(v) - 6)}" text-anchor="middle" style="fill:var(--ink);font-weight:600${peak ? ';font-size:11px' : ''}">${peak >= 1e7 ? '$' + (v / 1e6).toFixed(1) + 'M' : fmt(v)}</text>`; });
    if (ends) { let last = 1e9; [...series].sort((p, q) => p.v.at(-1) - q.v.at(-1)).forEach(s => { const t = Math.min(y(s.v.at(-1)) + 4, last - 17); last = t; o += `<text x="${L + w + 8}" y="${F(t)}" style="fill:var(--ink)${s.wide ? ';font-weight:600' : ''}">${esc(s.name)} ${fmt(s.v.at(-1))}</text>`; }); }
    if (split && split < n) { const sx = x(split - .5); o += `<line x1="${F(sx)}" x2="${F(sx)}" y1="${T - 8}" y2="${T + h}" stroke="var(--ink)" stroke-dasharray="3 3"/><text x="${F(sx + 6)}" y="${T - 9}" style="fill:var(--ink)">Forecast begins</text>`; }
    o += `<line class="x" y1="${T}" y2="${T + h}" stroke="var(--ink)" visibility="hidden"/>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map(s => s.name).join(', '))}, ${yearly ? `${START} to ${YEARS[4]}` : `${nice(months[0])} to ${nice(months.at(-1))}`}. The table shows the values.">${o}</svg><div class="tip" hidden></div>`;
    const tip = el.lastChild, cross = el.querySelector('.x');
    el.onpointermove = e => {
      const px = e.clientX - el.getBoundingClientRect().left, i = Math.max(0, Math.min(n - 1, kind === 'bar' ? Math.floor((px - L) / w * n) : Math.round((px - L) / w * (n - 1))));
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible'); tip.hidden = false;
      tip.innerHTML = `<b>${yearly ? START + i : nice(months[i])}</b><br>` + series.map(s => `<i style="background:${s.color}"></i>${esc(s.name)} ${fmt(s.v[i])}`).join('<br>') + (kind !== 'line' && series.length > 1 ? `<br>Total ${fmt(series.reduce((t, s) => t + s.v[i], 0))}` : '');
      tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) + (x(i) > W / 2 ? -tip.offsetWidth - 10 : 10))) + 'px';
    };
    el.onpointerleave = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  };
  el._draw(); if (!el._ro) { el._ro = new ResizeObserver(() => { if (el._w !== el.clientWidth) { el._w = el.clientWidth; el._draw(); } }); el._ro.observe(el); }
}
const key = (id, s) => $(id).innerHTML = s.map(q => `<span><i style="background:${q.color}"></i>${esc(q.name)}</span>`).join('');
const tableOf = (id, head, body) => $(id).innerHTML = `<thead><tr>${head.map((h, i) => `<th class="${i ? h.c || '' : 'name'}">${h.t ?? h}</th>`).join('')}</tr></thead><tbody>${body.map(b => `<tr class="${b.c || ''}">${b.v.map((v, i) => i ? `<td class="${head[i].c || ''}">${v}</td>` : `<th class="name" scope="row">${esc(v)}</th>`).join('')}</tr>`).join('')}</tbody>`;
const ALL = [...Array(M).keys()];
const SRC = [['Existing contracts', 'q0', 'revOld'], ['Renewals', 'q2', 'revRen'], ['New business', 'q1', 'revNew'], ['Setup fees', 'q3', 'setupRev']];
const bySource = lines => SRC.map(([name, c, k]) => ({ name, color: CSS(c), v: ALL.map(m => lines.reduce((t, o) => t + o[k][m], 0)) })).filter((q, i) => i < 3 || q.v.some(v => v));
// One value per year: revenue over the year, ARR at the end of December (12 x that month's fees, no setup fees), or bookings signed over the year.
const yearly = x => YEARS.map((_, y) => view.basis === 'arr' ? 12 * x[y * 12 + 11] : yr(x, y));
const BOOKED = { revenue: ['booking'], feeRev: ['bkNew', 'bkRen'], revNew: ['bkNew'], revRen: ['bkRen'], revOld: [], setupRev: ['setupRev'] }; // existing contracts were booked before the model starts
const amount = (lines, k) => view.basis === 'book' ? yearly(ALL.map(m => lines.reduce((t, o) => t + BOOKED[k].reduce((z, b) => z + o[b][m], 0), 0))) : yearly(ALL.map(m => lines.reduce((t, o) => t + o[k][m] - (view.basis === 'arr' && k === 'revenue' ? o.setupRev[m] : 0), 0)));
const yearSource = lines => SRC.filter(q => view.basis !== 'arr' || q[2] !== 'setupRev').map(([name, c, k]) => ({ name, color: CSS(c), v: amount(lines, k) }));
const shown = s => view.basis === 'book' ? s.filter(q => q.name !== 'Existing contracts') : s;
const segs = (id, list, on) => $(id).innerHTML = list.map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === on}">${t}</button>`).join('');

// ---- Views
const draw = {
  summary() {
    const t = r.t, y5 = YEARS[4], arr = view.basis === 'arr', book = view.basis === 'book', lines = r.geo.flatMap(q => q.lines), sumAll = amount(lines, 'revenue'), what = arr ? 'closing ARR' : book ? 'bookings' : 'revenue';
    segs('g-basis', [['year', 'Revenue recognized per year'], ['arr', 'ARR at year end'], ['book', 'Bookings per year']], view.basis);
    const way = sumAll[4] >= sumAll[0] ? 'grows' : 'falls';
    $('finding').textContent = arr ? `Annual recurring revenue ${way} from ${big(sumAll[0])} at the end of ${START} to ${big(sumAll[4])} at the end of ${y5}` : `${book ? 'Bookings' : 'Revenue'} ${book ? way.slice(0, -1) : way} from ${big(sumAll[0])} in ${START} to ${big(sumAll[4])} in ${y5}`;
    $('basis').textContent = arr ? 'Each bar is the yearly value of all contracts live at the end of December. One-off setup fees are not included.' : book ? 'Each bar is the full value of the contracts signed that year, whatever their length, including renewals and setup fees.' : 'Each bar is the revenue recognized from January to December, with one-off setup fees shown separately.';
    const s = view.top === 'source' ? yearSource(lines) : [{ name: 'Enterprise contracts', color: CSS('s1'), v: amount(r.geo.flatMap(q => q.lines.slice(1)), 'feeRev') }, { name: 'Single-user subscriptions', color: CSS('s0'), v: amount(r.geo.map(q => q.lines[0]), 'feeRev') }, ...yearSource(lines).slice(3)];
    const months = YEARS.map((_, y) => y * 12), bars = (id, series, peak) => chart(id, { kind: 'bar', series: shown(series), fmt: big, months, yearly: 1, peak });
    segs('g-top', [['source', 'New business and renewals'], ['product', 'Products']], view.top); key('k-rev', shown(s)); bars('c-rev', s);
    $('figs').innerHTML = [[`Revenue, year 5 (${y5})`, big(yr(t.revenue, 4))], [`Closing ARR, year 5 (${y5})`, big(t.arr[59])], [`Bookings, year 5 (${y5})`, big(yr(t.booking, 4))], [`Closing deferred revenue, year 5 (${y5})`, big(t.deferred[59])], ['Single users, #', int(t.users[59]), 1], ['Enterprise servers, #', int(t.servers[59])], ['Enterprise user accounts, #', int(t.accounts[59])]].map(([k, v, line]) => `<div${line ? ' class="break"' : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const flow = (n, x, c) => ({ c, v: [n, ...YEARS.map((_, y) => usd(yr(x, y)))] }), stock = (n, x, f, c) => ({ c, v: [n, ...YEARS.map((_, y) => f(x[y * 12 + 11]))] });
    tableOf('t-years', ['', ...YEARS], [flow('Total revenue', t.revenue, 'sum'), flow('Single-user subscriptions', t.subRev), ...r.geo.map(q => flow(q.name, q.lines[0].revenue, 'sub')),
      flow('Enterprise', t.entRev), ...r.geo.map(q => flow(q.name, ALL.map(m => q.lines[1].revenue[m] + q.lines[2].revenue[m]), 'sub')),
      { v: ['Revenue growth', ...YEARS.map((_, y) => y ? ((yr(t.revenue, y) / yr(t.revenue, y - 1) - 1) * 100).toFixed(1) + '%' : '')] },
      flow('Bookings', t.booking), flow('Cancelled with servers', t.cancelled), stock('Closing deferred revenue', t.deferred, usd), stock('Closing ARR', t.arr, usd, 'sum'), stock('Single users', t.users, int), stock('Enterprise servers', t.servers, int), stock('Enterprise user accounts', t.accounts, int)]);
    const parts = view.by === 'type' ? [['Single users', r.geo.map(q => q.lines[0])], ['Academic', r.geo.flatMap(q => q.seg[0])], ['Commercial', r.geo.flatMap(q => q.seg[1])]] : r.geo.map(q => [q.name, view.by === 'geo0' ? q.lines.slice(0, 1) : q.lines.slice(1)]);
    const each = parts.map(([n, l]) => [n, yearSource(l)]), pile = x => YEARS.map((_, y) => x.reduce((z, q) => z + q.v[y], 0)), peak = Math.max(...each.flatMap(([, x]) => pile(x)));
    segs('g-by', [['type', 'By customer type'], ['geo0', 'Single users by geography'], ['geo1', 'Enterprise by geography']], view.by);
    $('multi').innerHTML = each.map(([n, x], i) => `<div><h3>${n}</h3><p class="soft">Renewals are ${(x[1].v[4] / (pile(x)[4] || 1) * 100).toFixed(0)}% in ${y5}</p><div class="chart" id="c-multi${i}" style="--h:240px"></div></div>`).join('');
    each.forEach(([, x], i) => bars('c-multi' + i, x, peak));
    const so = yearSource(lines), line = (n, v, c) => ({ c, v: [n, ...v.map(usd)] }), share = v => ({ c: 'sub', v: ['Share', ...v.map((x, y) => (x / (sumAll[y] || 1) * 100).toFixed(1) + '%')] });
    $('h-src').textContent = `Renewals bring in ${(so[1].v[4] / (sumAll[4] || 1) * 100).toFixed(0)}% of ${y5} ${what}`; key('k-src', shown(so));
    tableOf('t-src', [arr ? 'ARR at year end' : book ? 'Bookings per year' : 'Revenue recognized per year', ...YEARS], [...shown([so[2], so[1], so[0], ...so.slice(3)]).flatMap(q => [line(q.name, q.v), share(q.v)]), line(arr ? 'Closing ARR' : book ? 'Total bookings' : 'Total revenue', sumAll, 'sum')]);
    const sc = Object.keys(S.sc).map(n => ({ name: n, wide: n === S.on, color: CSS(n === S.on ? 's1' : 'soft'), run: n === S.on ? r : X.run(scen(n), { base, actuals }) })).map(q => ({ ...q, v: q.run.t.arr }));
    $('k-scen').textContent = ''; chart('c-scen', { kind: 'line', series: sc, fmt: big, months: ALL, split: r.A, ends: 1 });
    const sb = sc.map(q => [q.name, yearSource(q.run.geo.flatMap(g => g.lines)).map(w => [w.name, w.color, w.v[4]])]), most = Math.max(1, ...sb.map(([, x]) => x.reduce((t, w) => t + w[2], 0)));
    $('h-sb').textContent = `${y5} ${what} in each scenario`; key('k-sb', so.slice(1));
    $('sb').innerHTML = sb.map(([n, x]) => `<span>${n}</span><span class="stack2">${x.map(([w, c, v]) => v > 0 ? `<i style="width:${v / most * 100}%;background:${c}" title="${w} ${big(v)}"></i>` : '').join('')}</span><span>${big(x.reduce((t, w) => t + w[2], 0))}</span><span></span><span class="soft">${x.filter(w => w[2] > 0).map(w => `${w[0]} ${big(w[2])}`).join(', ')}</span><span></span>`).join('');
    const z = X.sensitivity(scen(S.on), { base, actuals }), top = Math.max(1, ...z.map(q => q.gain));
    $('h-sens').textContent = `${z[0].name.replace(/ 10%.*/, '')} ${/s$/.test(z[0].name.replace(/ 10%.*/, '')) ? 'have' : 'has'} the largest effect`;
    $('sens').innerHTML = z.map(q => `<span>${q.name}</span><i style="width:${Math.max(0, q.gain / top * 100)}%"></i><span>${big(q.gain)}</span>`).join('');
  },
  assumptions() { fields(); },
  'existing-base'() {
    const p = +$('b-prod').value, g = +$('b-geo').value, list = base.filter(b => b.p === p && (g < 0 || b.g === g)), months = ALL.slice(0, 36), unit = ['users', 'servers', 'accounts'][p];
    const s = [1, 2, 3].map(N => ({ name: `${N}-year term`, color: CSS('t' + N), v: months.map(m => list.filter(b => b.N === N && b.end === m).reduce((t, b) => t + b.n, 0)) }));
    key('k-base', s); $('k-base').insertAdjacentHTML('beforeend', `<span>${unit[0].toUpperCase() + unit.slice(1)} due for renewal each month</span>`); chart('c-base', { kind: 'bar', series: s, fmt: int, months });
    const cell = (N, y, k) => list.filter(b => (!N || b.N === N) && (y < 0 || Math.floor(b.end / 12) === y)).reduce((t, b) => t + b[k], 0);
    tableOf('t-base', ['Due in', ...YEARS.slice(0, 3), 'Total'], [...[1, 2, 3].map(N => ({ v: [`${N}-year term, ${unit}`, ...[0, 1, 2, -1].map(y => int(cell(N, y, 'n')))] })), { c: 'sum', v: [`All ${unit}`, ...[0, 1, 2, -1].map(y => int(cell(0, y, 'n')))] }, { v: ['Monthly fees due for renewal', ...[0, 1, 2, -1].map(y => usd(cell(0, y, 'v')))] }]);
    const servers = base.filter(b => b.p === 1), was = $('b-server').value, count = id => base.filter(b => b.p === 2 && b.id === id).length;
    if ($('b-server')._n !== base) { $('b-server')._n = base; const rank = b => count(b.id) + (b.end > 11 ? 10 : 0), best = [...servers].sort((a, b) => rank(b) - rank(a))[0]; $('b-server').innerHTML = servers.map(b => `<option value="${esc(b.id)}">${esc(b.id)}, ${G[b.g]}, ${SEG[b.seg].toLowerCase()}</option>`).join(''); $('b-server').value = servers.some(b => b.id === was) ? was : best?.id ?? ''; }
    const id = $('b-server').value, sv = servers.find(b => b.id === id), rows = sv ? [['Server, 10 users', sv, 's1'], ...base.filter(b => b.p === 2 && b.id === id).sort((a, b) => a.end - b.end).map(b => [`${b.n} accounts, ${b.N} yr`, b, 's0'])] : [];
    $('server').innerHTML = rows.map(([n, b, c]) => { const w = b.end / 36 * 100; return `<span>${esc(n)}</span><div><i style="width:${Math.max(.6, w)}%;background:${CSS(c)}"></i><b style="${w > 62 ? `right:${100 - w}%;padding-right:6px;color:#fff;text-shadow:0 0 3px #000a` : `left:${w}%`}">${nice(b.end)}</b></div>`; }).join('');
  },
  'per-user'() {
    const z = X.perUser(scen(S.on), r), row = (n, f, c) => ({ c, v: [n, ...YEARS.map((_, y) => f(y))] }), all = (k, y) => z.reduce((t, q) => t + q.years[y][k], 0), gap = (e, c) => c ? ((e / c - 1) * 100).toFixed(1) + '%' : '';
    $('u-title').textContent = `Users × revenue per user gives ${big(all('estimate', 4))} in ${YEARS[4]}`;
    const cols = ['s0', 't2', 's1'], top = Math.max(1, ...z.map(q => q.years[4].rate));
    $('u-bars').innerHTML = z.map((q, i) => `<span>${q.name}</span><i style="width:${q.years[4].rate / top * 100}%;background:${CSS(cols[i])}"></i><span>${usd(q.years[4].rate)}</span>`).join('');
    tableOf('t-user', ['', ...YEARS], [...z.flatMap(q => [row(q.name, y => '', 'sum'), row('Average users', y => int(q.years[y].users), 'sub'), row('Revenue per user per year', y => usd(q.years[y].rate), 'sub'), row('Estimate', y => usd(q.years[y].estimate), 'sub'), row('Contract calculation', y => usd(q.years[y].contracts), 'sub'), row('Estimate against contracts', y => gap(q.years[y].estimate, q.years[y].contracts), 'sub')]),
      row('Total estimate', y => usd(all('estimate', y)), 'sum'), row('Total from contracts', y => usd(all('contracts', y)), 'sum'), row('Difference', y => gap(all('estimate', y), all('contracts', y)))]);
  },
  tiers() {
    const names = ['Single users', 'Academic', 'Commercial'], cols = ['s0', 't2', 's1'], n = view.reports, today = X.perUser(scen(S.on), r).map(q => q.years.map(o => o.estimate)), next = Tiers.onTiers(r, n), sum = x => YEARS.map((_, y) => x.reduce((t, v) => t + v[y], 0));
    const a = sum(today), b = sum(next), gap = (p, q) => p ? `${q < p ? '−' : '+'}${Math.abs((q / p - 1) * 100).toFixed(1)}%` : '', off = b[4] / (a[4] || 1) - 1, y5 = YEARS[4];
    $('p-title').textContent = Math.abs(off) < .005 ? `The tiers bring in about the same as today’s prices in ${y5}` : `The tiers bring in ${Math.abs(off * 100).toFixed(0)}% ${off < 0 ? 'less' : 'more'} than today’s prices in ${y5}`;
    if (document.activeElement !== $('p-reports')) $('p-reports').value = n;
    let lo = 0, hi = 1e5; const at = q => sum(Tiers.onTiers(r, q))[4]; if (at(hi) >= a[4] && at(0) <= a[4]) { for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; at(m) < a[4] ? lo = m : hi = m; } $('p-even').textContent = `Both would bring in the same in ${y5} at about ${int(Math.round(hi / 10) * 10)} reports per user.`; } else $('p-even').textContent = '';
    const S3 = x => names.map((name, i) => ({ name, color: CSS(cols[i]), v: x[i] })), months = YEARS.map((_, y) => y * 12), peak = Math.max(1, ...a, ...b);
    key('k-tier', S3(today)); chart('c-now', { kind: 'bar', series: S3(today), fmt: big, months, yearly: 1, peak }); chart('c-tier', { kind: 'bar', series: S3(next), fmt: big, months, yearly: 1, peak });
    const rows = (t, p, q, c) => [{ c, v: [t, ...YEARS.map(() => '')] }, { c: 'sub', v: ['Today’s prices', ...p.map(usd)] }, { c: 'sub', v: ['Tiers', ...q.map(usd)] }, { c: 'sub', v: ['Difference', ...p.map((v, y) => gap(v, q[y]))] }];
    tableOf('t-tier', ['Yearly revenue, without setup fees', ...YEARS], [...names.flatMap((t, i) => rows(t, today[i], next[i], 'sum')), { c: 'sum', v: ['Total today', ...a.map(usd)] }, { c: 'sum', v: ['Total on the tiers', ...b.map(usd)] }, { v: ['Difference', ...a.map((v, y) => gap(v, b[y]))] }]);
    const T = Tiers.TIERS, c = v => '$' + v.toFixed(2), [b1, b2, b3] = T.two.bands;
    tableOf('t-prices', ['', 'Tier 1: Shared', 'Tier 2: Flexible', 'Tier 3: Dedicated'], [
      { v: ['Price per approved report', `${c(T.one.report)} after ${int(T.one.free)} free`, `${c(b1[1])}, then ${c(b2[1])} above ${int(b1[0])} and ${c(b3[1])} above ${int(b2[0])}`, c(T.three.report)] },
      { v: ['Own server per year', 'Not available', `${usd(T.two.server)} (optional)`, usd(T.three.server)] },
      { v: ['Minimum reports per year', 'None', int(T.two.minimum), 'None'] },
      { v: ['Add-ons per report', `${c(T.one.cluster)} clustering, ${c(T.one.reduce)} dimensionality reduction`, 'Included on up to 25% of reports', 'Included'] },
      { v: ['Academic discount', 'None', `${T.academic * 100}%`, `${T.academic * 100}%`] }]);
  },
  detail() {
    const p = +$('d-prod').value, g = +$('d-geo').value, per = $('d-per').value, sg = p ? +$('d-seg').value : -1, set = r.geo.filter((_, i) => g < 0 || i === g).map(q => sg < 0 ? q.lines[p] : q.seg[sg][p - 1]), v = k => ALL.map(m => set.reduce((t, o) => t + o[k][m], 0));
    const cols = per === 'years' ? YEARS.map((y, i) => ({ t: y, a: i * 12, b: i * 12 + 11, c: r.A >= i * 12 + 12 ? 'act' : '' })) : ALL.slice(+per * 12, +per * 12 + 12).map(m => ({ t: MON[m % 12], a: m, b: m, c: m < r.A ? 'act' : '' }));
    const row = (n, k, how, c) => { const x = v(k); return { c, v: [n, ...cols.map(q => how === 'open' ? int(x[q.a]) : how === 'end' ? int(x[q.b]) : how === 'end$' ? usd(x[q.b]) : how === '$' ? usd(add(x, q.a, q.b)) : int(add(x, q.a, q.b)))] }; };
    $('d-seg').hidden = !p; const due = v('expiring'), kept = v('renewed'), unit = ['Users', 'Servers', 'Accounts'][p], arr = row('ARR', 'mrr', 'end$', 'sum'), mrr = v('mrr'); arr.v = ['ARR', ...cols.map(q => usd(mrr[q.b] * 12))];
    $('d-title').textContent = `${sg < 0 ? '' : SEG[sg] + ': '}${P[p]}, ${g < 0 ? 'all geographies' : G[g]}: ${unit.toLowerCase()} at month end`; $('d-rev').textContent = `${sg < 0 ? '' : SEG[sg] + ': '}${P[p]}, ${g < 0 ? 'all geographies' : G[g]}: revenue per month`; const src = bySource(set); key('k-src2', src); chart('c-src2', { kind: 'area', series: src, fmt: big, months: ALL, split: r.A });
    chart('c-det', { kind: 'area', series: [{ name: unit, color: CSS('s1'), v: v('live') }], fmt: x => x >= 1e4 ? Math.round(x / 1e3) + 'K' : int(x), months: ALL, split: r.A });
    tableOf('t-det', ['', ...cols], [row('Opening', 'open', 'open'), row('New', 'new'), row('Due for renewal', 'expiring', '', 'sub'), row('Renewed for 1 year', 'ren1', '', 'sub'), row('Renewed for 2 years', 'ren2', '', 'sub'), row('Renewed for 3 years', 'ren3', '', 'sub'), row('Not renewed', 'churn'), { v: [p && sg < 0 ? 'Blended renewal rate' : 'Renewal rate', ...cols.map(q => { const d = add(due, q.a, q.b); return d > .005 ? (add(kept, q.a, q.b) / d * 100).toFixed(1) + '%' : ''; })] }, ...(p === 2 ? [row('Ended with server', 'ended')] : []), row('Closing', 'live', 'end', 'sum'),
      row('Bookings', 'booking', '$'), ...(p === 2 ? [row('Cancelled with servers', 'cancelled', '$')] : []), row('Revenue', 'revenue', '$', 'sum'), row('From new business', 'revNew', '$', 'sub'), row('From renewals', 'revRen', '$', 'sub'), row('From existing contracts', 'revOld', '$', 'sub'), ...(p === 1 ? [row('From setup fees', 'setupRev', '$', 'sub')] : []), row('Closing deferred revenue', 'deferred', 'end$'), arr]);
  },
  actuals() {
    const A = r.A; $('a-title').textContent = A ? `Actuals loaded to ${nice(A - 1)}` : 'No actuals loaded yet';
    $('sim').disabled = A >= M; $('drop').disabled = !A; $('sim').textContent = A < M ? `Simulate ${nice(A)}` : 'All months loaded';
    if ($('a-text') !== document.activeElement) $('a-text').value = S.act || X.writeActuals([]);
    $('a-bud').textContent = S.bud ? 'The budget is the set of assumptions you locked in, before any actuals.' : 'The budget is the starting set of assumptions, before any actuals.';
    const old = $('a-per').value; $('a-per').innerHTML = A ? `<option value="ytd">All actual months</option>` + ALL.slice(0, A).map(m => `<option value="${m}">${nice(m)}</option>`).join('') : '<option>No actuals</option>'; if ([...$('a-per').options].some(o => o.value === old)) $('a-per').value = old;
    if (!A) { $('t-var').innerHTML = ''; return; }
    const q = $('a-per').value, by = $('a-by').value, other = by === 'line' ? 'name' : 'line', rows = X.variance(r, bud, q === 'ytd' ? 0 : +q, q === 'ytd' ? A - 1 : +q);
    const sum = l => ['actual', 'budget', 'volume', 'price'].reduce((o, k) => ({ ...o, [k]: l.reduce((t, x) => t + x[k], 0) }), {}), diff = v => { const n = Math.round(v); return `<span class="${n < 0 ? 'neg' : n > 0 ? 'pos' : ''}">${n > 0 ? '+' : ''}${usd(v)}</span>`; };
    const out = (n, x, c) => ({ c, v: [n, usd(x.actual), usd(x.budget), diff(x.actual - x.budget), x.budget ? ((x.actual / x.budget - 1) * 100).toFixed(1) + '%' : '', diff(x.volume), diff(x.price)] });
    tableOf('t-var', ['Revenue', 'Actual', 'Budget', 'Difference', '%', 'Volume', 'Price'], [out('Total', sum(rows), 'sum'), ...[...new Set(rows.map(x => x[by]))].flatMap(n => { const l = rows.filter(x => x[by] === n); return [out(n, sum(l), 'sum'), ...l.map(x => out(x[other], x, 'sub'))]; })]);
  },
  checks() {
    $('checks').innerHTML = r.checks.map(c => `<li><b class="${c.ok ? 'pos' : 'neg'}">${c.ok ? '✓ Passes' : '✕ Fails'}</b> ${c.name}${c.ok ? '' : `, off by ${c.diff.toFixed(2)}`}</li>`).join('');
  }
};
// R was run once on the starting files; its results ship with the page and are compared here.
function compareR() {
  const parse = t => { const l = t.trim().split('\n').map(x => x.replace(/["\r]/g, '').split(',')); return l.slice(1).map(x => Object.fromEntries(x.map((v, i) => [l[0][i], v]))); }, id = x => x.month + x.geography + x.product + x.segment;
  const mine = X.run(X.readAssumptions(start.asm).a, { base: X.readBase(start.base).rows, actuals: X.readActuals(start.act, X.readBase(start.base).rows).rows }), R = parse(start.rOut), by = new Map(R.map(x => [id(x), x]));
  let n = 0, worst = 0; for (const x of parse(X.results(mine))) { const o = by.get(id(x)); for (const k in x) if (k in o && !['month', 'geography', 'product', 'segment'].includes(k)) { n++; worst = Math.max(worst, Math.abs(x[k] - o[k])); } }
  $('r-text').textContent = `The model was also written separately in R and run on the starting assumptions, customer list and actuals. ${worst < .01 ? `All ${int(n)} monthly figures match to within one cent.` : `The largest difference across ${int(n)} monthly figures is ${worst.toFixed(2)}.`} The comparison uses the starting data, not your edits.`;
  const ry = (k, y, end) => R.filter(x => end ? x.month === `${START + y}-12` : x.month.startsWith(START + y)).reduce((t, x) => t + +x[k], 0);
  tableOf('t-r', ['', ...YEARS], [['Revenue, R', y => ry('revenue', y)], ['Revenue, this page', y => yr(mine.t.revenue, y)], ['Closing ARR, R', y => ry('arr', y, 1)], ['Closing ARR, this page', y => mine.t.arr[y * 12 + 11]]].map(([name, f]) => ({ v: [name, ...YEARS.map((_, y) => usd(f(y)))] })));
}

// ---- Assumption fields
const pct = v => +(v * 100).toFixed(2);
function buildFields() {
  const inp = (k, g, y, p, what) => `<td><input type="number" inputmode="decimal" min="0" ${p ? 'max="100"' : ''} step="${k === 'ent_new' ? 1 : 'any'}" id="i-${k}-${g}-${y}" data-k="${k}" data-g="${g}" data-y="${y}" data-p="${p ? 1 : ''}" aria-label="${esc(what)}, ${G[g]}, ${YEARS[y]}"></td>`, head = `<thead><tr><th class="name"></th>${YEARS.map(y => `<th>${y}</th>`).join('')}</tr></thead>`;
  $('asm').innerHTML = FORM.map(([title, list]) => `<h2>${title}</h2>` + list.map(([k, what, kind], i) => `<details ${i < 4 || kind === 2 && k.endsWith('ren') ? 'open' : ''}><summary>${what}</summary><div class="scroll"><table class="edit">${head}<tbody>${G.map((n, g) => kind === 2 ? [1, 2].map(t => `<tr class="${t > 1 ? 'sub' : ''}"><th class="name">${t === 1 ? n + ', ' : ''}${t} yr</th>${YEARS.map((_, y) => inp(k + t, g, y, 1, `${what} ${t} year`)).join('')}</tr>`).join('') + `<tr class="sub"><th class="name">3 yr (the rest)</th>${YEARS.map((_, y) => `<td id="o-${k}-${g}-${y}"></td>`).join('')}</tr>` : `<tr><th class="name">${n}</th>${YEARS.map((_, y) => inp(k, g, y, kind, what)).join('')}</tr>`).join('')}</tbody></table></div></details>`).join('')).join('') +
    `<h2>Scenarios</h2><p class="soft">Changes applied on top of the assumptions above, in every forecast month. The retention change also applies to server and account renewals.</p><div class="scroll"><table class="edit"><thead><tr><th class="name"></th><th>New users, %</th><th>Retention, points</th><th>ANSP, %</th><th>New servers, %</th></tr></thead><tbody>${['Upside', 'Downside'].map(s => `<tr><th class="name">${s}</th>${['newUsers', 'retention', 'ansp', 'newServers'].map(k => `<td><input type="number" step="any" min="-100" max="100" id="s-${s}-${k}" data-s="${s}" data-k="${k}" aria-label="${s} ${k}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function fields() {
  const d = X.defaults(), ds = X.scenarioDefaults(), live = document.activeElement;
  for (const e of $('asm').querySelectorAll('input')) {
    const { k, g, y, p, s } = e.dataset, v = s ? S.sc[s][k] : S.a[k][g][y], was = s ? ds[s][k] : d[k][g][y];
    if (e !== live) e.value = s || p ? pct(v) : v; e.classList.toggle('edited', Math.abs(v - was) > 1e-9);
  }
  for (const [, list] of FORM) for (const [k, , kind] of list) if (kind === 2) G.forEach((_, g) => YEARS.forEach((_, y) => { const one = S.a[k + 1][g][y], two = S.a[k + 2][g][y]; $(`o-${k}-${g}-${y}`).innerHTML = one + two > 1 + 1e-9 ? '<span class="neg">over 100%</span>' : pct(X.split(S.a, k, g, y)[2]) + '%'; }));
}
let burst = null;
$('asm').addEventListener('input', e => {
  const { k, g, y, p, s } = e.target.dataset, v = e.target.value === '' ? NaN : +e.target.value; if (!k || !Number.isFinite(v) || !e.target.checkValidity()) return;
  if (burst !== e.target) { undo.push(JSON.stringify(S)); if (undo.length > 50) undo.shift(); burst = e.target; } // one undo step per field visit
  if (s) S.sc[s][k] = v / 100; else S.a[k][g][y] = p ? v / 100 : v; save(); clearTimeout(chartNo); chartNo = setTimeout(calc, 120);
});
// New servers are whole numbers: round a typed decimal, then apply it.
$('asm').addEventListener('change', e => { const t = e.target; if (t.dataset.k !== 'ent_new' || t.value === '' || t.checkValidity()) return; t.value = Math.max(0, Math.round(+t.value)); t.dispatchEvent(new Event('input', { bubbles: true })); });
$('asm').addEventListener('focusout', () => { burst = null; setTimeout(() => S && view.name === 'assumptions' && fields()); });

// ---- Page frame
function paint() {
  $('live').innerHTML = `<span>${YEARS[4]} revenue <b>${big(yr(r.t.revenue, 4))}</b></span><span>Closing ARR <b>${big(r.t.arr[59])}</b></span><span>Actuals to <b>${r.A ? nice(r.A - 1) : 'none'}</b></span><span>Checks <b class="${r.checks.every(c => c.ok) ? 'pos' : 'neg'}">${r.checks.filter(c => c.ok).length} of ${r.checks.length} pass</b></span>`;
  $('scen').innerHTML = Object.keys(S.sc).map(n => `<button aria-pressed="${n === S.on}" data-n="${n}">${n}</button>`).join(''); $('undo').disabled = !undo.length;
  draw[view.name]();
}
function route() {
  const h = location.hash.slice(1), v = VIEWS.some(x => x[0] === h) ? h : 'summary', moved = v !== view.name; view.name = v;
  for (const [n] of VIEWS) $('v-' + n).hidden = n !== v;
  $('nav').innerHTML = VIEWS.map(([n, t]) => `<a href="#${n}" ${n === v ? 'aria-current="page"' : ''}>${t}</a>`).join(''); if (moved) scrollTo(0, 0); if (r) paint();
}
addEventListener('hashchange', route);
$('scen').onclick = e => { const n = e.target.dataset.n; if (n && n !== S.on) { change(() => S.on = n); $('scen').querySelector(`[data-n=${n}]`).focus(); } };
for (const [id, k] of [['g-basis', 'basis'], ['g-top', 'top'], ['g-by', 'by']]) $(id).onclick = e => { const v = e.target.dataset.v; if (v && v !== view[k]) { view[k] = v; paint(); $(id).querySelector(`[data-v=${v}]`).focus(); } };
$('p-reports').oninput = e => { const t = e.target; if (t.value !== '' && t.checkValidity()) { view.reports = +t.value; paint(); } };
$('undo').onclick = () => { if (undo.length) { S = JSON.parse(undo.pop()); save(); note('Last change undone.'); calc(); } };
$('reset').onclick = () => change(() => S = fresh(), 'Back to the starting assumptions, customers and actuals. Undo brings your version back.');
for (const id of ['b-prod', 'b-geo', 'b-server', 'd-prod', 'd-geo', 'd-seg', 'd-per', 'a-per', 'a-by']) $(id).onchange = () => paint();
$('sim').onclick = () => { const m = r.A; change(() => S.act = X.writeActuals(X.simulateMonth(S.a, base, actuals)), `Synthetic actuals added for ${nice(m)}.`); };
$('drop').onclick = () => { const m = r.A - 1; change(() => { const l = actuals.filter(x => x.m < m); S.act = l.length ? X.writeActuals(l) : ''; }, `Actuals removed for ${nice(m)}.`); };
$('lock').onclick = () => change(() => S.bud = structuredClone(S.a), 'The current assumptions are now the budget.');
const fail = (what, e) => note(`${what} not loaded. Nothing was changed.\n${e.slice(0, 6).join('\n')}${e.length > 6 ? `\nand ${e.length - 6} more` : ''}`, 1);
function loadActuals(t) { const o = X.readActuals(t, base); if (o.errors.length) return fail('Actuals', o.errors); change(() => S.act = X.writeActuals(o.rows), `Actuals loaded: ${o.rows.length} rows.`); }
$('a-apply').onclick = () => { const t = $('a-text').value; if (t.trim() === X.writeActuals([]).trim() || !t.trim()) change(() => S.act = '', 'All actuals removed.'); else loadActuals(t); };
const onFile = (id, f) => $(id).onchange = async e => { const x = e.target.files[0]; e.target.value = ''; if (x) try { f(await x.text()); } catch { note('That file could not be read.', 1); } };
onFile('f-act', loadActuals);
onFile('f-asm', t => { const o = X.readAssumptions(t); if (o.errors.length) return fail('Assumptions', o.errors); change(() => S.a = o.a, 'Assumptions loaded.'); });
onFile('f-base', t => { const o = X.readBase(t); if (o.errors.length) return fail('Customer list', o.errors); const bad = S.act && X.readActuals(S.act, o.rows).errors.length; change(() => { S.base = X.writeBase(o.rows); if (bad) S.act = ''; }, `Customer list loaded: ${o.rows.length} rows.${bad ? ' The actuals referred to customers that are not in this list, so they were removed. Undo brings them back.' : ''}`); });
// The page may only save certain file types, and .R is not one of them, so the script goes in a zip with its data.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = d => { let c = ~0; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) { // [[name, text]], stored without compression
  const enc = new TextEncoder(), parts = [], dir = [], now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate(); let at = 0;
  const bytes = (...f) => { const v = new DataView(new ArrayBuffer(f.reduce((t, [n]) => t + n, 0))); let p = 0; for (const [n, x] of f) { n === 4 ? v.setUint32(p, x, true) : v.setUint16(p, x, true); p += n; } return new Uint8Array(v.buffer); };
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text), meta = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    parts.push(bytes([4, 0x04034b50], ...meta), n, d); dir.push(bytes([4, 0x02014b50], [2, 20], ...meta, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), n); at += 30 + n.length + d.length;
  }
  const size = dir.reduce((t, x) => t + x.length, 0);
  return new Blob([...parts, ...dir, bytes([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0])]);
}
const CSVS = { assumptions: ['assumptions.csv', () => X.writeAssumptions(S.a)], base: ['opening_base.csv', () => X.writeBase(base)], actuals: ['actuals.csv', () => X.writeActuals(actuals)] };
const FILES = { ...CSVS, results: ['monthly_results.csv', () => X.results(r)], r: ['saas-model-r.zip', () => zip([['model.R', start.code], ...Object.values(CSVS).map(([n, f]) => [n, f()])].map(([n, t]) => ['saas-model-r/' + n, t]))] };
const WHY = { declined: 'was not saved, because the download was not accepted.', rate_limited: 'was not saved. Another download is still waiting, so try again in a moment.', host_unavailable: 'cannot be saved in this app. Open the page in a browser and try again.' };
for (const b of document.querySelectorAll('[data-save]')) b.onclick = async () => {
  const [name, f] = FILES[b.dataset.save]; let out = b.parentElement.querySelector('.saved'); // the result shows beside the button
  if (!out) { out = document.createElement('span'); out.className = 'saved soft'; out.setAttribute('role', 'status'); b.parentElement.append(out); }
  try {
    if (saver) { await saver.save({ filename: name, data: f() }); out.textContent = `${name} saved.`; }
    else if (!globalThis.claude) { // outside Claude, an ordinary browser download works
      const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([f()])); l.download = name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1000); out.textContent = `${name} downloaded.`;
    }
    else if (name.endsWith('.zip')) out.textContent = 'Downloads are not available here. The script is shown below, and you can copy it from there.';
    else { await navigator.clipboard.writeText(f()); out.textContent = `Downloads are not available here, so ${name} was copied. Paste it into a text file.`; }
  } catch (e) { out.textContent = `${name} ${WHY[e?.code] ?? `was not saved${e?.code ? ` (${e.code})` : ''}.`}`; }
};
globalThis.claude?.use?.('downloads').then(d => saver = d, () => {});

const opts = (id, list) => $(id).innerHTML = list.map(([v, t]) => `<option value="${v}">${t}</option>`).join(''), geos = [[-1, 'All geographies'], ...G.map((g, i) => [i, g])];
opts('b-prod', P.map((p, i) => [i, p])); opts('d-prod', P.map((p, i) => [i, p])); opts('b-geo', geos); opts('d-geo', geos); opts('d-seg', [[-1, 'All customer types'], [0, SEG[0]], [1, SEG[1]]]); opts('d-per', [['years', 'By year'], ...YEARS.map((y, i) => [i, `${y} by month`])]);
buildFields(); route();
const get = async f => { const x = await fetch(f); if (!x.ok) throw Error(f); return x.text(); };
Promise.all(['opening_base.csv', 'actuals.csv', 'assumptions.csv', 'r_monthly.csv', 'model.R'].map(get)).then(([b, a, s, o, c]) => {
  Object.assign(start, { base: b, act: a, asm: s, rOut: o, code: c }); $('r-code').textContent = c;
  const boot = d => { let saved = d?.S; if (!saved) try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {} if (saved?.v !== 5) saved = null; S = adopt(saved); S.v = 5; undo = saved && Array.isArray(d?.undo) ? d.undo : []; note(''); calc(); compareR(); };
  const hot = globalThis.claude?.hot; hot?.snapshot?.(() => ({ S, undo: undo.slice(-10) })); if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}).catch(e => note(`The model could not load its data (${e.message}). Reload the page to try again.`, 1));
}
