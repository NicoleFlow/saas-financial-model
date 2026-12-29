# How the R model works: a walkthrough

This tutorial takes you from installing R to changing the model yourself. It assumes you know the finance side and are new to R.

## Get it running

1. Check that you have **R 4.2 or later**, the oldest version Positron supports. If not, install it from the [R for macOS page](https://mac.r-project.org/bin/macosx/): the arm64 package for an Apple silicon Mac (M1 or later), or x86\_64 for an Intel Mac.
2. Download this repository. The [model](../model) folder holds the script and three data files.
3. In Positron or VS Code, choose File > Open Folder and pick the **model** folder. Open the folder, not just model.R, so that R can find the data files.
4. Start R:
   - **Positron:** R normally starts by itself in a folder with R files, in the Console. If it doesn’t, choose R in the interpreter picker.
   - **VS Code:** open the Command Palette (Cmd+Shift+P) and run “R: Create R terminal”. This needs the [R extension](https://code.visualstudio.com/docs/languages/r). Wherever this tutorial says Console, use that terminal.
5. Type this in the Console and press Return:

```r
source("model.R")
```

The script prints two tables. In the first one, 2031 revenue should be **9060844**, which is the $9.1M shown on the web page.

| File | What it holds |
| --- | --- |
| assumptions.csv | Every assumption, by geography and year |
| opening\_base.csv | Existing customers, each with a term and a renewal month |
| actuals.csv | Synthetic results for January to March 2027 |
| model.R | The calculation |

## The main idea

Picture one spreadsheet row with a column for every month from January 2027 to December 2034. That is 96 cells. Each cell holds one number: how many customers have a contract that runs out in that month. The script never follows single users one by one. It only updates the counts in these cells.

Each month, the script does four things:

1. Look at a given month’s cell. Those customers are up for renewal.
2. Apply the renewal rate, then split the customers who stay between 1, 2 and 3 years.
3. Add them to the cells 12, 24 and 36 months ahead, and add new customers in the same way.
4. Add up all the cells after the given month. That is the live base, and its monthly value is that month’s revenue.

In notation, number the months from 1 (January 2027) to 96 (December 2034). Then:

- cₘ is the number of customers in the cell for month m
- r is the renewal rate
- sₖ is the share of renewing customers who choose k years
- nₖ is the number of customers who renew for k years

Steps 1 to 3, for renewals:

```math
n_k = c_m \times r \times s_k \qquad k = 1, 2, 3
```

```math
c_{m+12k} \leftarrow c_{m+12k} + n_k
```

The arrow means “add this to what is already in the cell”. Step 4, the live customers in month m:

```math
L_m = \sum_{j=m+1}^{96} c_j
```

**Example:** single users in EMEA in April 2027, which is month 4. The cell holds 8 customers, the renewal rate is 65%, and the split is 40/40/20.

```math
\begin{aligned}
n_1 &= 8 \times 0.65 \times 0.40 = 2.08 & c_{16} &\leftarrow c_{16} + 2.08 \\
n_2 &= 8 \times 0.65 \times 0.40 = 2.08 & c_{28} &\leftarrow c_{28} + 2.08 \\
n_3 &= 8 \times 0.65 \times 0.20 = 1.04 & c_{40} &\leftarrow c_{40} + 1.04
\end{aligned}
```

Together, 5.2 customers renew and 2.8 leave. Cells 16, 28 and 40 are April 2028, April 2029 and April 2030. When the script gets to April 2028, it looks at cell 16 and does the same again.

This replaces the hard part of a spreadsheet version, where every group of customers needs its own row and its own renewal formulas. Here, one short loop handles them all.

The row is longer than the 60 months of the model because someone who renews for 3 years in the last month, December 2031, is next due in December 2034. So it needs 60 + 36 = 96 cells.

## The script, section by section

Line numbers refer to model.R. The arrow `<-` means “store this under that name”, and anything after `#` is a note that R ignores.

### 1. Settings (lines 14 to 22)

```r
MONTHS     <- 60
LAST       <- MONTHS + 36
FIRST_YEAR <- 2027
```

These set the length and start of the model. Two small functions convert dates: `to_index("2027-04")` gives 4, the fourth month, and `to_label(4)` turns it back.

### 2. Read the files (lines 25 to 41)

```r
assume  <- read.csv("assumptions.csv")
rate <- xtabs(value ~ assumption + geography + year, assume)
```

`xtabs` works like a pivot table. It turns the long list of assumptions into a grid that can be looked up by name, geography and year. After running the script, try this:

```r
rate["sub_price", "EMEA", ]
```

You get the EMEA price per user for each year: 120.00, 123.60, 127.31, 131.13, 135.06. The empty space after the last comma means “all years”.

`term_split` returns the shares choosing 1, 2 and 3 years. Three years is whatever the first two leave over, so the shares always add up to 100%.

### 3. Bookkeeping helpers (lines 44 to 76)

Three functions do the accounting for every product:

- **`sign_up`** records contracts signed this month. The full contract value goes into bookings, and any setup fee goes straight into revenue.
- **`close_month`** adds up the cells after the given month to get live customers, revenue and deferred revenue.
- **`by_due`** sorts a customer list into the 96 cells.

This is the deferred revenue line:

```r
out[m, "deferred_revenue"] <- sum(value[ahead, ] * (ahead - 1 - m))
```

It takes the monthly value in each cell and multiplies it by the number of months still to be served.

Monthly value is stored in three columns: existing contracts, new business and renewals. That is how the revenue split reaches the charts.

### 4. Single-user subscriptions (lines 79 to 98)

This is the best part to read closely, because the whole method fits in one loop. These are the forecast lines:

```r
n <- if (type == "new") get("sub_new") * term_split(get, "sub_new") else count[m] * get("sub_renew") * term_split(get, "sub_ren")
v <- n * get("sub_price")
```

- `count[m]` is the number of customers in the cell for month m.
- Multiplying by `sub_renew` keeps the ones who renew, and `term_split` divides them into three groups. So `n` holds three numbers, for 1, 2 and 3 years.
- `v` is what each group pays per month, at this year’s price.

The next line adds them to their new cells. `terms` is 12, 24, 36, so all three groups move at once:

```r
count[m + terms] <- count[m + terms] + n
```

For months that have actuals, `if (m <= last_actual)` uses the numbers from actuals.csv in place of the forecast. Everything after that is the same.

**Check it by hand:** 8 EMEA users are due in April 2027, and the renewal rate is 65%. So 8 × 0.65 = 5.2 renew and 2.8 leave. To see this in R:

```r
monthly[monthly$geography == "EMEA" & monthly$product == "Subscriptions" & monthly$month == "2027-04", c("expiring", "renewed", "lost", "new")]
```

Fractions are normal in a forecast, because it works with averages and not with real people.

### 5. Enterprise servers and user accounts (lines 101 to 169)

This part is harder because every account has two dates that matter: its own renewal and its server’s renewal. The row of cells therefore becomes a grid called `n_usr`. **Rows are the month the server is due, and columns are the month the account is due.**

In each forecast month, the script works in this order:

1. **Servers due this month (from line 137).** It takes the whole row for this month. The share that renews moves down to later rows, and each account keeps its own column, so its own renewal date does not change. The share that does not renew disappears, along with its accounts.
2. **Accounts due this month (from line 149).** It takes the column for this month. Accounts that renew move right to later columns, and live servers add new accounts.
3. **New servers (from line 153).** They arrive with their first accounts and pay the setup fee.

The word `outer` appears often. It multiplies every item in one list by every item in another, like a multiplication table. Here it spreads accounts across the three terms.

The function runs separately for academic and commercial customers, because each has its own prices and renewal rates. Months with actuals (lines 107 to 125) follow every server by its ID.

### 6. Put it together (lines 172 to 207)

```r
monthly <- do.call(rbind, lapply(geos, function(geo) { ... }))
```

`lapply` runs the calculation once for each geography, and `rbind` stacks the results into one long table. The script then totals the years, runs your users × revenue per user method as a cross-check, and saves three CSV files that open in Numbers.

## Read the results

After `source("model.R")`, the results stay in memory and you can ask questions of them.

| Name | What it holds | Also saved as |
| --- | --- | --- |
| `annual` | Totals for each year | r\_annual.csv |
| `monthly` | Every month, geography, product and customer type | r\_monthly.csv |
| `per_user` | Users × revenue per user, against the contract calculation | r\_per\_user.csv |

Type `View(monthly)` in the Console to browse the full table like a spreadsheet. This works in both Positron and VS Code.

## Try it yourself

Start by keeping a copy of the assumptions, so that you can always go back:

```r
file.copy("assumptions.csv", "assumptions_original.csv")
```

### Exercise 1: revenue by geography

```r
monthly$line <- ifelse(monthly$product == "Subscriptions", "Single users", "Enterprise")
round(xtabs(revenue ~ geography + year + line, monthly))
```

In 2031, North America should show 2821163 for enterprise and 1007435 for single users.

### Exercise 2: draw the stacked bars

```r
barplot(t(annual[, c("existing", "renewals", "new", "setup")]) / 1e6,
        legend.text = TRUE, args.legend = list(x = "topleft"),
        ylab = "Revenue, USD millions",
        col = c("#A9B3C6", "#1D5BD6", "#FF7A59", "#0E192D"))
```

This draws the same split as the main chart on the web page.

### Exercise 3: raise commercial retention from 70% to 80%

```r
a <- read.csv("assumptions.csv")
a$value[a$assumption == "com_renew"] <- 0.80
write.csv(a, "assumptions.csv", row.names = FALSE)
source("model.R")
```

2031 revenue should rise from 9060844 to **9488316**, about $427,000 more.

Then put the original back:

```r
file.copy("assumptions_original.csv", "assumptions.csv", overwrite = TRUE)
```

### Exercise 4: rebuild the downside case

```r
a <- read.csv("assumptions.csv")
change <- function(names, f) a$value[a$assumption %in% names] <<- f(a$value[a$assumption %in% names])

change("sub_new",   function(v) v * 0.80)   # 20% fewer new users
change("sub_price", function(v) v * 0.95)   # price 5% lower
change("ent_new",   function(v) v * 0.75)   # 25% fewer new servers
change(c("sub_renew", "aca_renew", "com_renew", "aca_seat_renew", "com_seat_renew"),
       function(v) v - 0.04)                # retention 4 points lower

write.csv(a, "assumptions.csv", row.names = FALSE)
source("model.R")
```

2031 revenue should be **6779198**, the same $6.8M as Downside on the web page. Put the original back afterwards, as in exercise 3.

## Add actuals, for example in year 2

The model takes actuals for any month from January 2027 to December 2031. Months with actuals use the real numbers, and the forecast continues from there. In this example it is early April 2028, so you have actuals up to March 2028.

### What changes in the calculation

In a forecast month, the script calculates renewals. In a month with actuals, it reads them from actuals.csv:

```math
n_k = \begin{cases} \text{quantity in actuals.csv} & \text{if month } m \text{ has actuals} \\ c_m \times r \times s_k & \text{if not} \end{cases}
```

For example, 17 single users in North America are due in January 2028, which is month 13. The practice file below has these three renewal rows for them:

```csv
month,product,segment,server_id,geography,type,term_years,quantity,monthly_value,setup_fee
2028-01,Subscriptions,,,North America,renewal,1,4,498.85,0
2028-01,Subscriptions,,,North America,renewal,2,4,498.85,0
2028-01,Subscriptions,,,North America,renewal,3,3,374.14,0
```

So n₁ = 4, n₂ = 4 and n₃ = 3. That makes 11 renewals, and the other 6 have left.

### Add your rows

Keep every row already in actuals.csv and add the new months below. Each row is one group of contracts signed in one month.

| Column | What to enter |
| --- | --- |
| month | The month the contract starts, such as 2028-01 |
| product | Subscriptions, Enterprise servers or Enterprise user accounts |
| segment | Academic or Commercial. Leave empty for single users |
| server\_id | The server’s ID. A new server gets a new ID. Leave empty for single users |
| geography | North America, EMEA, APAC or Latin America |
| type | new or renewal |
| term\_years | 1, 2 or 3 |
| quantity | Number of users or accounts. Always 1 for a server |
| monthly\_value | USD per month for the whole row, not per user |
| setup\_fee | The setup fee for a new server, otherwise 0 |

Four rules matter:

- **Leave no gaps.** Every month from January 2027 to your latest one needs at least one Subscriptions row for each geography.
- **No row means not renewed.** There is no row type for customers who leave. If a server is due and has no renewal row, the server and its accounts end.
- **Don’t count included users.** The first 10 users come with the server. Only enter accounts above 10.
- **Don’t change opening\_base.csv.** It holds the customers at the start of 2027, and the script works forward from there.

Edit the file as text in Positron or VS Code. A spreadsheet app can turn 2028-01 into a full date, which the model can’t read.

### Load the file and update the forecast

1. Open the Actuals tab of the full model page ([how to open it](../README.md#open-the-pages)) and click **Load actuals CSV**. The page checks every row and names any row with a problem, so do this before you run R.
2. Compare the results with your plan under **Actual against budget**. It splits each difference into volume and price.
3. Update the assumptions if the actuals show that your plan was off. With actuals up to March, the 2028 assumptions only affect April to December 2028.
4. On the Checks and R tab, download the zip again. It now holds your actuals and assumptions. Run `source("model.R")` in the new folder.

### Practice with synthetic actuals

1. Click **Reset everything** in the full model. This removes your edits, but Undo brings them back.
2. On the Actuals tab, click **Simulate next month** 12 times. The title should say “Actuals loaded to Mar 2028”.
3. Download the zip from the Checks and R tab, open its folder and run the script.

2031 revenue should be **9110958**, up from 9060844. To see where the actuals end, run:

```r
to_label(last_actual)
```

You should get “2028-03”.

## If something goes wrong

- **“cannot open file ‘assumptions.csv’”** means R is looking in the wrong folder. Run `getwd()` to see which one. Then point R to the right one, for example `setwd("~/Downloads/saas-financial-model/model")`.
- “actuals.csv has a gap” means a month has no Subscriptions row for one of the geographies. Add the missing rows.
- **“object ‘monthly’ not found”** means the script has not run in this session. Run `source("model.R")` again.
- **The numbers differ from this tutorial.** The assumptions have probably been changed, either in the file or on the web page before you downloaded it. The download includes any edits you made on the page. Put the original back, or reset the page and download again.

## R phrasebook

| R | In plain words | Closest spreadsheet idea |
| --- | --- | --- |
| `x <- 5` | Store 5 as x | A named cell |
| `c(12, 24, 36)` | A list of values | A range |
| `table[rows, columns]` | Pick part of a table | INDEX |
| `table$price` | One column by name | A column reference |
| `sum(x)` | Add up | SUM |
| `ifelse(test, a, b)` | Choose for each row | IF, copied down |
| `tapply(x, group, sum)` | Total by group | SUMIF |
| `xtabs(value ~ a + b, data)` | Cross-tabulate | Pivot table |
| `for (m in 1:60)` | Repeat for 60 months | Copying a formula across 60 columns |
| `function(x) ...` | Your own reusable formula | LAMBDA in Excel |
