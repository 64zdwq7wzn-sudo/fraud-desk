import json
from fraud_desk.study import study
import pytest

def test_holdout_gate(tmp_path):
    (tmp_path/'quality.json').write_text(json.dumps({'batches':[{'rows':10}],'end':'2024-09-30'}))
    with pytest.raises(ValueError,match='Full release gate'):
        study(tmp_path,True)
    (tmp_path/'quality.json').write_text(json.dumps({'batches':[{'rows':21000000}],'end':'2024-12-31'}))
    with pytest.raises(ValueError,match='Wrong split'):
        study(tmp_path,False)
