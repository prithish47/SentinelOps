# SentinelOps

**An explainable network intrusion detection console, from flow data to incident triage.**

SentinelOps scores network flows with an XGBoost model and shows what influenced each detection with SHAP. The React console brings together traffic replay, an incident workbench, batch analysis, and the model's experiment and promotion history.

[Quick start](#quick-start) · [Try the console](#try-the-console) · [Model evaluation](#model-evaluation) · [Training and drift](#training-and-drift) · [Demo walkthrough](DEMO.md)

![SentinelOps overview showing replay throughput, recent detections, inference latency, and an incident table](docs/security-overview.png)

<details>
<summary>See the investigation workbench and mobile dashboard</summary>

![Investigation workbench showing an incident queue and feature contributions for the selected detection](docs/investigation-workbench.png)

<img src="docs/mobile-overview.png" width="390" alt="Mobile dashboard with traffic chart, incident list, detection timeline, and system health">

</details>

## Try the console

| View | What you can do |
| --- | --- |
| **Overview** | Follow replay throughput and detections, check model health and p95 batch scoring time, and filter incidents. |
| **Incidents** | Prioritize detections by severity and inspect model confidence and SHAP feature contributions. |
| **Simulator** | Schedule malformed requests and labeled DDoS, DoS, port-scan, or brute-force events over a synthetic traffic timeline. |
| **Traffic** | Start or pause a recorded traffic scenario, adjust the replay rate, and compare predictions with dataset labels. |
| **Analyze file** | Upload flow records or load the bundled sample. Review schema coverage, predictions, and explanations. |
| **Models** | Review experiment runs, champion promotion decisions, per-class metrics, and the latest exported drift result. |

The console scores recorded CIC-IDS2017 flows as they replay. Replay addresses are display metadata. The dashboard runs locally with a bundled model, so you can explore it without access to the training dataset.

The simulator runs in the browser and sends no scenario traffic. Its suspicious-event counts come from the scenario labels. Use **Score representative fixture** to check a separate labeled flow through the model API.

## Quick start

Use **Python 3.12** and **Node.js 22.12 or newer**, or run the stack with Docker Compose.

```bash
git clone https://github.com/prithish47/SentinelOps.git
cd SentinelOps
docker compose up --build
```

Open the [console](http://localhost:5173) or the [interactive API docs](http://localhost:8000/docs).

<details>
<summary>Run without Docker</summary>

From the repository root, start the API in a virtual environment. On Windows PowerShell, activate it with `.venv\Scripts\Activate.ps1`.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-api.txt
python -m uvicorn api.main:app --port 8000
```

In a second terminal, start the frontend.

```bash
cd frontend
npm ci
npm run dev
```

</details>

## How it works

```mermaid
flowchart LR
    A["CIC-IDS2017 flow records"] --> B["DVC preparation and preprocessing"]
    B --> C["Train candidates and log runs to MLflow"]
    C --> D["Promotion gate checks macro F1 and false-negative rates"]
    D --> E["Versioned champion and preprocessing bundle"]
    E --> F["FastAPI inference and SHAP"]
    F --> G["React security console"]
    B --> H["Reference distribution for drift checks"]
    H --> G
```

- **Inference** accepts raw flow features. The API normalizes column names, applies the saved preprocessing bundle, and returns the predicted class, confidence, and SHAP explanation.
- **Batch analysis** accepts CSV, TSV, JSON, JSONL, and Parquet. The response shows feature coverage and any imputation, and rejects uploads that are missing too many required features.
- **Model governance** compares challengers with the current champion on macro F1 and attack-class false-negative rates. The dashboard reads exported lifecycle state from the repo.

| API | Purpose |
| --- | --- |
| `GET /health`, `GET /model-info` | Readiness, model version, and feature contract |
| `POST /predict`, `POST /analyze` | Single flow prediction and batch analysis |
| `GET /schema/template.csv` | Download the required feature headers |
| `GET /samples/demo-traffic.csv` | Download the bundled analysis sample |
| `GET /stream/live` | Stream model predictions for replay flows |
| `GET /mlops/state`, `GET /mlops/drift` | Read experiment, promotion, and drift state |

## Model evaluation

See the [validation report](docs/validation-report.md) for simulator comparisons and the independent CIC-IDS2018 assessment.

The committed champion is **`xgb_baseline`**, an XGBoost classifier with **47 features**. These figures come from **446,362 CIC-IDS2017 flows** in the repository's stratified random test split.

| Metric | Result |
| --- | ---: |
| Macro F1 across eight classes | **0.9308** |
| Accuracy | 99.89% |
| Mean per-class attack FNR | 2.95% |
| Infiltration recall | 6 of 7 flows |

About 85% of the test flows are benign, which makes macro F1 and per-class results more informative for triage than accuracy alone. Infiltration has only seven examples, and a random split gives limited evidence about performance on a different network. See the [full evaluation](metrics/xgb_baseline_metrics.json) and [promotion history](reports/governance_log.jsonl).

## Training and drift

Install the full dependencies in the virtual environment for DVC, MLflow, and Evidently.

```bash
python -m pip install -r requirements.txt
dvc dag
python scripts/check_drift.py --batch samples/live_traffic_stream.csv --no-save
```

The repository includes a reference distribution for drift checks. To reproduce training, place the eight CIC-IDS2017 Parquet files listed in [params.yaml](params.yaml) under `datasets/CIC-IDS2017-paraquet/`, or fetch them from a configured DVC remote. Then run `dvc repro` from the repository root.

GitHub Actions checks the API, serving contract, and frontend. The separate [drift workflow](.github/workflows/drift-retrain.yml) evaluates sample or supplied batches against the reference. Its optional retraining job requires a configured data remote and repository settings. Drift measures a shift in input distributions, which is a reason to investigate model performance.

## Development

```bash
python -m pytest -q
python scripts/check_serving_contract.py
python scripts/smoke_api.py
npm --prefix frontend run lint
npm --prefix frontend run build
```

| Directory | Contents |
| --- | --- |
| [frontend/](frontend/) | React console and local development configuration |
| [api/](api/) | FastAPI service, upload analysis, and replay stream |
| [src/](src/) and [scripts/](scripts/) | Data preparation, training, evaluation, and monitoring |
| [models/](models/) and [reports/](reports/) | Serving artifacts and exported lifecycle evidence |
| [samples/](samples/) | Bundled network flow fixtures |

For split hosting, set `VITE_API_BASE_URL` when building the frontend and include the frontend origin in `SENTINELOPS_CORS_ORIGINS` on the API. The [Render blueprint](render.yaml) configures both services. See the [demo runbook](DEMO.md) for a short walkthrough.

Dataset source: [Canadian Institute for Cybersecurity, CIC-IDS2017](https://www.unb.ca/cic/datasets/ids-2017.html).
