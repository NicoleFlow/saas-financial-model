# SaaS financial model in base R (no packages needed).
#
#   Rscript model.R            forecast, using actuals.csv for the months it covers
#   Rscript model.R budget     same assumptions, ignoring actuals
#
# Reads assumptions.csv, opening_base.csv and actuals.csv from the current folder.
# Writes r_monthly.csv (month x geography x product x customer type), r_annual.csv
# and r_per_user.csv (users x revenue per user, as a cross-check).
#
# Customers are held by the month their renewal falls due. Enterprise user accounts sit in
# a matrix: rows are the month the server is due, columns the month the accounts are due.
# A server that is not renewed takes its whole row of accounts with it.

MONTHS     <- 60
LAST       <- MONTHS + 36          # latest month a renewal can fall due
FIRST_YEAR <- 2027
PRODUCTS   <- c("Subscriptions", "Enterprise servers", "Enterprise user accounts")
SEGMENTS   <- c(Academic = "aca", Commercial = "com")   # prefix of each type's rates and fees
ignore_actuals <- "budget" %in% commandArgs(trailingOnly = TRUE)

to_index <- function(x) (as.integer(substr(x, 1, 4)) - FIRST_YEAR) * 12L + as.integer(substr(x, 6, 7))
to_label <- function(i) sprintf("%d-%02d", FIRST_YEAR + (i - 1) %/% 12, (i - 1) %% 12 + 1)

# ---- Inputs -----------------------------------------------------------------
assume  <- read.csv("assumptions.csv")
base    <- read.csv("opening_base.csv", colClasses = c(server_id = "character"))
actuals <- read.csv("actuals.csv", colClasses = c(server_id = "character"))
geos    <- unique(assume$geography)
base$due <- to_index(base$renewal_month); base$source <- 1
actuals$start <- to_index(actuals$month)
actuals$due   <- actuals$start + 12 * actuals$term_years
actuals$source <- ifelse(actuals$type == "new", 2, 3)
last_actual   <- if (ignore_actuals) 0 else max(0, actuals$start)
if (last_actual > 0 && any(table(factor(actuals$start, 1:last_actual), factor(actuals$geography, geos), actuals$product == PRODUCTS[1])[, , "TRUE"] == 0)) stop("actuals.csv has a gap: every month from ", to_label(1), " to ", to_label(last_actual), " needs a Subscriptions row for each geography")
rate <- xtabs(value ~ assumption + geography + year, assume)

# Shares signing for 1, 2 and 3 years; three years takes what is left.
term_split <- function(get, name) {
  one <- get(paste0(name, 1)); two <- min(get(paste0(name, 2)), 1 - one)
  c(one, two, 1 - one - two)
}

# ---- Results table for one product and geography ---------------------------------
COLS <- c("new", "expiring", "renewed_1yr", "renewed_2yr", "renewed_3yr", "ended_with_server",
          "live", "bookings", "cancelled", "fee_revenue", "setup_revenue", "deferred_revenue",
          "revenue_existing", "revenue_new", "revenue_renewals")
# Monthly value is held in three columns: contracts running at the start, new business
# (a first term) and renewals (any later term).
OLD <- 1; NEW <- 2; REN <- 3
source_of <- function(type) if (type == "new") NEW else REN
empty <- function() matrix(0, MONTHS, length(COLS), dimnames = list(NULL, COLS))

# Record contracts signed for 1, 2 and 3 years: how many, and their monthly value.
sign_up <- function(out, m, type, count, value, setup = 0) {
  if (type == "new") out[m, "new"] <- out[m, "new"] + sum(count)
  else { k <- paste0("renewed_", 1:3, "yr"); out[m, k] <- out[m, k] + count }
  out[m, "bookings"] <- out[m, "bookings"] + sum(value * 12 * 1:3) + setup
  out[m, "setup_revenue"] <- out[m, "setup_revenue"] + setup
  out
}
# Close the month from what is still live, given count by due month and value by due month and source.
close_month <- function(out, m, count, value) {
  ahead <- (m + 1):LAST
  out[m, "live"] <- sum(count[ahead]); out[m, "fee_revenue"] <- sum(value[ahead, ])
  out[m, "deferred_revenue"] <- sum(value[ahead, ] * (ahead - 1 - m))
  by_source <- colSums(value[ahead, , drop = FALSE])
  out[m, "revenue_existing"] <- by_source[OLD]
  out[m, "revenue_new"] <- by_source[NEW]          # setup fees are kept separate
  out[m, "revenue_renewals"] <- by_source[REN]
  out
}
by_due  <- function(d, col) as.numeric(tapply(d[[col]], factor(d$due, levels = 1:LAST), sum, default = 0))
value_by_source <- function(d) sapply(1:3, function(k) by_due(d[d$source == k, ], "monthly_value"))
by_term <- function(d, col) as.numeric(tapply(d[[col]], factor(d$term_years, levels = 1:3), sum, default = 0))
rates_for <- function(geo, m) function(name) as.numeric(rate[name, geo, as.character(FIRST_YEAR + (m - 1) %/% 12)])
terms <- 12 * 1:3

