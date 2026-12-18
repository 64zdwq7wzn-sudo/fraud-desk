import duckdb
import pytest
from fraud_desk.data import clean, features, FEATURES

def fixture(c):
    c.execute("set timezone='UTC'")
    c.execute("""create table bronze as select i::varchar trans_num, 'a' card_id,'b' acct_id,
      1672531200+i*1800 unix_time, to_timestamp(1672531200+i*1800)::timestamp ts_utc,
      i*100+100 amount_cents,'home' category,'Shop' merchant,0.0 lat,0.0 lon,0.0 merch_lat,1.0 merch_lon,
      '25–44' age_band, '10k+' pop_band, (i<3)::int is_fraud from range(29) t(i)""")
    c.execute("insert into bronze select * from bronze where trans_num='22'")
    c.execute("update bronze set amount_cents=-2 where trans_num='27'")
    return clean(c)

def test_quality():
    c=duckdb.connect()
    drops=fixture(c)
    assert sum(drops.values())==2
    assert c.execute('select count(*),sum(is_fraud) from accepted').fetchone()==(28,3)

def test_time():
    c=duckdb.connect()
    fixture(c)
    c.execute('create table events as select * exclude(is_fraud) from accepted')
    def row(i):
        features(c)
        return c.execute("select "+','.join(FEATURES)+" from gold where trans_num=?",[str(i)]).fetchone()
    first=row(0)
    assert len(first)==len(set(FEATURES))==26
    assert first[:6]==(0,)*6 and first[7]==first[16]==first[18]==None
    assert first[17]==pytest.approx(111.195,abs=0.02)
    before=row(2)
    assert before[:6]==(2,2,2,3,3,3) and before[7:9]==(1.5,2)
    c.execute("delete from events where trans_num::integer>2")
    c.execute("insert into events select * replace ('peer' as trans_num,90000 as amount_cents) from events where trans_num='2'")
    assert row(2)==before

def test_conflict_blocks_release():
    c=duckdb.connect()
    fixture(c)
    c.execute("update bronze set trans_num='3' where trans_num='4'")
    with pytest.raises(ValueError):clean(c)

def test_current_amount_and_card_boundary():
    c=duckdb.connect()
    fixture(c)
    c.execute("create table events as select * exclude(is_fraud) from accepted")
    c.execute("insert into events select * replace('other' as card_id,'b' as trans_num) from events where trans_num='1'")
    c.execute("update events set amount_cents=1200 where trans_num='2'")
    features(c)
    assert c.execute("select med_30d,amt_vs_med30,n_1h from gold where trans_num='2'").fetchone()==(1.5,8,2)
    assert c.execute("select n_1h from gold where trans_num='b'").fetchone()[0]==0
