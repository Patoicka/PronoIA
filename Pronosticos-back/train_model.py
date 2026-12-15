"""Entrenamiento y backtest cronológico de los mercados publicados."""

import json
import hashlib
from importlib.metadata import version
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.metrics import accuracy_score, brier_score_loss, log_loss
from sklearn.calibration import calibration_curve
from sklearn.linear_model import LogisticRegression

from feature_contract import FEATURE_COLS
from model_adapter import FeatureSubsetModel

PROCESSED = Path("data/processed")
TARGETS = {"1x2": "target_1x2", "over25": "target_o25", "under35": "target_u35", "btts": "target_btts"}


def make_model(multiclass: bool):
    return xgb.XGBClassifier(
        objective="multi:softprob" if multiclass else "binary:logistic",
        num_class=3 if multiclass else None,
        n_estimators=200, learning_rate=0.01, max_depth=4,
        subsample=0.8, colsample_bytree=0.8,
        random_state=42, verbosity=0,
    )


def evaluate(y_true, probabilities, multiclass: bool) -> dict:
    predicted = np.argmax(probabilities, axis=1) if multiclass else (probabilities[:, 1] >= 0.5).astype(int)
    report = {
        "n": int(len(y_true)),
        "accuracy": float(accuracy_score(y_true, predicted)),
        "log_loss": float(log_loss(y_true, probabilities, labels=[0, 1, 2] if multiclass else [0, 1])),
        "brier": float(np.mean(np.sum((probabilities - np.eye(3)[y_true]) ** 2, axis=1)))
        if multiclass else float(brier_score_loss(y_true, probabilities[:, 1])),
    }
    if not multiclass:
        observed, forecast = calibration_curve(y_true, probabilities[:, 1], n_bins=10, strategy="uniform")
        report["calibration"] = [
            {"forecast": float(p), "observed": float(o)} for p, o in zip(forecast, observed)
        ]
    return report


