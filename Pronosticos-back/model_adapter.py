"""Adapta un modelo simple al contrato de variables completo del servicio."""

import numpy as np
import pandas as pd

from feature_contract import FEATURE_COLS


class FeatureSubsetModel:
    def __init__(self, estimator, columns: list[str]):
        self.estimator = estimator
        self.columns = columns

    def predict_proba(self, features):
        if hasattr(features, "loc"):
            selected = features.loc[:, self.columns]
        else:
            selected = pd.DataFrame(
                np.asarray(features)[:, [FEATURE_COLS.index(name) for name in self.columns]],
                columns=self.columns,
            )
        return self.estimator.predict_proba(selected)
