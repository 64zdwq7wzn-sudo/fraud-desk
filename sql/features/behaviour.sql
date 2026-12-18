-- All history excludes the current second, including same-time peers.
create or replace temp view gold as
with base as (
  select *, amount_cents/100.0 as a, hour(ts_utc) as h from events
), hist as (
 select *,
  count(*) over w1 n_1h,count(*) over w2 n_24h,count(*) over w3 n_7d,
  coalesce(sum(a) over w1,0) amt_1h, coalesce(sum(a) over w2,0) amt_24h, coalesce(sum(a) over w3,0) amt_7d,
  median(a) over w4 med_30d, avg(a) over w4 av, stddev_samp(a) over w4 sd,max(a) over w4 mx,
  max(unix_time) over past prev_t,
  count(distinct merchant) over w3 merchants_7d,
  count(*) over w4 total30,
  (min(unix_time) over (partition by card_id,merchant)=unix_time)::int first_at_merchant,
  count(*) over (partition by card_id,merchant order by unix_time range between 2592000 preceding and 1 preceding) n_merchant_30d,
  (min(unix_time) over (partition by card_id,category)=unix_time)::int first_in_category,
  count(*) over (partition by card_id,category order by unix_time range between 2592000 preceding and 1 preceding) cat30,
  count(*) over (partition by card_id,category order by unix_time range between 86400 preceding and 1 preceding) n_category_24h
 from base window
 w1 as (partition by card_id order by unix_time range between 3600 preceding and 1 preceding),
 w2 as (partition by card_id order by unix_time range between 86400 preceding and 1 preceding),
 w3 as (partition by card_id order by unix_time range between 604800 preceding and 1 preceding),
 w4 as (partition by card_id order by unix_time range between 2592000 preceding and 1 preceding),
 past as (partition by card_id order by unix_time range between unbounded preceding and 1 preceding)
), loc as (
 select card_id,unix_time,arg_min(merch_lat,trans_num) plat,arg_min(merch_lon,trans_num) plon
 from events group by 1,2
)
select b.trans_num,b.ts_utc,b.amount_cents,b.category,b.age_band,b.pop_band,
 n_1h,n_24h,n_7d,amt_1h,amt_24h,amt_7d,ln(1+a) log_amt,med_30d,a/nullif(med_30d,0) amt_vs_med30,
 (a-av)/nullif(sd,0) amt_z30,(amount_cents%100=0)::int is_round,coalesce((a>mx)::int,0) above_max30,
 sin(2*pi()*h/24) hour_sin,cos(2*pi()*h/24) hour_cos,(h<6)::int is_night,
 (isodow(ts_utc)>5)::int is_weekend,b.unix_time-prev_t secs_since_prev,
 distance_km(lat,lon,merch_lat,merch_lon) km_home,distance_km(plat,plon,merch_lat,merch_lon) km_prev,
 3600*km_prev/nullif(secs_since_prev,0) kmh_prev,
 first_at_merchant,n_merchant_30d,first_in_category,cat30/nullif(total30,0) cat_share_30d,n_category_24h,merchants_7d
from hist b left join loc l on l.card_id=b.card_id and l.unix_time=b.prev_t
