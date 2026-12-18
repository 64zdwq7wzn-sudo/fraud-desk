# 04 · Data quality

Run e19f8570eee4 ingested 21,647,010 synthetic events. The pipeline retained 21,647,010 and rejected 0. The independent audit counts unique transaction IDs by their first hexadecimal character. Development tests inject invalid records even when the simulation is clean.

| Check in processing order | Action | Owner |
|---|---|---|
| Missing chunks, unreadable CSV or unexpected card reuse | Halt the run and inspect generator output | Data engineer |
| Missing key, impossible time or UTC mismatch | Reject row | Data engineer |
| Non-positive amount or non-binary label | Reject row | Analyst |
| Missing or invalid coordinates, missing merchant or category | Reject row | Analyst |
| Identical duplicate or conflicting valid ID | Retain one identical record. Halt on conflicts. | Data engineer |
| Duplicate global keys or inconsistent stage totals | Block release and reconcile the batch | Reviewer |

The first failing row rule owns the rejection count. This version does not enforce a merchant-category allowlist. The source is the pinned simulator.

