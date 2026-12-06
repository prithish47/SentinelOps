# SentinelOps demo walkthrough

Start the stack using the [README](README.md#quick-start). Open the [console](http://localhost:5173) and check that [API health](http://localhost:8000/health) reports `model_loaded: true`.

1. **Overview.** Let a few seconds of traffic replay. Point out the observed and flagged flow counts, then explain how the p95 batch timing includes inference and SHAP. Traffic is replayed from recorded feature rows and scored on arrival.
2. **Incidents.** Open a detection, inspect the class probabilities and top feature contributions, and apply a severity or status filter. The flow labels are from CIC-IDS2017. Addresses shown in replay are presentation metadata.
3. **Analyze file.** Choose **Use sample dataset**, then **Run scan**. Show the schema coverage, class breakdown, and per-flow explanations. If you upload your own export, the [schema template](http://localhost:8000/schema/template.csv) lists the expected fields.
4. **Models.** Show the champion and the promotion decisions. Explain how macro F1 and false-negative limits protect against selecting a challenger that does well on the majority class while missing minority attacks.

To compare the two bundled batches against the same drift reference, activate the full Python environment and run both commands.

```bash
python scripts/check_drift.py --batch samples/live_traffic_stream.csv --no-save
python scripts/check_drift.py --batch samples/demo_traffic_mixed.csv --no-save
```

Compare the share of drifted features and the verdict. The mixed batch is assembled with a higher proportion of attack examples. A drift verdict describes the inputs, so use labelled evaluation to measure whether detection performance changed.

For a hosted demo, open the API health endpoint before presenting so an idle instance has time to wake up.
