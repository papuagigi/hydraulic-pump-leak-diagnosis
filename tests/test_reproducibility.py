"""R5 reproducibility: the same seed gives the same training result, and a saved checkpoint gives back the
saved test predictions. Runs on the CPU so the check does not depend on the MPS or CUDA driver."""
import unittest

import numpy as np
import pandas as pd
import torch

from helpers import ROOT, needs_data, needs_results

CPU = torch.device("cpu")


@needs_data
class SameSeedTest(unittest.TestCase):
    def test_same_seed_gives_identical_validation_predictions(self):
        from train import Prepared, train_one
        prep = Prepared("timestep", CPU)
        cfg = {"sensors": "F", "norm": "timestep", "epochs": 1}      # flow-only: the short, fast path
        a = train_one(cfg, 7, prep)["preds"]["val"]["prob"]
        b = train_one(cfg, 7, prep)["preds"]["val"]["prob"]
        np.testing.assert_array_equal(a, b)


@needs_data
@needs_results
class SavedCheckpointTest(unittest.TestCase):
    def test_checkpoint_gives_back_the_saved_test_predictions(self):
        from models import LeakCNN
        from train import Prepared, predict
        ck = torch.load(ROOT / "checkpoints" / "final" / "CNN_PF_seed0.pt", map_location=CPU, weights_only=False)
        prep = Prepared(ck["norm_mode"], CPU)
        np.testing.assert_allclose(ck["norm_stats"]["P"][0].numpy(), prep.norm_stats["P"][0], rtol=1e-6)
        cfg = ck["cfg"]
        model = LeakCNN(cfg["sensors"], cfg["fusion"], dropout=cfg["dropout"])
        model.load_state_dict(ck["state_dict"])
        idx = prep.idx["test"]
        prob = torch.softmax(predict(model, prep, idx), 1).numpy()
        saved = pd.read_csv(ROOT / "results" / "final" / "predictions_all.csv")
        saved = saved[(saved.model == "CNN_PF") & (saved.seed == 0) & (saved.split == "test")].set_index("cycle_id")
        cids = prep.tab["cycle_id"].to_numpy()[idx]
        np.testing.assert_array_equal(prob.argmax(1), saved.loc[cids, "y_pred"].to_numpy())
        saved_prob = saved.loc[cids, ["p0", "p1", "p2"]].to_numpy()   # computed on MPS when the results were made
        # CPU vs MPS float32 rounding: measured max |difference| 3.6e-7 (seeds 0-4). 1e-4 leaves room for
        # other hardware but still fails if a different model or normalisation produced the probabilities.
        np.testing.assert_allclose(prob, saved_prob, rtol=0, atol=1e-4)


if __name__ == "__main__":
    unittest.main()
