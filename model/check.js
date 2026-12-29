// Compares the JavaScript model with the R results. Run model.R first, then: node check.js
require('./engine.js');
const fs = require('fs'), X = globalThis.Model, read = f => fs.readFileSync(`${__dirname}/${f}`, 'utf8');
const base = X.readBase(read('opening_base.csv')), actuals = X.readActuals(read('actuals.csv'), base.rows), assume = X.readAssumptions(read('assumptions.csv'));
const errors = [...base.errors, ...actuals.errors, ...assume.errors]; if (errors.length) throw Error(errors.join('\n'));
const run = X.run(assume.a, { base: base.rows, actuals: actuals.rows });
const table = t => { const [h, ...l] = t.trim().split('\n').map(x => x.replace(/"/g, '').split(',')); return l.map(c => Object.fromEntries(c.map((v, i) => [h[i], v]))); };
const LABELS = ['month', 'geography', 'product', 'segment'], id = x => LABELS.map(k => x[k]).join('|');
const R = new Map(table(read('r_monthly.csv')).map(x => [id(x), x])); let n = 0, worst = 0;
for (const x of table(X.results(run))) for (const k in x) if (!LABELS.includes(k) && k in R.get(id(x)) && x[k] !== '' && !isNaN(x[k])) { n++; worst = Math.max(worst, Math.abs(x[k] - R.get(id(x))[k])); }
const failed = run.checks.filter(c => !c.ok), ok = n > 0 && worst < .01 && !failed.length;
console.log(`${n} monthly figures compared, largest difference ${worst.toFixed(5)}`); console.log(`${run.checks.length - failed.length} of ${run.checks.length} internal checks pass`);
process.exit(ok ? 0 : 1);