# ---- Single-user subscriptions --------------------------------------------------
subscriptions <- function(geo) {
  out <- empty(); b <- base[base$product == PRODUCTS[1] & base$geography == geo, ]
  count <- by_due(b, "quantity"); value <- cbind(by_due(b, "monthly_value"), 0, 0)
  for (m in 1:MONTHS) {
    get <- rates_for(geo, m); out[m, "expiring"] <- count[m]
    for (type in c("new", "renewal")) {
      if (m <= last_actual) {
        a <- actuals[actuals$product == PRODUCTS[1] & actuals$geography == geo & actuals$start == m & actuals$type == type, ]
        n <- by_term(a, "quantity"); v <- by_term(a, "monthly_value")
      } else {
        n <- if (type == "new") get("sub_new") * term_split(get, "sub_new") else count[m] * get("sub_renew") * term_split(get, "sub_ren")
        v <- n * get("sub_price")
      }
      count[m + terms] <- count[m + terms] + n; k <- source_of(type); value[m + terms, k] <- value[m + terms, k] + v
      out <- sign_up(out, m, type, n, v)
    }
    out <- close_month(out, m, count, value)
  }
  out
}

# ---- Enterprise servers and their user accounts, for one customer type ----------------
enterprise <- function(geo, segment) {
  srv <- empty(); usr <- empty(); keep <- c("server_id", "due", "quantity", "monthly_value", "source")
  servers  <- base[base$product == PRODUCTS[2] & base$geography == geo & base$segment == segment, keep]
  accounts <- base[base$product == PRODUCTS[3] & base$geography == geo & base$segment == segment, keep]

  # Months with actuals: follow each server and account batch by name.
  for (m in seq_len(last_actual)) {
    a <- actuals[actuals$geography == geo & actuals$segment == segment & actuals$start == m, ]
    s <- a[a$product == PRODUCTS[2], ]; u <- a[a$product == PRODUCTS[3], ]
    srv[m, "expiring"] <- sum(servers$due == m)
    lost <- setdiff(servers$server_id[servers$due == m], s$server_id[s$type == "renewal"])
    gone <- accounts$server_id %in% lost & accounts$due >= m
    usr[m, "ended_with_server"] <- sum(accounts$quantity[gone])
    usr[m, "cancelled"] <- sum(accounts$monthly_value[gone] * (accounts$due[gone] - m))
    accounts <- accounts[!gone, ]
    usr[m, "expiring"] <- sum(accounts$quantity[accounts$due == m])
    servers  <- rbind(servers[servers$due > m, ], s[, keep])
    accounts <- rbind(accounts[accounts$due > m, ], u[, keep])
    for (type in c("new", "renewal")) {
      x <- s[s$type == type, ]; srv <- sign_up(srv, m, type, by_term(x, "quantity"), by_term(x, "monthly_value"), sum(x$setup_fee))
      x <- u[u$type == type, ]; usr <- sign_up(usr, m, type, by_term(x, "quantity"), by_term(x, "monthly_value"))
    }
    srv <- close_month(srv, m, by_due(servers, "quantity"), value_by_source(servers))
    usr <- close_month(usr, m, by_due(accounts, "quantity"), value_by_source(accounts))
  }

  # Forecast months: servers by due month, accounts by server due month x own due month.
  n_srv <- by_due(servers, "quantity"); v_srv <- value_by_source(servers)
  row <- factor(servers$due[match(accounts$server_id, servers$server_id)], levels = 1:LAST)
  col <- factor(accounts$due, levels = 1:LAST)
  n_usr <- unclass(tapply(accounts$quantity, list(row, col), sum, default = 0))
  # One value matrix per source, so accounts keep their own source when their server renews.
  v_usr <- lapply(1:3, function(k) unclass(tapply(accounts$monthly_value * (accounts$source == k), list(row, col), sum, default = 0)))

  if (last_actual < MONTHS) for (m in (last_actual + 1):MONTHS) {
    get <- rates_for(geo, m); renew <- get(paste0(SEGMENTS[segment], "_renew")); later <- m:LAST; fee <- get(paste0(SEGMENTS[segment], "_seat_fee")); rent <- get(paste0(SEGMENTS[segment], "_base"))
    # 1. Servers due this month renew or end, and their accounts go with them.
    kept <- n_srv[m] * renew * term_split(get, "ent_ren")
    srv[m, "expiring"] <- n_srv[m]
    usr[m, "ended_with_server"] <- sum(n_usr[m, later]) * (1 - renew)
    usr[m, "cancelled"] <- sum(Reduce(`+`, v_usr)[m, later] * (later - m)) * (1 - renew)
    share <- renew * term_split(get, "ent_ren")
    n_usr[m + terms, ] <- n_usr[m + terms, ] + outer(share, n_usr[m, ])
    v_usr <- lapply(v_usr, function(v) { v[m + terms, ] <- v[m + terms, ] + outer(share, v[m, ]); v[m, ] <- 0; v })
    n_usr[m, ] <- 0
    n_srv[m + terms] <- n_srv[m + terms] + kept; v_srv[m + terms, REN] <- v_srv[m + terms, REN] + kept * rent
    n_srv[m] <- 0; v_srv[m, ] <- 0
    srv <- sign_up(srv, m, "renewal", kept, kept * rent)
    # 2. Accounts due on the remaining servers renew or leave; live servers add accounts.
    renewing <- outer(n_usr[, m] * get(paste0(SEGMENTS[segment], "_seat_renew")), term_split(get, "seat_ren"))
    added    <- outer(n_srv * get("seat_add") / 12, term_split(get, "seat_new"))
    usr[m, "expiring"] <- sum(n_usr[, m])
    # 3. New servers arrive with their first accounts.
    share_new <- if (segment == "Academic") get("ent_academic") else 1 - get("ent_academic")
    fresh <- share_new * get("ent_new") / 12 * term_split(get, "ent_new")
    first <- outer(fresh * max(0, get("ent_seats") - 10), term_split(get, "seat_new"))
    added[m + terms, ] <- added[m + terms, ] + first
    n_srv[m + terms] <- n_srv[m + terms] + fresh; v_srv[m + terms, NEW] <- v_srv[m + terms, NEW] + fresh * rent
    n_usr[, m + terms] <- n_usr[, m + terms] + renewing + added
    v_usr[[NEW]][, m + terms] <- v_usr[[NEW]][, m + terms] + added * fee
    v_usr[[REN]][, m + terms] <- v_usr[[REN]][, m + terms] + renewing * fee
    srv <- sign_up(srv, m, "new", fresh, fresh * rent, sum(fresh) * get("ent_setup"))
    usr <- sign_up(usr, m, "renewal", colSums(renewing), colSums(renewing) * fee)
    usr <- sign_up(usr, m, "new", colSums(added), colSums(added) * fee)
    srv <- close_month(srv, m, n_srv, v_srv)
    usr <- close_month(usr, m, colSums(n_usr), sapply(v_usr, colSums))
  }
  list(srv, usr)
}