def train_all():
    path = PROCESSED / "model_features_v3.csv"
    if not path.exists():
        raise FileNotFoundError(f"Falta {path}. Ejecuta etl.py y feature_engineering.py.")
    raw = pd.read_csv(path)
    raw["target_u35"] = (raw["home_score"] + raw["away_score"] <= 3).astype(int)
    df = raw.dropna(subset=FEATURE_COLS + list(TARGETS.values()) + ["date"])
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["date", "id"]).reset_index(drop=True)
    if len(df) < 1000:
        raise ValueError("Se requieren al menos 1000 partidos válidos para evaluar el modelo.")
    dates = np.sort(df["date"].unique())
    if len(dates) < 10:
        raise ValueError("No hay suficientes fechas distintas para un backtest temporal.")
    boundaries = [dates[int(len(dates) * fraction)] for fraction in (0.5, 0.6, 0.7, 0.8)]
    report = {
        "rows": len(df), "dropped_rows": len(raw) - len(df),
        "date_from": str(df.date.min()), "date_to": str(df.date.max()),
        "dependencies": {name: version(name) for name in ("pandas", "numpy", "scikit-learn", "xgboost")},
        "markets": {},
    }
    manifest_path = PROCESSED / "source_manifest.json"
    if manifest_path.exists():
        report["source_manifest"] = json.loads(manifest_path.read_text(encoding="utf-8"))
    X = df[FEATURE_COLS]
    models_dir = PROCESSED / "models"
    models_dir.mkdir(parents=True, exist_ok=True)
    for name, target in TARGETS.items():
        multiclass = name == "1x2"
        linear_columns = ["elo_diff"] if multiclass else ["home_gs_avg", "away_gs_avg", "home_gc_avg", "away_gc_avg"]
        folds = []
        for start, end in zip(boundaries[:-1], boundaries[1:]):
            train = df.date < start
            test = (df.date >= start) & (df.date < end)
            if not train.any() or not test.any():
                continue
            model = make_model(multiclass)
            model.fit(X.loc[train], df.loc[train, target])
            linear_fold = LogisticRegression(max_iter=1000)
            linear_fold.fit(X.loc[train, linear_columns], df.loc[train, target])
            folds.append({
                "from": str(start), "to": str(end),
                "xgboost": evaluate(df.loc[test, target].to_numpy(dtype=int), model.predict_proba(X.loc[test]), multiclass),
                "simple": evaluate(df.loc[test, target].to_numpy(dtype=int), linear_fold.predict_proba(X.loc[test, linear_columns]), multiclass),
            })
        xgb_loss = sum(fold["xgboost"]["log_loss"] * fold["xgboost"]["n"] for fold in folds)
        simple_loss = sum(fold["simple"]["log_loss"] * fold["simple"]["n"] for fold in folds)
        selected = "simple" if simple_loss < xgb_loss else "xgboost"
        holdout = df.date >= boundaries[-1]
        development = ~holdout
        model = make_model(multiclass)
        model.fit(X.loc[development], df.loc[development, target])
        y_holdout = df.loc[holdout, target].to_numpy(dtype=int)
        xgb_probabilities = model.predict_proba(X.loc[holdout])
        xgb_metrics = evaluate(y_holdout, xgb_probabilities, multiclass)
        base_rates = np.bincount(df.loc[development, target].to_numpy(dtype=int), minlength=3 if multiclass else 2)
        base_rates = base_rates / base_rates.sum()
        baseline_probs = np.tile(base_rates, (int(holdout.sum()), 1))
        frequency_metrics = evaluate(y_holdout, baseline_probs, multiclass)
        linear = LogisticRegression(max_iter=1000)
        linear.fit(X.loc[development, linear_columns], df.loc[development, target])
        simple_probabilities = linear.predict_proba(X.loc[holdout, linear_columns])
        simple_metrics = evaluate(y_holdout, simple_probabilities, multiclass)
        probabilities = simple_probabilities if selected == "simple" else xgb_probabilities
        final = dict(simple_metrics if selected == "simple" else xgb_metrics)
        final.update({"from": str(boundaries[-1]), "frequency_baseline": frequency_metrics,
                      "xgboost_candidate": xgb_metrics, "simple_candidate": simple_metrics})
        if "competition_id" in df and "season" in df:
            holdout_frame = df.loc[holdout, ["competition_id", "season", target]].reset_index(drop=True)
            grouped = {}
            for (competition, season), indices in holdout_frame.groupby(["competition_id", "season"]).indices.items():
                if len(indices) >= 20:
                    grouped[f"{competition}/{season}"] = evaluate(
                        holdout_frame.iloc[indices][target].to_numpy(dtype=int),
                        probabilities[indices], multiclass,
                    )
            final["by_competition_season"] = grouped
        report["markets"][name] = {"walk_forward": folds, "selected": selected, "holdout": final}
        if name != "btts":
            if selected == "simple":
                linear.fit(X[linear_columns], df[target])
                deployed = FeatureSubsetModel(linear, linear_columns)
            else:
                model.fit(X, df[target])
                deployed = model
            joblib.dump(deployed, models_dir / f"model_{name}.pkl")
    fingerprint = hashlib.sha256(
        path.read_bytes() + Path(__file__).read_bytes() +
        Path("feature_contract.py").read_bytes() + Path("feature_engineering.py").read_bytes()
    ).hexdigest()[:12]
    report["model_version"] = f"{df.date.max().date()}-{fingerprint}"
    report["model_files"] = {
        name: hashlib.sha256((models_dir / f"model_{name}.pkl").read_bytes()).hexdigest()
        for name in ("1x2", "over25", "under35")
    }
    (models_dir / "evaluation.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({
        "model_version": report["model_version"], "rows": report["rows"],
        "holdout": {name: {"selected": item["selected"], **{
            key: item["holdout"][key] for key in ("n", "accuracy", "log_loss", "brier")
        }} for name, item in report["markets"].items()},
        "report": str(models_dir / "evaluation.json"),
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    train_all()
