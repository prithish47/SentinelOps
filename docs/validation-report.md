# SentinelOps validation report

**Keep the current champion for the CIC-IDS2017 demo. Train and validate a challenger before relying on detection in a different network.** The champion passed all 16 serving checks and all 34 API smoke checks. The external evaluation exposed large recall drops even after all 47 feature columns matched.

## Model comparison

An alert is any predicted class other than `BENIGN`. Attack recall is the share of labeled attacks flagged. False-positive rate is the share of labeled benign flows flagged. These are binary detection metrics and do not measure correct attack subtype classification.

| Evaluation | Scored flows | Attack recall | False-positive rate |
| --- | ---: | ---: | ---: |
| CIC-IDS2017 saved random test split | 446,362 | 99.96% | 0.12% |
| Bundled live replay | 6,000 | 100.00% | 0.14% |
| Bundled mixed replay | 6,000 | 99.97% | 0.27% |
| CSE-CIC-IDS2018 February 16, first 120,000 records | 120,000 | 76.52% | 3.01% |
| CSE-CIC-IDS2018 March 1, full capture export | 331,100 | 25.14% | 6.09% |

On February 16, the champion flagged **3 of 28,067 Hulk flows** and **91,434 of 91,434 SlowHTTPTest flows**. The prefix contains only 499 benign flows, so its false-positive rate is less informative than the full March capture's. On March 1, the champion flagged **23,394 of 93,063 infiltration flows** and incorrectly flagged **14,493 of 238,037 benign flows**.

The bundled replay results describe behavior on CIC-IDS2017 fixtures. Independence from model selection or training was not established for those fixtures. The saved 2017 baseline is from a random split. The frozen model was scored on the two external CSVs using the saved scaler and fill values. Column aliases matched all 47 required fields in both external exports. March 1 had 25 skipped blank-label or header rows and 5,838 feature cells filled from training medians. Matching column names does not establish identical feature semantics across capture versions.

## Simulation comparison

Each run was 60 seconds with 24 nominal background events per second. These are simulator-generated labels and event counters. They test the schedule and telemetry, and are excluded from model accuracy calculations.

| Profile | Interval | Burst starts | Separate malformed requests | Labeled suspicious events | Peak events/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| DDoS | 4 s | 15 | 1 | 9,001 | 387 |
| DDoS | 8 s | 7 | 8 | 4,418 | 387 |
| DDoS | 20 s | 3 | 3 | 1,443 | 387 |
| DoS | 8 s | 7 | 8 | 1,968 | 187 |
| Port scan | 8 s | 7 | 8 | 596 | 75 |
| Brute force | 8 s | 7 | 8 | 400 | 59 |

The normal total was 1,452 events in each run. Malformed events are suppressed on ticks occupied by a burst. A burst starting at the last tick counts as a start and contributes only the events inside the run window. The JSON records all 12 combinations tested.

## Retraining decision

1. Use **CSE-CIC-IDS2018** flow exports as the first adaptation candidate. Their feature names can be aligned to the current contract. Check units, capture artifacts, repeated records, and label definitions before merging data. Add Hulk, infiltration, and varied benign periods.
2. Set aside capture days or sessions for validation and final testing. Reserve the February 16 and March 1 captures as regression benchmarks and exclude them from training, including the remainder of the February export. Because this report informed the retraining decision, use a separate untouched capture for final acceptance.
3. Use **CIC-DDoS2019** as a candidate for a held-out DDoS robustness check. **UNSW-NB15** has a different feature contract and taxonomy. Use it for a separate baseline or extract shared features from the available captures before comparison. Verify terms and provenance before incorporating any mirror.
4. Compare the frozen champion and challenger on the same held-out groups. Report attack recall by subtype, false positives per 1,000 benign flows, and performance on CIC-IDS2017 to catch regressions. Set alert thresholds on validation data and choose promotion gates before reviewing the final holdout. Keep the current champion until the challenger meets those gates.

No retraining or model promotion was performed in this evaluation.

## Reproduce

Download the two CICFlowMeter CSV exports from the [CSE-CIC-IDS2018 mirror](https://huggingface.co/datasets/c01dsnap/CIC-IDS2018/tree/main). The capture is described by the [Canadian Institute for Cybersecurity](https://www.unb.ca/cic/datasets/ids-2018.html). Extract the February prefix with `head -n 120001` so the header and 120,000 data records are retained. Input hashes, confusion counts, coverage, and per-label results are in the [model results JSON](../reports/model-transfer-evaluation.json).

```bash
python scripts/evaluate_transfer.py samples/live_traffic_stream.csv samples/demo_traffic_mixed.csv \
  /path/to/Friday-16-02-2018-prefix-120000.csv /path/to/Thursday-01-03-2018.csv
node scripts/compare_simulation.mjs
python scripts/check_serving_contract.py
python scripts/smoke_api.py
```

See the [simulator results JSON](../reports/simulation-comparison.json) and the [saved CIC-IDS2017 evaluation](../metrics/xgb_baseline_metrics.json).
