.PHONY: setup sample full test site docs
setup:
	python -m pip install -r requirements.txt
	npm ci
	npx playwright install chromium --only-shell
sample:
	python -m fraud_desk sample
	python build/build.py data/sample/summary
full:
	python -m fraud_desk full
	python build/audit.py data/full
	python build/reconcile.py data/full
	python build/daily.py data/full
	python build/linked.py data/full
	python build/ranks.py data/full
	python build/context.py data/full
	cp data/full/freeze.json docs/freeze.json
	python build/build.py data/full/summary
	python build/docs.py
	python build/build.py
	$(MAKE) test
test:
	python -m pytest tests -q
	npm test
site:
	python build/build.py
docs:
	python build/docs.py
	python build/build.py
