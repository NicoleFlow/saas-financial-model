// Writes the synthetic starting data: opening_base.csv, assumptions.csv and actuals.csv.  Run: node make_data.js
require('./engine.js'); const fs = require('fs'), X = Model, rnd = X.random(2026), a = X.defaults(), base = [];
// More customers signed in some months than others, so renewals bunch up (index = calendar month).
const season = [1.25, .8, 1.15, .85, .8, 1.2, .7, .65, 1.1, .95, 1.0, 1.55];
const termMix = [[.55, .27, .18], [.40, .32, .28]], sizes = [[222, 148, 93, 37], [12, 7, 4, 2]]; // 500 single users and 25 enterprise customers
const academic = [5, 3, 1, 1]; // of the enterprise customers in each geography: 10 academic, so 15 commercial
const older = (N, end) => .97 ** (N - end / 12); // older contracts were signed at lower prices
X.G.forEach((_, g) => [0, 1].forEach(p => {
  const types = [...Array(sizes[1][g]).keys()].map(i => i < academic[g] ? 0 : 1).map(t => [rnd(), t]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const slots = []; let cum = 0, done = 0, id = 0;
  [1, 2, 3].forEach((N, k) => { for (let end = 0; end < N * 12; end++) slots.push({ N, end, w: termMix[p][k] / N * season[end % 12] * (.9 + rnd() * .2) }); });
  const all = slots.reduce((t, s) => t + s.w, 0);
  for (const s of slots) {
    cum += sizes[p][g] * s.w / all; const n = Math.round(cum) - done; done += n;
    if (p === 0) { if (n) base.push({ p, seg: -1, id: '', g, N: s.N, end: s.end, n, v: +(n * a.sub_price[g][0] * older(s.N, s.end)).toFixed(2) }); }
    else for (let i = 0; i < n; i++) {
      const name = `${X.CODE[g]}-${String(++id).padStart(3, '0')}`;
      const seg = types[id - 1];
      base.push({ p: 1, seg, id: name, g, N: s.N, end: s.end, n: 1, v: Math.round(a[seg ? 'com_base' : 'aca_base'][g][0] * older(s.N, s.end)) });
      // Accounts beyond the 10 included were bought in batches, each with its own term and renewal month.
      for (let left = Math.max(0, Math.round(a.ent_seats[g][0] * (.6 + rnd() * .8)) - 10); left > 0;) {
        const u = Math.min(left, 5 + Math.floor(rnd() * 25)), x = rnd(), N = x < .55 ? 1 : x < .82 ? 2 : 3, end = Math.floor(rnd() * N * 12); left -= u;
        base.push({ p: 2, seg, id: name, g, N, end, n: u, v: +(u * a[seg ? 'com_seat_fee' : 'aca_seat_fee'][g][0] * older(N, end)).toFixed(2) });
      }
    }
  }
}));
let act = []; for (let i = 0; i < 3; i++) act = X.simulateMonth(a, base, act);
fs.writeFileSync(__dirname + '/opening_base.csv', X.writeBase(base)); fs.writeFileSync(__dirname + '/assumptions.csv', X.writeAssumptions(a)); fs.writeFileSync(__dirname + '/actuals.csv', X.writeActuals(act));
