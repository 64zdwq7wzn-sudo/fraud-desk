# Fraud Desk

An interactive study of three ways to prioritise card-fraud reviews. It uses synthetic Sparkov transactions, DuckDB SQL, Isolation Forest, LightGBM and TreeSHAP.

**Live site: https://frauddesk.vercel.app** · or open site/index.html in a browser. The site is self-contained. No server, login, analytics or internet connection is needed. Start with Overview, adjust the capacity, then inspect an example in Alert queue. Review capacity also supports a separate experimental LightGBM score threshold. The alert detail includes four merchant-wide measures. Results are measured on synthetic activity and cannot establish money saved.

Press **?** for keyboard shortcuts. On Overview, use the arrow keys on the chart to inspect a day and Enter to open its daily review summary. The start and end handles support arrows, Home and End. Reset restores the full period. Copy the URL to reopen a selection on the same site. Appearance and tour completion stay on the device.

- [Final comparison and staffing case](docs/RESULTS.md)
- [Seven-part business analysis pack](docs/Analyst_Pack.md)
- [Method, limits and reproducibility](docs/METHOD.md)
- [Feature dictionary](docs/DATA_DICTIONARY.md)
- [Frozen validation decision](docs/freeze.json)
- [Original build specification](docs/plans/2026-12-18-fraud-desk-v2.md)

## Exploring the desk

- Review capacity and Model comparison share a daily limit through the URL. The score floor only applies to LightGBM scenarios. Recovery is hypothetical and defaults to zero. Compare two staffing levels with the same cost and score requirement.
- In Alert queue, J and K move through cards. Enter opens the selected example. F flags it and C clears it. Analyst mode requires a decision before revealing the outcome. Only the first attempt counts during a visit. The score compares your decision and LightGBM’s original decision with the same synthetic label.
- In Fraud patterns, select an hour and category with the arrow keys and Enter to filter amount, distance and weekday. The separate training summary is unchanged.
- The model replay uses daily rank prefixes. With reduced motion, Play shows the final rank. The manual rank control remains available. Pipeline uses an illustrative first payment. Method explains the freeze and retains the downloads.

See [progress and numeric checks](docs/PROGRESS.md), the [step reviews](docs/screens/) and the [final screenshots](docs/screens/final/). Run `node build/test/screens.js 9` after the site build to refresh the full light and dark screenshot matrix and axe checks.

## Analyst practice · 0.4.2

The queue draws up to 75 validation payments per decision and outcome, without replacement, then shuffles them with the same seed (42). The daily review budget is fixed at 100. Below the cut means ranks 101–300. Changing capacity in the other views does not change practice decisions.

| Validation outcome | Eligible | Sampled |
| --- | ---: | ---: |
| Caught fraud | 9,200 | 75 |
| False alarm | 0 | 0 |
| Missed fraud | 6,091 | 75 |
| Correctly cleared | 12,309 | 75 |

The 225 cases include 150 frauds and 75 legitimate payments. No flagged validation payment was legitimate at this cut. Always flagging scores 150 out of 225. The sample overrepresents fraud and cannot measure analyst ability. Model comparison uses the entire held-out quarter.

## Build from a clean checkout

Use Linux, Python 3.12, Node 24, make, libgomp and Chromium dependencies. Run in a fresh virtual environment. Install dependencies with make setup. If Chromium is already installed, use pip install -r requirements.txt and npm ci, then set CHROME to its executable for browser tests.

| Command | Result |
| --- | --- |
| make site | Rebuild HTML offline from the five included summaries after setup. |
| make test | Run Python tests, browser flows, responsive checks and axe scans. |
| make sample | Generate development data and rebuild the site with validation results. This replaces the working site summaries. |
| make practice | Refresh validation examples from the trusted, completed published run under data/full. Requires the original private artifacts. |
| make full | Rebuild the complete study, run checks, write the full site and regenerate the BA pack. Allow substantial CPU time and disk space. |

Use a separate copy for sample experiments. Private data and fitted models live under data/ and are excluded from the archive and Git. Use fresh directories for changed inputs. Do not reuse partial outputs from a different revision. An interrupted generation requires a fresh destination. Completed model decisions are read from the local freeze record.

Only the static site directory is deployed, to Vercel from this repository. Private runs and data/ are never published. GitHub Actions runs the test suite on every push.

Code is MIT licensed. Original written material is CC BY 4.0. See NOTICE.md for third-party credits.
