# Trading-logic tree: walk-forward backtest

The tree, as drawn on the desk's whiteboard: each day, for each name,
  Gate 1 · revenue turning: a short ADR window against the 45-session ADR;
  Gate 2 · price cheap: on the ratio model (price ÷ 45-session revenue MA, mean ∓ σ) and/or
           below the regression line (price on the lagged MA, ∓ its standard error);
  Gate 3 · ADR model agrees: price at or below the ADR model's base (the 45-session ADR grown
           at the QoQ rate to the next FY × sessions + other income → PAT → EPS × P/E,
           discounted, as js/14-valuation.js's valuationAdrPath / valuationAdrModel);
and the ladder on the ratio: at or below bear (−1σ) buy futures, between bear and base sell a
put, at base sell a covered call, between base and bull cut the futures, at bull (+1σ) exit or,
with revenue also below the 45-day, go short. A 30 % override lets a long through when the short
window beats the 45-day by 30 % even if price is not cheap (up to +0.5σ).

**Caveat.** Not point-in-time: every day uses today's valuation_inputs.json for Gate 3 (P/E, the next FY's other income, PAT margin, sessions and both discount rates) and for the fit's start date (regression_from, an analyst's later choice). The price and revenue fits use only sessions before each day, but these inputs were set later, so results before they were set are not a clean out-of-sample test. BSE's fee step-up applies only from the session after the change was announced (17 Dec 2026), but its size is today's input too (set 29 Dec 2026).

## BSE

Fit from 2025-01-01; first signal 2025-03-05, first day with bands and option data 2025-06-05, last 2026-12-29; 516 days of NSE option data.

