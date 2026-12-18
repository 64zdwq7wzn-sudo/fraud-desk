# 07 · Review lifecycle

1. At UTC close, validate completeness and compute each payment’s historical inputs.
2. Rank and break ties by transaction key. If the day is short, queue every available item. Do not carry unused slots over.
3. An analyst inspects the amount, day rank and supporting evidence. Where evidence is ambiguous, refer the case to a second reviewer.
4. Record confirmed or cleared status with the decision time and reviewer. In the demo, reveal a pre-existing simulated label instead.
5. Review false positives, missed cases and changes in activity as a team. Retain mature feedback for a separately versioned training cycle.

The public interface implements retrospective inspection. It does not create cases, modify payments or update models.

In Analyst mode the visitor records a local practice decision before revealing the synthetic label. The visitor and LightGBM each earn a point for matching the revealed label. LightGBM predicts fraud for flagged payments and legitimate for those below the cut. The score resets on leaving the queue.
