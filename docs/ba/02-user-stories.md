# 02 · User stories and acceptance checks

## Analyst · BR1 and BR2

Given a formula-ranked, synthetic LightGBM example, when I open it, I can see its day rank, amount, time and positive contributions before the outcome. When I reveal the result and press Escape, the dialog closes and focus returns. Check the alerts route in build/test/e2e.js.

## Manager · BR2 and BR3

Given 100 daily slots, when I set the slider to 50, the table agrees with the 50-slot export. When I change review cost or assumed recovery, the score rankings and counts stay fixed. See build/test/e2e.js and tests/test_metrics.py.

## Data reviewer · BR1

Given two payments at the same second, neither can change the other’s history. A first payment retains missing prior values. See tests/test_data.py.


## Manager and analyst · BR4

Given a daily limit, increasing the score requirement must never increase reviews. At an unchanged threshold and limit, changing the recovery assumption must leave actual selections unchanged. Given a sampled alert, show the merchant’s earlier activity across all cards separately from its positive model contributions. See test_merchant.py and build/test/e2e.js.

## Analyst practice and staffing · BR5

The analyst can flag or clear an example before revealing its label. Only first attempts count. A staffing change must update the confusion counts and marker without changing the validation decision.
