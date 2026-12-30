# SaaS financial model and pricing case study

In a previous role, I built a SaaS business case in Excel. It took over a week, most of it hardcoded. It got the job done, but it was hard to update, and scenario analysis wasn't practical.

I knew what the model had to do. The slow part had been writing and maintaining all the formulas by hand. This time I set the requirements and assumptions, AI wrote the calculations, and I had a working model in half a day, using synthetic data. It compares upside and downside cases, takes actuals as they come in, and is easy to extend. The calculation exists twice, in JavaScript and in R, and the two match.

**Try it:** [financial model](https://nicoleweit.com/saas-financial-model/) · [simple version](https://nicoleweit.com/saas-financial-model/simple/) · [pricing case study](https://nicoleweit.com/pricing-case-study/)

[![Summary page of the financial model](docs/model.png)](https://nicoleweit.com/saas-financial-model/)

**All data is synthetic.** The company, customers, prices and volumes are made up. The assumptions are educated guesses for comparable markets and products.

## What's here

| Part | What it is |
| --- | --- |
| [model](model) | The interactive model: a five-year monthly forecast by product, geography and customer type, with scenarios, actuals against budget, and every assumption editable |
| [model/simple](model/simple) | The same model on one page, with fewer controls |
| [model/model.R](model/model.R) | The same calculation in base R, with no packages |
| [pricing](pricing) | The pricing case study |
| [docs/r-tutorial.md](docs/r-tutorial.md) | A walkthrough of the R script for people who are new to R |
| [docs/design-spec.md](docs/design-spec.md) | The rules and starting assumptions |

## Open the pages

The pages are online at the links above. To run your own copy, you need a small local web server, because they load their data from files. Download the repository, open a terminal in its folder and run:

```sh
python3 -m http.server
```

Then open:

- Financial model: http://localhost:8000/model/
- Simple version: http://localhost:8000/model/simple/
- Pricing case study: http://localhost:8000/pricing/

## How the model works

Customers sign for one, two or three years. Every month, the model finds the contracts that run out, applies a renewal rate, and splits the customers who stay between the three terms. That gives bookings, recognized revenue, deferred revenue and ARR for each month.

It also handles the cases that make a spreadsheet hard to maintain:

- Enterprise user accounts can renew on different dates from their server, and they end if the server isn't renewed.
- Every existing contract has its own renewal month.
- Actuals replace the forecast month by month, and the forecast continues from there.

## Check that the two versions match

With R and Node.js installed:

```sh
cd model
Rscript model.R
node check.js
```

`check.js` compares every monthly figure from the two versions and runs the model's internal checks.

## The pricing case study

A price per user account gives teams a reason to share logins. That costs the business revenue and costs the users traceability. I split the market into three segments and bundled the features each one needs into its own tier.

The page goes through the design in five steps: customer segments, value, price structure, price points and presentation. AI built the page and ran the numbers. With placeholder prices, the tiers bring in less than the current model. The page says so, and lists what I would test before a launch.

[![Pricing case study](docs/pricing.png)](https://nicoleweit.com/pricing-case-study/)
