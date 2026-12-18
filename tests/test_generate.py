import hashlib
from fraud_desk.generate import generate

def test_repeat(tmp_path):
    def sample(name):
        paths=generate(tmp_path/name,20,'tiny')
        assert len(paths)==12
        return [hashlib.sha256(p.read_bytes()).hexdigest() for p in paths]
    assert sample('one')==sample('two')
