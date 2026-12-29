# SaaS financial model: design spec

## Purpose and scope

The model forecasts five years of monthly customers, bookings, revenue, deferred revenue and ARR for a SaaS business. It is a showcase built on synthetic data, in USD.

- **Single-user subscriptions** and **enterprise servers** are both sold for 1, 2 or 3 years, in four geographies.
- **Enterprise customers** are academic or commercial, with separate fees and renewal rates.
- **The existing base** is a customer list in which every contract has its own renewal month.

There are two versions: an interactive web page, and an R script that does the same calculation from the same files. Costs and cash flow are out of scope.

## Rules

- Contract value is booked upfront and recognized monthly.
- The setup fee pays for a distinct service, so it is recognized in month 1.
- A server’s monthly base fee includes 10 users. Each further user account has its own fee.
- User accounts can renew on different dates from their server. If the server is not renewed, its accounts end with it.
- Academic retention is 90% and commercial retention is 70%.
- Of the enterprise customers who renew, 10% choose 1 year, 40% choose 2 years and 50% choose 3 years. For single users who renew, the split is 40%, 40% and 20%.
- Calculations are monthly, with assumptions set by year.
- Retention rates apply each time a contract comes up for renewal, not every year.
- Single-user subscriptions also have 1, 2 or 3-year terms, with no monthly plan.
- Academic customers pay half the commercial base fee, and 60% less for each further account. Discounts like this are common in the market.
- Revenue is split between new business and renewals.

## Other assumptions

- Accounts on a server that continues have their own renewal rate: 97% for academic, and 78% to 91% for commercial.
- The 10/40/50 split applies to both enterprise servers and their user accounts.
- Contracts are invoiced in full at signing. When accounts end early with their server, the unserved value is cancelled and is not counted as revenue.
- Prices are fixed for the term, and renewals move to that year’s price.
- “Commercial” is a working name for enterprise customers who are not academic. ANSP means average net selling price.

## Starting values

These numbers are invented unless they appear in the rules above. All of them can be edited on the page, by geography and year. The tables show 2027 → 2031.

| Assumption | North America | EMEA | APAC | Latin America |
| --- | --- | --- | --- | --- |
| Existing single users | 222 | 148 | 93 | 37 |
| New single users per month | 11 → 17 | 7.5 → 12 | 6.5 → 14 | 3 → 5.5 |
| Single-user renewal rate | 65% → 71% | 65% → 71% | 65% → 71% | 65% → 71% |
| ANSP per user per month | $120 → $135 | $120 → $135 | $120 → $135 | $120 → $135 |
| Existing servers | 12 | 7 | 4 | 2 |
| New servers per year | 4 → 7 | 2 → 5 | 2 → 3 | 1 → 2 |
| Academic share of new servers | 50% → 30% | 50% → 30% | 50% → 30% | 50% → 30% |
| Users on a new server | 20 → 60 | 20 → 60 | 20 → 60 | 20 → 60 |
| Accounts added per server per year | 4 → 5 | 3.5 → 4.5 | 3 → 4 | 2 → 3 |

| Enterprise pricing, all geographies in 2027 | Academic | Commercial |
| --- | --- | --- |
| Monthly base fee, 10 users included | $500 | $1,000 |
| Monthly fee per further account | $100 | $250 |
| Setup fee | $5,000 | $5,000 |
| Server renewal rate | 90% | 70% |

Single-user and enterprise prices rise 3% a year. The setup fee stays at $5,000.

## How the calculation works

1. Each month, find the contracts whose term ends, starting with the existing base.
2. Apply the renewal rate to see who stays, then the term split to see for how long.
3. If a server ends, end its user accounts too. Accounts on the remaining servers renew on their own dates.
4. Add new customers and new accounts, and book their full contract value.
5. Recognize one month of every live contract. The rest is deferred revenue.

**Worked example:** a commercial customer signs a 2-year server with 20 users, and the 10 further accounts sign for 1 year. The booking is $5,000 + 24 × $1,000 + 12 × 10 × $250 = $59,000. Month 1 revenue is $5,000 + $1,000 + $2,500 = $8,500, then $3,500 a month until the accounts come up for renewal.

## Revenue from new business and renewals

Four parts add up to total revenue. The page stacks them in one bar per year:

- **New business** is a customer’s first term, and accounts added to a server until those accounts renew.
- **Renewals** are every term after the first.
- **Existing contracts** were already running when the model starts. They count as renewals once they renew, so this line falls to zero within three years.

**Setup fees** are the fourth part. They are revenue in month 1, but are not part of ARR because they are paid once. The page can switch the bars between revenue recognized per year, ARR at year end and bookings per year.

## Users × revenue per user

The page also shows an annual method from an earlier Excel model, separately for single users, academic and commercial. It multiplies average users in the year by revenue per user at that year’s prices, and compares the result with the contract calculation. Using average users is an assumption, and the 10 users included with each server are counted.

## Actuals and scenarios

- **Actuals** replace the forecast one month at a time, from a CSV file. The forecast continues from the last actual balance.
- **Budget** is a fixed set of assumptions. Differences are split into volume and price.
- **Scenarios** are base, upside and downside. They change new users, retention, ANSP and new servers.
- **Pricing tiers** compares today’s prices with placeholder usage-based tiers for the same customers. It does not change the forecast.
- **Demo data** covers January to March 2027. The page can also simulate the next month.
