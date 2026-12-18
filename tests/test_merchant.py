from pathlib import Path
import duckdb

def test_merchant_across_cards():
    c=duckdb.connect()
    c.execute("""create table payments(trans_num varchar, merchant varchar, card_id varchar, unix_time bigint, amount_cents bigint);
    insert into payments values ('a','store','card1',100,100),('b','store','card2',3700,200),
        ('c','store','card3',3700,300),('d','other','card4',300,400),('e','store','card5',3701,500),
        ('f','store','card6',90000,600)""")
    c.execute(Path('sql/analysis/merchant.sql').read_text())
    def detail(k):
        return c.execute('select * exclude(trans_num) from merchant_features where trans_num=?',[k]).fetchone()
    assert detail('a')==(0,0,0,None)
    assert detail('b')==(1,1,100,2)
    assert detail('c')==(1,1,100,3)
    assert detail('e')==(2,3,600,2.5)
    c.execute("insert into payments values ('g','store','card1',4000,2000)")
    assert detail('b')==(1,1,100,2)
