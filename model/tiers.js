// Placeholder usage-based tiers, compared with today's prices for the same customers.
// The prices match the pricing page. This file is not used by the forecast itself.
(function (root) {
  const TIERS = {
    reports: 1500, growth: .03,                                  // approved reports per user per year; yearly price rise
    one: { free: 250, report: 1.2, cluster: .2, reduce: .1, share: .25 }, // shared server; share = reports using each add-on
    two: { server: 12000, minimum: 10000, bands: [[25000, 1], [100000, .9], [Infinity, .8]] }, // add-ons included up to 25% of reports
    three: { server: 24000, report: .7 },                        // add-ons included
    academic: .5                                                 // discount in tiers 2 and 3
  };
  const banded = (q, bands) => { let low = 0, t = 0; for (const [to, price] of bands) { t += Math.max(0, Math.min(q, to) - low) * price; low = to; } return t; };
  // Yearly invoice for one customer with n reports, at first-year prices.
  const shared = n => Math.max(0, n - TIERS.one.free) * TIERS.one.report + n * TIERS.one.share * (TIERS.one.cluster + TIERS.one.reduce);
  const flexible = n => TIERS.two.server + banded(Math.max(n, TIERS.two.minimum), TIERS.two.bands);
  const dedicated = n => TIERS.three.server + n * TIERS.three.report;
  // Yearly revenue by customer type if every customer were on the tiers. Single users take tier 1. Enterprise
  // customers keep their own server and take the cheaper of tiers 2 and 3, using the average size per geography.
  function onTiers(r, reports = TIERS.reports) {
    const mean = (x, y) => x.slice(y * 12, y * 12 + 12).reduce((t, v) => t + v, 0) / 12;
    return [0, 1, 2].map(k => [0, 1, 2, 3, 4].map(y => r.geo.reduce((t, q) => {
      if (!k) return t + mean(q.lines[0].live, y) * shared(reports);
      const [S, U] = q.seg[k - 1], servers = mean(S.live, y); if (servers < 1e-9) return t;
      const n = (10 + mean(U.live, y) / servers) * reports;
      return t + servers * Math.min(flexible(n), dedicated(n)) * (k === 1 ? 1 - TIERS.academic : 1);
    }, 0) * (1 + TIERS.growth) ** y));
  }
  root.Tiers = { TIERS, shared, flexible, dedicated, onTiers };
})(globalThis);
