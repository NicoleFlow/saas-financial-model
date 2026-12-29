// SaaS model engine. Pure functions, no page code.
// Months run 0..59 from January of Year 1. Customers sign for 1, 2 or 3 years and can only leave
// when that term ends. Enterprise user accounts have their own terms, but end if their server ends.
(function (root) {
  const G = ['North America', 'EMEA', 'APAC', 'Latin America'], P = ['Subscriptions', 'Enterprise servers', 'Enterprise user accounts'], SEG = ['Academic', 'Commercial'];
  const T = [1, 2, 3], M = 60, START = 2027, EPS = 1e-9;
  const total = x => x.reduce((p, c) => p + c, 0);
  const label = m => `${START + Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}`;
  const index = s => { const k = /^(\d{4})-(\d{1,2})$/.exec(String(s).trim()); return k && +k[2] >= 1 && +k[2] <= 12 ? (+k[1] - START) * 12 + +k[2] - 1 : NaN; };
  const ramp = (a, b, d = 0) => [0, 1, 2, 3, 4].map(i => +(a + (b - a) * i / 4).toFixed(d));
  const grow = (a, r) => [0, 1, 2, 3, 4].map(i => +(a * (1 + r) ** i).toFixed(2));
  const rows = (...pairs) => pairs.map(([a, b, d]) => ramp(a, b, d));

  // Every assumption is [geography][year]. The 3-year share is whatever 1 and 2 years leave over.
  const defaults = () => ({
    sub_new: rows([11, 17, 1], [7.5, 12, 1], [6.5, 14, 1], [3, 5.5, 1]),
    sub_renew: G.map(() => ramp(.65, .71, 4)),
    sub_price: G.map(() => grow(120, .03)),
    sub_new1: rows([.70, .62, 4], [.72, .64, 4], [.80, .72, 4], [.85, .77, 4]),
    sub_new2: rows([.20, .24, 4], [.18, .22, 4], [.14, .18, 4], [.10, .15, 4]),
    sub_ren1: G.map(() => ramp(.40, .40, 4)),
    sub_ren2: G.map(() => ramp(.40, .40, 4)),
    ent_new: [[4, 5, 6, 6, 7], [2, 3, 3, 4, 5], [2, 2, 3, 3, 3], [1, 1, 1, 2, 2]],
    ent_academic: G.map(() => ramp(.50, .30, 4)),
    aca_renew: G.map(() => ramp(.90, .90, 4)),
    com_renew: G.map(() => ramp(.70, .70, 4)),
    ent_seats: G.map(() => ramp(20, 60)),
    aca_base: G.map(() => grow(500, .03)),
    com_base: G.map(() => grow(1000, .03)),
    aca_seat_fee: G.map(() => grow(100, .03)),
    com_seat_fee: G.map(() => grow(250, .03)),
    ent_setup: G.map(() => ramp(5000, 5000)),
    ent_new1: rows([.50, .50, 4], [.50, .50, 4], [.50, .50, 4], [.50, .50, 4]),
    ent_new2: rows([.30, .30, 4], [.30, .30, 4], [.30, .30, 4], [.30, .30, 4]),
    ent_ren1: G.map(() => ramp(.10, .10, 4)),
    ent_ren2: G.map(() => ramp(.40, .40, 4)),
    seat_add: rows([4, 5, 2], [3.5, 4.5, 2], [3, 4, 2], [2, 3, 2]),
    aca_seat_renew: rows([.97, .97, 4], [.97, .97, 4], [.97, .97, 4], [.97, .97, 4]),
    com_seat_renew: rows([.88, .91, 4], [.86, .89, 4], [.82, .86, 4], [.78, .83, 4]),
    seat_new1: rows([.60, .55, 4], [.60, .55, 4], [.65, .60, 4], [.70, .65, 4]),
    seat_new2: rows([.25, .27, 4], [.25, .27, 4], [.22, .25, 4], [.20, .22, 4]),
    seat_ren1: G.map(() => ramp(.10, .10, 4)),
    seat_ren2: G.map(() => ramp(.40, .40, 4))
  });
  const scenarioDefaults = () => ({
    Base: { newUsers: 0, retention: 0, ansp: 0, newServers: 0 },
    Upside: { newUsers: .15, retention: .02, ansp: .03, newServers: .15 },
    Downside: { newUsers: -.20, retention: -.04, ansp: -.05, newServers: -.25 }
  });
  const clamp = v => Math.max(0, Math.min(1, v));
  const map = (t, f) => t.map(r => r.map(f));
  const applyScenario = (a, s) => ({
    ...a, sub_new: map(a.sub_new, v => v * (1 + s.newUsers)), sub_price: map(a.sub_price, v => v * (1 + s.ansp)),
    sub_renew: map(a.sub_renew, v => clamp(v + s.retention)), aca_renew: map(a.aca_renew, v => clamp(v + s.retention)), com_renew: map(a.com_renew, v => clamp(v + s.retention)),
    aca_seat_renew: map(a.aca_seat_renew, v => clamp(v + s.retention)), com_seat_renew: map(a.com_seat_renew, v => clamp(v + s.retention)), ent_new: map(a.ent_new, v => v * (1 + s.newServers))
  });
  const split = (a, k, g, y) => { const x = clamp(a[k + 1][g][y]), z = Math.min(clamp(a[k + 2][g][y]), 1 - x); return [x, z, Math.max(0, 1 - x - z)]; };

  // Months from month 0 that have a subscription row for every geography.
  function actualMonths(act) {
    const have = new Set(act.filter(r => r.p === 0).map(r => r.m + '|' + r.g));
    let m = 0; while (m < M && G.every((_, g) => have.has(m + '|' + g))) m++;
    return m;
  }

  // A "book" holds customers by the month their renewal falls due: n = how many, v = their monthly value,
  // s = that value by source: 0 contracts running at the start, 1 new business (first term), 2 renewals (later terms).
  const LAST = M + 37, book = () => ({ n: new Float64Array(LAST), v: new Float64Array(LAST), s: [0, 1, 2].map(() => new Float64Array(LAST)) });
  const put = (b, due, n, v, src) => { b.n[due] += n; b.v[due] += v; b.s[src][due] += v; }, source = type => type === 'new' ? 1 : 2;
  const FLOWS = ['open', 'new', 'expiring', 'renewed', 'ren1', 'ren2', 'ren3', 'churn', 'ended', 'live', 'booking', 'cancelled', 'feeRev', 'setupRev', 'revenue', 'deferred', 'remaining', 'mrr', 'revOld', 'revNew', 'revRen', 'bkNew', 'bkRen', 'bk1', 'bk2', 'bk3']; // bk: contract value signed, without setup fees
  const blank = () => { const o = { openDeferred: 0, gap: 0 }; for (const k of FLOWS) o[k] = new Array(M).fill(0); return o; };
  const signed = (o, m, type, N, n, v, setup = 0) => {
    if (type === 'new') o.new[m] += n; else { o.renewed[m] += n; o['ren' + N][m] += n; }
    const worth = v * N * 12; o[type === 'new' ? 'bkNew' : 'bkRen'][m] += worth; o['bk' + N][m] += worth;
    o.booking[m] += worth + setup; o.setupRev[m] += setup;
  };
  // Close the month: customers live now, revenue earned, and value still to be served.
  function close(o, m, books, prev) {
    for (const b of books) for (let d = m + 1; d < LAST; d++) if (b.n[d]) { o.live[m] += b.n[d]; o.mrr[m] += b.v[d]; o.revOld[m] += b.s[0][d]; o.revNew[m] += b.s[1][d]; o.revRen[m] += b.s[2][d]; o.remaining[m] += b.v[d] * (d - 1 - m); }
    o.open[m] = m ? o.live[m - 1] : prev.live;
    o.churn[m] = o.expiring[m] - o.renewed[m];
    o.feeRev[m] = o.mrr[m]; o.revenue[m] = o.feeRev[m] + o.setupRev[m];
    o.deferred[m] = (m ? o.deferred[m - 1] : o.openDeferred) + o.booking[m] - o.cancelled[m] - o.revenue[m];
    o.gap = Math.max(o.gap, Math.abs(o.open[m] + o.new[m] - o.churn[m] - o.ended[m] - o.live[m]));
  }

  function subscriptions(a, g, base, act, A) {
    const o = blank(), b = book(), prev = { live: 0 };
    for (const r of base) if (r.p === 0 && r.g === g) { put(b, r.end, r.n, r.v, 0); prev.live += r.n; o.openDeferred += r.v * r.end; }
    for (let m = 0; m < M; m++) {
      const y = Math.floor(m / 12); o.expiring[m] = b.n[m];
      const add = (type, N, n, v) => { put(b, m + N * 12, n, v, source(type)); signed(o, m, type, N, n, v); };
      if (m < A) { for (const r of act) if (r.p === 0 && r.g === g && r.m === m) add(r.type, r.N, r.n, r.v); }
      else {
        const nw = a.sub_new[g][y], rn = b.n[m] * a.sub_renew[g][y], price = a.sub_price[g][y];
        split(a, 'sub_new', g, y).forEach((w, k) => add('new', T[k], nw * w, nw * w * price));
        split(a, 'sub_ren', g, y).forEach((w, k) => add('renewal', T[k], rn * w, rn * w * price));
      }
      close(o, m, [b], prev);
    }
    return o;
  }

  // Servers and their user accounts. Each group is a set of servers renewing in the same month (one
  // server while actuals last), carrying its own book of accounts, which have their own renewal months.
  function enterprise(a, g, seg, baseAll, actAll, A) {
    const base = baseAll.filter(r => r.p && r.seg === seg), act = actAll.filter(r => r.p && r.seg === seg), pre = seg ? 'com' : 'aca';
    const S = blank(), U = blank(), ps = { live: 0 }, pu = { live: 0 };
    let groups = new Map();
    for (const r of base) if (r.p === 1 && r.g === g) { groups.set(r.id, { due: r.end, n: r.n, v: r.v, s: [r.v, 0, 0], acc: book() }); ps.live += r.n; S.openDeferred += r.v * r.end; }
    for (const r of base) if (r.p === 2 && r.g === g) { put(groups.get(r.id).acc, r.end, r.n, r.v, 0); pu.live += r.n; U.openDeferred += r.v * r.end; }
    const end = (q, m, share) => { // accounts whose server is not renewed end with it
      for (let d = m; d < LAST; d++) if (q.acc.n[d]) { U.ended[m] += q.acc.n[d] * share; U.cancelled[m] += q.acc.v[d] * share * (d - m); }
    };
    const merge = (due, n, v, s, acc, share) => {
      if (!groups.has(due)) groups.set(due, { due, n: 0, v: 0, s: [0, 0, 0], acc: book() });
      const q = groups.get(due); q.n += n; q.v += v; s.forEach((x, k) => q.s[k] += x);
      if (acc) for (let d = 0; d < LAST; d++) if (acc.n[d]) { q.acc.n[d] += acc.n[d] * share; q.acc.v[d] += acc.v[d] * share; acc.s.forEach((x, k) => q.acc.s[k][d] += x[d] * share); }
      return q;
    };
    for (let m = 0; m < M; m++) {
      const y = Math.floor(m / 12);
      if (m === A) { const old = [...groups.values()]; groups = new Map(); for (const q of old) merge(q.due, q.n, q.v, q.s, q.acc, 1); }
      if (m < A) {
        const now = act.filter(r => r.m === m && r.g === g), kept = new Map(now.filter(r => r.p === 1 && r.type === 'renewal').map(r => [r.id, r]));
        for (const [id, q] of [...groups]) if (q.due === m) {
          S.expiring[m] += q.n; const r = kept.get(id);
          if (r) { q.due = m + r.N * 12; q.v = r.v; q.s = [0, 0, r.v]; signed(S, m, 'renewal', r.N, r.n, r.v, r.setup); } else { end(q, m, 1); groups.delete(id); }
        }
        for (const q of groups.values()) U.expiring[m] += q.acc.n[m];
        for (const r of now) if (r.p === 1 && r.type === 'new') { groups.set(r.id, { due: m + r.N * 12, n: r.n, v: r.v, s: [0, r.v, 0], acc: book() }); signed(S, m, 'new', r.N, r.n, r.v, r.setup); }
        for (const r of now) if (r.p === 2) { put(groups.get(r.id).acc, m + r.N * 12, r.n, r.v, source(r.type)); signed(U, m, r.type, r.N, r.n, r.v); }
      } else {
        const fee = a[pre + '_seat_fee'][g][y], rent = a[pre + '_base'][g][y], wa = split(a, 'seat_new', g, y), wr = split(a, 'seat_ren', g, y);
        const due = groups.get(m), keep = a[pre + '_renew'][g][y];
        if (due) { // servers first
          groups.delete(m); S.expiring[m] = due.n; end(due, m, 1 - keep);
          split(a, 'ent_ren', g, y).forEach((w, k) => { const n = due.n * keep * w; if (!n) return; merge(m + T[k] * 12, n, n * rent, [0, 0, n * rent], due.acc, keep * w); signed(S, m, 'renewal', T[k], n, n * rent); });
        }
        for (const q of groups.values()) { // then accounts on the servers that remain, plus accounts added to them
          const x = q.acc.n[m], rn = x * a[pre + '_seat_renew'][g][y], more = q.n * a.seat_add[g][y] / 12; U.expiring[m] += x;
          T.forEach((N, k) => { for (const [type, n] of [['new', more * wa[k]], ['renewal', rn * wr[k]]]) if (n) { put(q.acc, m + N * 12, n, n * fee, source(type)); signed(U, m, type, N, n, n * fee); } });
        }
        const share = clamp(a.ent_academic[g][y]), nw = a.ent_new[g][y] / 12 * (seg ? 1 - share : share), extra = Math.max(0, a.ent_seats[g][y] - 10);
        split(a, 'ent_new', g, y).forEach((w, k) => {
          const n = nw * w; if (!n) return;
          const q = merge(m + T[k] * 12, n, n * rent, [0, n * rent, 0]); signed(S, m, 'new', T[k], n, n * rent, n * a.ent_setup[g][y]);
          T.forEach((N, j) => { const u = n * extra * wa[j]; if (u) { put(q.acc, m + N * 12, u, u * fee, 1); signed(U, m, 'new', N, u, u * fee); } });
        });
      }
      close(S, m, [...groups.values()].map(q => { const b = book(); b.n[q.due] = q.n; b.v[q.due] = q.v; q.s.forEach((x, k) => b.s[k][q.due] = x); return b; }), ps);
      close(U, m, [...groups.values()].map(q => q.acc), pu);
    }
    return [S, U];
  }

  const both = (x, y) => { const o = {}; for (const k in x) o[k] = Array.isArray(x[k]) ? x[k].map((v, m) => v + y[k][m]) : k === 'gap' ? Math.max(x.gap, y.gap) : x[k] + y[k]; return o; };

  // geo[g].lines = subscriptions, servers, accounts; geo[g].seg = the last two for each customer type.
  function run(a, { base, actuals = [] }) {
    const A = actualMonths(actuals);
    const geo = G.map((name, g) => { const seg = [0, 1].map(k => enterprise(a, g, k, base, actuals, A)); return { name, seg, lines: [subscriptions(a, g, base, actuals, A), both(seg[0][0], seg[1][0]), both(seg[0][1], seg[1][1])] }; });
    const all = geo.flatMap(q => q.lines);
    const sum = (k, ps = [0, 1, 2]) => Array.from({ length: M }, (_, m) => geo.reduce((t, q) => t + ps.reduce((s, p) => s + q.lines[p][k][m], 0), 0));
    const t = {
      subRev: sum('revenue', [0]), entRev: sum('revenue', [1, 2]), revenue: sum('revenue'), revOld: sum('revOld'), revNew: sum('revNew'), revRen: sum('revRen'), setupRev: sum('setupRev'), booking: sum('booking'), cancelled: sum('cancelled'), deferred: sum('deferred'),
      arr: sum('mrr').map(v => v * 12), users: sum('live', [0]), servers: sum('live', [1]), accounts: sum('live', [2])
    };
    const over = f => Math.max(...all.map(o => Math.max(...o.open.map((_, m) => f(o, m)))));
    const checks = [
      ['Opening customers + new − lost = live customers', Math.max(...all.map(o => o.gap)), .01],
      ['Renewals never exceed the contracts that expired', over((o, m) => -o.churn[m]), .01],
      ['1, 2 and 3-year renewals add up to all renewals', over((o, m) => Math.abs(o.renewed[m] - o.ren1[m] - o.ren2[m] - o.ren3[m])), .01],
      ['Deferred revenue = value of the months still to be served', over((o, m) => Math.abs(o.deferred[m] - o.remaining[m])), 1],
      ['Opening deferred + bookings − cancelled = revenue + closing deferred', Math.abs(total(all.map(o => o.openDeferred)) + total(t.booking) - total(t.cancelled) - total(t.revenue) - t.deferred[M - 1]), 1],
      ['Existing + new business + renewals + setup fees = revenue', over((o, m) => Math.abs(o.revenue[m] - o.setupRev[m] - o.revOld[m] - o.revNew[m] - o.revRen[m])), 1],
      ['Product lines add up to total revenue', Math.abs(total(t.subRev) + total(t.entRev) - total(t.revenue)), 1]
    ].map(([name, diff, tol]) => ({ name, diff: Math.max(0, diff), ok: diff <= tol }));
    return { A, geo, t, checks };
  }

  const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const CODE = ['NA', 'EM', 'AP', 'LA'];

  // Every server and account group as they stand at the start of month m, one server at a time.
  function standing(base, act, upTo) {
    const servers = new Map(), errors = [];
    for (const r of base) if (r.p === 1) servers.set(r.id, { g: r.g, seg: r.seg, due: r.end, acc: [] });
    for (const r of base) if (r.p === 2) servers.get(r.id).acc.push({ due: r.end, n: r.n });
    for (let m = 0; m < upTo; m++) {
      const now = act.filter(r => r.m === m && r.p), at = r => `${label(m)}, server ${r.id}: `;
      for (const r of now) if (r.p === 1 && r.type === 'renewal') { const s = servers.get(r.id); if (!s || s.due !== m || s.g !== r.g || s.seg !== r.seg) errors.push(at(r) + 'no renewal is due this month'); else s.due = m + r.N * 12; }
      for (const [id, s] of [...servers]) if (s.due === m) servers.delete(id);
      for (const r of now) if (r.p === 1 && r.type === 'new') { if (servers.has(r.id)) errors.push(at(r) + 'this server already exists'); servers.set(r.id, { g: r.g, seg: r.seg, due: m + r.N * 12, acc: [] }); }
      const left = new Map([...servers].map(([id, s]) => [id, s.acc.filter(c => c.due === m).reduce((t, c) => t + c.n, 0)]));
      for (const r of now) if (r.p === 2) {
        const s = servers.get(r.id); if (!s || s.g !== r.g || s.seg !== r.seg) { errors.push(at(r) + 'user accounts need a live server in the same geography and segment'); continue; }
        if (r.type === 'renewal') { left.set(r.id, left.get(r.id) - r.n); if (left.get(r.id) < 0) errors.push(at(r) + 'more accounts renewed than were due'); }
        s.acc.push({ due: m + r.N * 12, n: r.n });
      }
      for (const s of servers.values()) s.acc = s.acc.filter(c => c.due > m);
    }
    return { servers, errors };
  }

  // Synthetic actuals for the next month: the forecast plus repeatable random differences.
  function simulateMonth(a, base, actuals) {
    const m = actualMonths(actuals); if (m >= M) return actuals;
    const rnd = random(7919 * (m + 3)), near = w => 1 + (rnd() - .5) * 2 * w, y = Math.floor(m / 12), whole = v => Math.floor(v + rnd());
    const out = actuals.filter(r => r.m < m), skew = [[1.08, 1, 1], [1, .99, .99], [.94, .93, .98], [1, 1, 1]], { servers } = standing(base, out, m);
    const term = (k, g) => { const w = split(a, k, g, y), x = rnd(); return x < w[0] ? 1 : x < w[0] + w[1] ? 2 : 3; };
    G.forEach((_, g) => {
      const push = (type, k, count, price) => T.forEach((N, i) => {
        const w = split(a, k, g, y), n = i < 2 ? Math.round(count * w[i]) : count - Math.round(count * w[0]) - Math.round(count * w[1]);
        if (n > 0) out.push({ m, p: 0, id: '', seg: -1, g, type, N, n, v: +(n * price).toFixed(2), setup: 0 });
      });
      const price = a.sub_price[g][y] * skew[g][2] * near(.01), due = [...base.filter(r => r.p === 0 && r.g === g && r.end === m), ...out.filter(r => r.p === 0 && r.g === g && r.m + r.N * 12 === m)].reduce((t, r) => t + r.n, 0);
      push('new', 'sub_new', Math.round(a.sub_new[g][y] * skew[g][0] * near(.05)), price);
      push('renewal', 'sub_ren', Math.min(due, Math.round(due * a.sub_renew[g][y] * skew[g][1] * near(.03))), price);
      const server = (id, seg, type, N) => out.push({ m, p: 1, id, seg, g, type, N, n: 1, v: Math.round(a[seg ? 'com_base' : 'aca_base'][g][y] * (1 - rnd() * .05)), setup: type === 'new' ? a.ent_setup[g][y] : 0 });
      const accounts = (id, seg, type, N, n) => { if (n > 0) out.push({ m, p: 2, id, seg, g, type, N, n, v: +(n * a[seg ? 'com_seat_fee' : 'aca_seat_fee'][g][y] * (1 - rnd() * .05)).toFixed(2), setup: 0 }); };
      const live = [];
      for (const [id, s] of servers) if (s.g === g) {
        if (s.due === m) { if (rnd() >= a[s.seg ? 'com_renew' : 'aca_renew'][g][y]) continue; server(id, s.seg, 'renewal', term('ent_ren', g)); }
        live.push([id, s.seg]); const x = s.acc.filter(c => c.due === m).reduce((t, c) => t + c.n, 0);
        if (x) accounts(id, s.seg, 'renewal', term('seat_ren', g), Math.min(x, whole(x * a[s.seg ? 'com_seat_renew' : 'aca_seat_renew'][g][y])));
      }
      for (let left = whole(live.length * a.seat_add[g][y] / 12); left > 0 && live.length;) { const n = Math.min(left, 1 + Math.floor(rnd() * 6)); accounts(...live.splice(Math.floor(rnd() * live.length), 1)[0], 'new', term('seat_new', g), n); left -= n; }
      for (let i = whole(a.ent_new[g][y] / 12); i > 0; i--) {
        const id = `${CODE[g]}-${label(m).slice(2).replace('-', '')}-${i}`, seg = rnd() < a.ent_academic[g][y] ? 0 : 1; server(id, seg, 'new', term('ent_new', g));
        accounts(id, seg, 'new', term('seat_new', g), Math.max(0, Math.round(a.ent_seats[g][y] * near(.4)) - 10));
      }
    });
    return out;
  }

  // Actual less budget over a range of months, split into volume (customers) and price.
  function variance(act, bud, from, to) {
    const out = [];
    G.forEach((name, g) => [['Subscriptions', 0, 'feeRev', 'live'], ['Server base fees', 1, 'feeRev', 'live'], ['User account fees', 2, 'feeRev', 'live'], ['Setup fees', 1, 'setupRev', 'new']].forEach(([what, p, r, v]) => {
      const x = act.geo[g].lines[p], b = bud.geo[g].lines[p], o = { line: what, name, actual: 0, budget: 0, volume: 0, price: 0 };
      for (let m = from; m <= to; m++) {
        const vol = b[v][m] ? (x[v][m] - b[v][m]) * b[r][m] / b[v][m] : 0;
        o.actual += x[r][m]; o.budget += b[r][m]; o.volume += vol; o.price += x[r][m] - b[r][m] - vol;
      }
      out.push(o);
    }));
    return out;
  }

  // Gain in final ARR when one driver improves by 10%. Months with actuals do not change.
  function sensitivity(a, o) {
    const at = x => run(x, o).t.arr[M - 1], now = at(a);
    const up = (...k) => Object.assign({ ...a }, ...k.map(j => ({ [j]: map(a[j], v => v * 1.1) }))), less = k => ({ ...a, [k]: map(a[k], v => 1 - (1 - v) * .9) });
    return [
      ['Subscription ANSP 10% higher', up('sub_price')], ['New users 10% higher', up('sub_new')], ['User non-renewals 10% lower', less('sub_renew')],
      ['New servers 10% higher', up('ent_new')], ['Enterprise fees 10% higher', { ...a, ...Object.fromEntries(['aca_base', 'com_base', 'aca_seat_fee', 'com_seat_fee'].map(k => [k, up(k)[k]])) }],
      ['Users per new server 10% higher', up('ent_seats')], ['Accounts added to servers 10% higher', up('seat_add')], ['Account non-renewals 10% lower', { ...less('aca_seat_renew'), com_seat_renew: less('com_seat_renew').com_seat_renew }], ['Commercial server non-renewals 10% lower', less('com_renew')], ['Academic share of new servers 10% higher', up('ent_academic')]
    ].map(([name, x]) => ({ name, gain: at(x) - now })).sort((p, q) => q.gain - p.gain);
  }

  // Annual estimate: average users in the year x revenue per user at that year's prices, against
  // the contract calculation without setup fees. Enterprise users include the 10 with each server.
  function perUser(a, r) {
    return ['Single user', 'Academic', 'Commercial'].map((name, k) => ({ name, years: [0, 1, 2, 3, 4].map(y => {
      const o = { users: 0, estimate: 0, contracts: 0 };
      r.geo.forEach((q, g) => {
        const mean = x => total(x.slice(y * 12, y * 12 + 12)) / 12, fees = x => total(x.feeRev.slice(y * 12, y * 12 + 12));
        if (!k) { const u = mean(q.lines[0].live); o.users += u; o.estimate += u * 12 * a.sub_price[g][y]; o.contracts += fees(q.lines[0]); return; }
        const [S, U] = q.seg[k - 1], pre = k === 1 ? 'aca' : 'com', s = mean(S.live), u = mean(U.live);
        o.users += 10 * s + u; o.estimate += 12 * (s * a[pre + '_base'][g][y] + u * a[pre + '_seat_fee'][g][y]); o.contracts += fees(S) + fees(U);
      });
      return { ...o, rate: o.users ? o.estimate / o.users : 0 };
    }) }));
  }

  // CSV in and out. Readers return {rows, errors}; nothing loads if there are errors.
  const BASE = ['product', 'segment', 'server_id', 'geography', 'term_years', 'renewal_month', 'quantity', 'monthly_value'];
  const ACT = ['month', 'product', 'segment', 'server_id', 'geography', 'type', 'term_years', 'quantity', 'monthly_value', 'setup_fee'];
  const ASM = ['assumption', 'geography', 'year', 'value'];
  function table(text, head) {
    const all = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.replace(/[,;\s]/g, '')), sep = (all[0] || '').includes(';') ? ';' : ',';
    const cut = l => { const o = []; let q = false, c = ''; for (const x of l) if (x === '"') q = !q; else if (x === sep && !q) { o.push(c.trim()); c = ''; } else c += x; return [...o, c.trim()]; };
    const h = cut(all[0] || '').map(x => x.toLowerCase()), miss = head.filter(x => !h.includes(x));
    if (miss.length) return { miss: 'Missing column: ' + miss.join(', '), list: [] };
    return { list: all.slice(1).map((l, i) => { const c = cut(l), r = { row: i + 2 }; head.forEach(k => r[k] = c[h.indexOf(k)] || ''); return r; }) };
  }
  const num = s => s === '' ? NaN : +String(s).replace(/[$,\s]/g, ''), find = (list, s) => list.findIndex(x => x.toLowerCase() === s.toLowerCase());
  function read(text, head, make) {
    const { list, miss } = table(text, head), errors = miss ? [miss] : [], out = [];
    for (const r of list) { const [v, bad] = make(r); if (bad) errors.push(`Row ${r.row}: ${bad}`); else out.push(v); }
    if (!miss && !out.length && !errors.length) errors.push('No rows found');
    return { rows: out, errors };
  }
  const common = r => {
    const v = { p: find(P, r.product), seg: find(SEG, r.segment), id: r.server_id.trim(), g: find(G, r.geography), N: num(r.term_years), n: num(r.quantity), v: num(r.monthly_value) };
    return [v, v.p < 0 ? 'product must be ' + P.join(', ') : v.g < 0 ? 'geography not recognized' : ![1, 2, 3].includes(v.N) ? 'term_years must be 1, 2 or 3' : !(v.n > 0) ? 'quantity must be above 0' : !(v.v >= 0) ? 'monthly_value must be a number' : v.p && v.seg < 0 ? 'segment must be Academic or Commercial' : v.p && !v.id ? 'enterprise rows need a server_id' : v.p === 1 && v.n !== 1 ? 'quantity must be 1 for a server' : ''];
  };
  function readBase(text) {
    const o = read(text, BASE, r => {
      const [v, bad] = common(r); v.end = index(r.renewal_month);
      return [v, bad || (!(v.end >= 0 && v.end < v.N * 12) ? `renewal_month must fall within ${v.N * 12} months of ${label(0)}` : '')];
    }), ids = new Map();
    for (const r of o.rows) if (r.p === 1) { if (ids.has(r.id)) o.errors.push(`Server ${r.id} appears twice`); ids.set(r.id, r.g + '|' + r.seg); }
    for (const r of o.rows) if (r.p === 2 && ids.get(r.id) !== r.g + '|' + r.seg) o.errors.push(`User accounts refer to server ${r.id}, which is not in the list for that geography and segment`);
    return o;
  }
  function readActuals(text, base) {
    const o = read(text, ACT, r => {
      const [v, bad] = common(r); v.m = index(r.month); v.type = r.type.toLowerCase(); v.setup = r.setup_fee === '' ? 0 : num(r.setup_fee);
      return [v, bad || (!(v.m >= 0 && v.m < M) ? `month must be ${label(0)} to ${label(M - 1)}` : !['new', 'renewal'].includes(v.type) ? 'type must be new or renewal' : !(v.setup >= 0) ? 'setup_fee must be a number' : v.setup && v.p !== 1 ? 'only servers carry a setup_fee' : '')];
    });
    if (!o.errors.length) {
      const A = actualMonths(o.rows);
      if (o.rows.some(r => r.m >= A)) o.errors.push(`${label(A)} is incomplete: every month needs a Subscriptions row for all four geographies, with no gaps`);
      else o.errors.push(...standing(base, o.rows, A).errors);
    }
    return o;
  }
  const csv = (head, list) => [head.join(','), ...list.map(r => r.join(','))].join('\n') + '\n';
  const writeBase = b => csv(BASE, b.map(r => [P[r.p], SEG[r.seg] || '', r.id, G[r.g], r.N, label(r.end), r.n, r.v]));
  const writeActuals = b => csv(ACT, b.map(r => [label(r.m), P[r.p], SEG[r.seg] || '', r.id, G[r.g], r.type, r.N, r.n, r.v, r.setup]));
  const writeAssumptions = a => csv(ASM, Object.keys(defaults()).flatMap(k => a[k].flatMap((r, g) => r.map((v, y) => [k, G[g], START + y, +v.toPrecision(12)]))));
  function readAssumptions(text) {
    const a = defaults(), o = read(text, ASM, r => {
      const g = find(G, r.geography), y = num(r.year) - START, v = num(r.value);
      if (!Object.hasOwn(a, r.assumption)) return [0, 'assumption not recognized'];
      if (g < 0 || !(y in [0, 1, 2, 3, 4]) || !(v >= 0)) return [0, 'geography, year or value not valid'];
      a[r.assumption][g][y] = v; return [1];
    });
    return { a, errors: o.errors };
  }
  function results(r) {
    const H = ['month', 'geography', 'product', 'segment', 'status', 'opening', 'new', 'expiring', 'renewed', 'renewed_1yr', 'renewed_2yr', 'renewed_3yr', 'lost', 'ended_with_server', 'live', 'bookings', 'cancelled', 'fee_revenue', 'setup_revenue', 'revenue', 'revenue_existing', 'revenue_new', 'revenue_renewals', 'deferred_revenue', 'arr'];
    const n = v => +v.toFixed(4);
    return csv(H, r.geo.flatMap((q, g) => [[q.lines[0], 0, ''], ...[0, 1].flatMap(k => q.seg[k].map((o, i) => [o, i + 1, SEG[k]]))].flatMap(([o, p, sg]) => o.open.map((_, m) => [label(m), G[g], P[p], sg, m < r.A ? 'actual' : 'forecast', ...['open', 'new', 'expiring', 'renewed', 'ren1', 'ren2', 'ren3', 'churn', 'ended', 'live', 'booking', 'cancelled', 'feeRev', 'setupRev', 'revenue', 'revOld', 'revNew', 'revRen', 'deferred'].map(k => n(o[k][m])), n(o.mrr[m] * 12)]))));
  }

  root.Model = { G, P, SEG, M, START, label, defaults, scenarioDefaults, applyScenario, split, run, actualMonths, CODE, random, simulateMonth, variance, sensitivity, perUser, readBase, readActuals, readAssumptions, writeBase, writeActuals, writeAssumptions, results };
})(globalThis);
