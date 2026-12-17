"""Compare the frozen champion on labeled flow exports without fitting it."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from src.data.inference_prep import load_inference_bundle, normalize_columns, prepare_with_report
from src.models.train import load_champion_model

# CICFlowMeter abbreviations used by the CSE-CIC-IDS2018 exports.
ALIASES = {
    "Tot Fwd Pkts": "Total Fwd Packets",
    "TotLen Fwd Pkts": "Fwd Packets Length Total",
    "Flow Byts/s": "Flow Bytes/s",
    "Bwd Pkts/s": "Bwd Packets/s",
    "Flow Pkts/s": "Flow Packets/s",
    "Bwd IAT Tot": "Bwd IAT Total",
    "Fwd Header Len": "Fwd Header Length",
    "Bwd Header Len": "Bwd Header Length",
    "Pkt Len Var": "Packet Length Variance",
    "Init Fwd Win Byts": "Init Fwd Win Bytes",
    "Init Bwd Win Byts": "Init Bwd Win Bytes",
    "Fwd Act Data Pkts": "Fwd Act Data Packets",
}
for direction in ("Fwd", "Bwd", ""):
    prefix = direction + " " if direction else ""
    for statistic in ("Min", "Max", "Mean"):
        ALIASES[f"{prefix}Pkt Len {statistic}"] = f"{prefix}Packet Length {statistic}"
for flag in ("FIN", "RST", "PSH", "ACK", "URG"):
    ALIASES[f"{flag} Flag Cnt"] = f"{flag} Flag Count"


def ratio(numerator, denominator):
    return float(numerator / denominator) if denominator else None


def evaluate(path, model, features, bundle, benign_index):
    confusion = Counter()
    skipped = 0
    repairs = 0
    missing = []
    for raw in pd.read_csv(path, chunksize=25000, low_memory=False, encoding_errors="replace"):
        raw = raw.rename(columns=lambda column: ALIASES.get(column.strip(), column.strip()))
        labels = raw["Label"].astype("string").str.strip()
        valid = labels.notna() & labels.ne("") & labels.str.casefold().ne("label")
        skipped += int((~valid).sum())
        if not valid.any():
            continue
        frame = normalize_columns(raw.loc[valid], features)
        inputs, report = prepare_with_report(frame, bundle, already_normalized=True, allow_missing=True)
        missing = report["imputed_columns"]
        repairs += report["n_filled_cells"]
        predictions = model.predict(inputs) != benign_index
        for label, predicted in zip(labels.loc[valid], predictions, strict=True):
            confusion[str(label), bool(predicted)] += 1
    per_label = {}
    tn = fp = fn = tp = 0
    for label in sorted({key[0] for key in confusion}):
        negative, positive = confusion[label, False], confusion[label, True]
        if label.casefold() == "benign":
            tn += negative
            fp += positive
        else:
            fn += negative
            tp += positive
        per_label[label] = {"rows": negative + positive, "flagged": positive, "flag_rate": ratio(positive, negative + positive)}
    attack_f1 = ratio(2 * tp, 2 * tp + fp + fn)
    benign_f1 = ratio(2 * tn, 2 * tn + fp + fn)
    macro_f1 = (attack_f1 + benign_f1) / 2 if attack_f1 is not None and benign_f1 is not None else None
    with path.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    return {
        "file": path.name, "sha256": digest, "rows": tn + fp + fn + tp,
        "skipped_rows": skipped, "missing_features": missing, "filled_cells": repairs,
        "tn": tn, "fp": fp, "fn": fn, "tp": tp,
        "attack_recall": ratio(tp, tp + fn), "false_positive_rate": ratio(fp, fp + tn),
        "precision": ratio(tp, tp + fp), "accuracy": ratio(tp + tn, tp + tn + fp + fn),
        "binary_macro_f1": macro_f1,
        "per_label": per_label,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", nargs="+", type=Path)
    args = parser.parse_args()
    model, features, metadata = load_champion_model(ROOT / "models")
    bundle = load_inference_bundle(ROOT / "models/champion_preprocessor.json")
    results = [evaluate(path, model, features, bundle, metadata["class_mapping"]["BENIGN"]) for path in args.csv]
    print(json.dumps({"model": metadata["model_name"], "features": len(features), "results": results}, indent=2))


if __name__ == "__main__":
    main()