# ---- Put it together --------------------------------------------------------------
label <- function(out, geo, product, segment = "") data.frame(month = to_label(1:MONTHS), geography = geo, product = product, segment = segment, out)
monthly <- do.call(rbind, lapply(geos, function(geo) {
  by_type <- lapply(names(SEGMENTS), function(segment) {
    e <- enterprise(geo, segment)
    rbind(label(e[[1]], geo, PRODUCTS[2], segment), label(e[[2]], geo, PRODUCTS[3], segment))
  })
  rbind(label(subscriptions(geo), geo, PRODUCTS[1]), do.call(rbind, by_type))
}))
monthly$renewed <- monthly$renewed_1yr + monthly$renewed_2yr + monthly$renewed_3yr
monthly$lost    <- monthly$expiring - monthly$renewed
monthly$revenue <- monthly$fee_revenue + monthly$setup_revenue
monthly$arr     <- 12 * monthly$fee_revenue
write.csv(monthly, "r_monthly.csv", row.names = FALSE)

year <- substr(monthly$month, 1, 4); december <- substr(monthly$month, 6, 7) == "12"
flow  <- function(col) tapply(monthly[[col]], year, sum)
stock <- function(col) tapply(monthly[[col]][december], year[december], sum)
annual <- cbind(revenue = flow("revenue"), existing = flow("revenue_existing"), new = flow("revenue_new"), renewals = flow("revenue_renewals"), setup = flow("setup_revenue"), bookings = flow("bookings"), arr = stock("arr"), deferred = stock("deferred_revenue"))
print(round(annual))

# ---- Annual estimate: average users x revenue per user at that year's prices ------------
# Enterprise users are the 10 included with each server plus the user accounts.
price_in <- function(name) as.numeric(mapply(function(g, y) rate[name, g, y], monthly$geography, year))
customer <- ifelse(monthly$segment == "", "Single user", monthly$segment)
heads    <- ifelse(monthly$product == PRODUCTS[2], 10, 1) * monthly$live / 12
list_fee <- numeric(nrow(monthly))
for (p in list(c("", PRODUCTS[1], "sub_price"), c("Academic", PRODUCTS[2], "aca_base"), c("Academic", PRODUCTS[3], "aca_seat_fee"),
               c("Commercial", PRODUCTS[2], "com_base"), c("Commercial", PRODUCTS[3], "com_seat_fee"))) {
  hit <- monthly$segment == p[1] & monthly$product == p[2]
  list_fee[hit] <- (monthly$live * price_in(p[3]))[hit]
}
per_user <- aggregate(cbind(average_users = heads, estimate = list_fee, contracts = monthly$fee_revenue), list(year = year, customer = customer), sum)
per_user$revenue_per_user <- per_user$estimate / per_user$average_users
print(per_user, digits = 6)
write.csv(per_user, "r_per_user.csv", row.names = FALSE)
write.csv(data.frame(year = rownames(annual), annual), "r_annual.csv", row.names = FALSE)
