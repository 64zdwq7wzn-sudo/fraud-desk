-- One merchant has the same bucket even across different generator jobs.
-- Raw settlement fields only. No labels enter these windows.
create or replace temp view merchant_features as
select trans_num,
 count(*) over hour_hist as merchant_n_1h,
 count(*) over day_hist as merchant_n_24h,
 coalesce(sum(amount_cents) over day_hist,0)::bigint as merchant_spend_24h_cents,
 amount_cents/nullif(avg(amount_cents) over month_hist,0) as amount_vs_merchant_30d
from payments
window
 hour_hist as (partition by merchant order by unix_time range between 3600 preceding and 1 preceding),
 day_hist as (partition by merchant order by unix_time range between 86400 preceding and 1 preceding),
 month_hist as (partition by merchant order by unix_time range between 2592000 preceding and 1 preceding);