Elasticity of price to the 45-session ADR: log–log slope 0.681 (ratio model assumes 1; the linear regression implies 0.748 at today's MA).

Fee step-up: 8 % on revenue from before 2027-01-01, in the ratio, regression and ADR model bands from the session after it was announced (2026-12-17).

| Config | Trades | Episodes | Win % | Mean % | Sum % | Worst % | Train n / sum % | Test n / sum % |
|---|---|---|---|---|---|---|---|---|
| 10d-T10-and-not_falling | 6 | 5 | 83.3 | 21.41 | 128.44 | -4.13 | 4 / 102.58 | 2 / 25.86 |
| 10d-T10-ratio-not_falling | 9 | 6 | 77.8 | 12.78 | 115.04 | -5.42 | 4 / 102.58 | 5 / 12.46 |
| 10d-T10-or-not_falling | 9 | 6 | 77.8 | 12.78 | 115.04 | -5.42 | 4 / 102.58 | 5 / 12.46 |
| 2w-T10-and-not_falling | 6 | 5 | 83.3 | 18.74 | 112.47 | -4.13 | 4 / 97.39 | 2 / 15.08 |
| 2w-T10-ratio-not_falling | 9 | 6 | 77.8 | 12.19 | 109.74 | -5.53 | 4 / 97.39 | 5 / 12.35 |
| 2w-T10-or-not_falling | 9 | 6 | 77.8 | 12.19 | 109.74 | -5.53 | 4 / 97.39 | 5 / 12.35 |
| 10d-T10-and-rising | 6 | 5 | 83.3 | 17.78 | 106.7 | -4.13 | 4 / 80.85 | 2 / 25.86 |
| 10d-T20-and-not_falling | 7 | 6 | 85.7 | 13.85 | 96.98 | -4.13 | 5 / 71.12 | 2 / 25.86 |
| 10d-T10-ratio-rising | 7 | 6 | 85.7 | 13.19 | 92.32 | -4.13 | 4 / 80.85 | 3 / 11.48 |
| 10d-T10-or-rising | 7 | 6 | 85.7 | 13.19 | 92.32 | -4.13 | 4 / 80.85 | 3 / 11.48 |
| 10d-T20-ratio-not_falling | 8 | 6 | 87.5 | 10.87 | 86.92 | -4.13 | 5 / 71.12 | 3 / 15.8 |
| 10d-T20-or-not_falling | 8 | 6 | 87.5 | 10.87 | 86.92 | -4.13 | 5 / 71.12 | 3 / 15.8 |
| 2w-T20-ratio-not_falling | 8 | 6 | 87.5 | 10.22 | 81.73 | -4.13 | 5 / 65.93 | 3 / 15.8 |
| 2w-T20-or-not_falling | 8 | 6 | 87.5 | 10.22 | 81.73 | -4.13 | 5 / 65.93 | 3 / 15.8 |
| 2w-T20-and-not_falling | 7 | 6 | 85.7 | 11.57 | 81.02 | -4.13 | 5 / 65.93 | 2 / 15.08 |
| 2w-T10-ratio-rising | 8 | 6 | 87.5 | 8.76 | 70.07 | -4.13 | 5 / 61.35 | 3 / 8.72 |
| 2w-T10-or-rising | 8 | 6 | 87.5 | 8.76 | 70.07 | -4.13 | 5 / 61.35 | 3 / 8.72 |
| 2w-T10-and-rising | 6 | 5 | 83.3 | 11.0 | 66.01 | -4.13 | 5 / 61.35 | 1 / 4.66 |
| 10d-T20-and-rising | 7 | 6 | 85.7 | 9.3 | 65.13 | -5.5 | 5 / 39.27 | 2 / 25.86 |
| 10d-T20-ratio-rising | 7 | 6 | 85.7 | 6.41 | 44.86 | -5.5 | 5 / 39.27 | 2 / 5.59 |
| 10d-T20-or-rising | 7 | 6 | 85.7 | 6.41 | 44.86 | -5.5 | 5 / 39.27 | 2 / 5.59 |
| 2w-T20-ratio-rising | 8 | 7 | 87.5 | 5.51 | 44.06 | -4.13 | 6 / 38.55 | 2 / 5.51 |
| 2w-T20-or-rising | 8 | 7 | 87.5 | 5.51 | 44.06 | -4.13 | 6 / 38.55 | 2 / 5.51 |
| 2w-T20-and-rising | 7 | 7 | 85.7 | 6.06 | 42.45 | -4.13 | 6 / 38.55 | 1 / 3.9 |

Today (2026-12-29): price 4232.7, 45-day ADR 22.21 (bands at × 1.08 for the fee step-up), 10-session 18.28, 2 whole weeks 19.57; ratio [4170, 4939, 5708], regression [3841, 4164, 4488], ADR model [3833, 4312, 4791] → ladder **bear-base**.

All three gates pass today in 4 of 24 configs: 10d-T20-ratio-not_falling, 10d-T20-or-not_falling, 2w-T20-ratio-not_falling, 2w-T20-or-not_falling.

## MCX

Fit from 2024-11-01; first signal 2025-01-07, first day with bands and option data 2025-04-03, last 2026-12-29; 681 days of NSE option data.

Elasticity of price to the 45-session ADR: log–log slope 0.855 (ratio model assumes 1; the linear regression implies 0.913 at today's MA).

| Config | Trades | Episodes | Win % | Mean % | Sum % | Worst % | Train n / sum % | Test n / sum % |
|---|---|---|---|---|---|---|---|---|
| 2w-T10-ratio-not_falling | 10 | 6 | 100.0 | 14.14 | 141.41 | 0.92 | 6 / 134.34 | 4 / 7.07 |
| 2w-T10-or-not_falling | 10 | 6 | 100.0 | 14.14 | 141.41 | 0.92 | 6 / 134.34 | 4 / 7.07 |
| 10d-T20-ratio-rising | 10 | 6 | 80.0 | 13.8 | 137.96 | -1.88 | 8 / 134.25 | 2 / 3.71 |
| 10d-T20-or-rising | 10 | 6 | 80.0 | 13.8 | 137.96 | -1.88 | 8 / 134.25 | 2 / 3.71 |
| 2w-T10-and-not_falling | 8 | 5 | 100.0 | 17.03 | 136.27 | 0.82 | 6 / 134.34 | 2 / 1.93 |
| 10d-T20-and-rising | 10 | 5 | 70.0 | 13.08 | 130.84 | -4.52 | 8 / 134.25 | 2 / -3.41 |
| 10d-T10-ratio-rising | 9 | 6 | 100.0 | 14.0 | 125.96 | 0.92 | 6 / 122.22 | 3 / 3.74 |
| 10d-T10-or-rising | 9 | 6 | 100.0 | 14.0 | 125.96 | 0.92 | 6 / 122.22 | 3 / 3.74 |
| 10d-T10-and-rising | 8 | 5 | 100.0 | 15.52 | 124.15 | 0.82 | 6 / 122.22 | 2 / 1.93 |
| 2w-T20-and-not_falling | 9 | 5 | 77.8 | 12.15 | 109.33 | -4.52 | 7 / 112.74 | 2 / -3.41 |
| 10d-T20-ratio-not_falling | 13 | 7 | 84.6 | 8.37 | 108.81 | -0.19 | 8 / 101.74 | 5 / 7.07 |
| 10d-T20-or-not_falling | 13 | 7 | 84.6 | 8.37 | 108.81 | -0.19 | 8 / 101.74 | 5 / 7.07 |
| 2w-T20-ratio-not_falling | 11 | 6 | 100.0 | 9.71 | 106.82 | 0.92 | 7 / 99.75 | 4 / 7.07 |
| 2w-T20-or-not_falling | 11 | 6 | 100.0 | 9.71 | 106.82 | 0.92 | 7 / 99.75 | 4 / 7.07 |
| 10d-T10-ratio-not_falling | 11 | 6 | 100.0 | 9.13 | 100.47 | 0.92 | 7 / 93.4 | 4 / 7.07 |
| 10d-T10-or-not_falling | 11 | 6 | 100.0 | 9.13 | 100.47 | 0.92 | 7 / 93.4 | 4 / 7.07 |
| 2w-T10-ratio-rising | 7 | 6 | 100.0 | 13.86 | 97.01 | 0.92 | 5 / 94.38 | 2 / 2.63 |
| 2w-T10-or-rising | 7 | 6 | 100.0 | 13.86 | 97.01 | 0.92 | 5 / 94.38 | 2 / 2.63 |
| 10d-T20-and-not_falling | 9 | 5 | 77.8 | 10.71 | 96.39 | -4.52 | 7 / 99.81 | 2 / -3.41 |
| 2w-T10-and-rising | 7 | 5 | 100.0 | 13.76 | 96.31 | 0.82 | 5 / 94.38 | 2 / 1.93 |
| 10d-T10-and-not_falling | 8 | 5 | 100.0 | 11.67 | 93.39 | 0.82 | 6 / 91.46 | 2 / 1.93 |
| 2w-T20-ratio-rising | 7 | 5 | 85.7 | 13.0 | 90.97 | -4.52 | 5 / 94.38 | 2 / -3.41 |
| 2w-T20-and-rising | 7 | 5 | 85.7 | 13.0 | 90.97 | -4.52 | 5 / 94.38 | 2 / -3.41 |
| 2w-T20-or-rising | 7 | 5 | 85.7 | 13.0 | 90.97 | -4.52 | 5 / 94.38 | 2 / -3.41 |

Today (2026-12-29): price 3869.0, 45-day ADR 14.52, 10-session 11.63, 2 whole weeks 11.52; ratio [3341, 3917, 4494], regression [3238, 3593, 3949], ADR model [3830, 4297, 4764] → ladder **bear-base**.

All three gates pass today in 2 of 24 configs: 10d-T20-ratio-not_falling, 10d-T20-or-not_falling.

## Replay cases

### BSE from 1 Oct 2026: the tree should catch the run

- `10d-T10-and-not_falling`: covered call sold 2026-10-12 at 3330.2 → 2026-10-27 (expiry) 0.269 %; futures long 2026-10-09 at 3287.2 → 2026-12-29 (open at end) 25.59 %
- `10d-T10-and-rising`: covered call sold 2026-10-12 at 3330.2 → 2026-10-27 (expiry) 0.269 %; futures long 2026-10-09 at 3287.2 → 2026-12-29 (open at end) 25.59 %
- `10d-T10-or-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `10d-T10-or-rising`: put sold 2026-10-09 at 3287.2 → 2026-10-27 (expiry) 1.475 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `10d-T10-ratio-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `10d-T10-ratio-rising`: put sold 2026-10-09 at 3287.2 → 2026-10-27 (expiry) 1.475 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `10d-T20-and-not_falling`: covered call sold 2026-10-12 at 3330.2 → 2026-10-27 (expiry) 0.269 %; futures long 2026-10-09 at 3287.2 → 2026-12-29 (open at end) 25.59 %
- `10d-T20-and-rising`: covered call sold 2026-10-12 at 3330.2 → 2026-10-27 (expiry) 0.269 %; futures long 2026-10-09 at 3287.2 → 2026-12-29 (open at end) 25.59 %
- `10d-T20-or-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `10d-T20-or-rising`: put sold 2026-10-09 at 3287.2 → 2026-10-27 (expiry) 1.475 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `10d-T20-ratio-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `10d-T20-ratio-rising`: put sold 2026-10-09 at 3287.2 → 2026-10-27 (expiry) 1.475 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T10-and-not_falling`: put sold 2026-10-23 at 3230.8 → 2026-11-23 (expiry) 4.66 %
- `2w-T10-and-rising`: put sold 2026-10-23 at 3230.8 → 2026-11-23 (expiry) 4.66 %
- `2w-T10-or-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T10-or-rising`: put sold 2026-10-09 at 3287.2 → 2026-10-27 (expiry) 1.475 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T10-ratio-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T10-ratio-rising`: put sold 2026-10-09 at 3287.2 → 2026-10-27 (expiry) 1.475 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T20-and-not_falling`: put sold 2026-10-23 at 3230.8 → 2026-11-23 (expiry) 4.66 %
- `2w-T20-and-rising`: put sold 2026-10-26 at 3359.0 → 2026-11-23 (expiry) 3.903 %
- `2w-T20-or-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T20-or-rising`: put sold 2026-10-16 at 3363.0 → 2026-10-27 (expiry) 1.396 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T20-ratio-not_falling`: put sold 2026-10-01 at 3046.0 → 2026-10-27 (expiry) 1.266 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %
- `2w-T20-ratio-rising`: put sold 2026-10-16 at 3363.0 → 2026-10-27 (expiry) 1.396 %; put sold 2026-10-27 at 3441.1 → 2026-11-23 (expiry) 4.111 %

### MCX puts sold near 3,700 in mid-Nov: the tree should avoid them

No config traded in this window.


### MCX at 3,700–3,800: the tree should be at base–bull (cut futures, sell calls)

- `10d-T10-or-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `10d-T10-or-rising`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `10d-T10-ratio-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `10d-T10-ratio-rising`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `10d-T20-or-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `10d-T20-or-rising`: put sold 2026-11-25 at 3565.0 → 2026-12-29 (expiry) 2.783 %
- `10d-T20-ratio-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `10d-T20-ratio-rising`: put sold 2026-11-25 at 3565.0 → 2026-12-29 (expiry) 2.783 %
- `2w-T10-or-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `2w-T10-or-rising`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `2w-T10-ratio-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `2w-T10-ratio-rising`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `2w-T20-or-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %
- `2w-T20-ratio-not_falling`: put sold 2026-11-23 at 3581.6 → 2026-12-29 (expiry) 1.702 %

