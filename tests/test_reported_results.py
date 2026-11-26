"""R6 reported numbers: the figures in the report and README are recomputed from the saved per-cycle predictions."""
import json
import unittest

import numpy as np
import pandas as pd

from helpers import ROOT, needs_results

FIN = ROOT / "results" / "final"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


@needs_results
class ReportedNumbersTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        pr = pd.read_csv(FIN / "predictions_all.csv")
        cls.test = pr[pr.split == "test"]
        cls.summary = {d["model"]: d for d in read_json(FIN / "summary_test.json")}
        cls.criteria = read_json(FIN / "criteria_test.json")

    def runs(self, model):
        from metrics import evaluate
        g = self.test[self.test.model == model]
        return [evaluate(s.y_true.to_numpy(), s.y_pred.to_numpy()) for _, s in g.groupby("seed")]

    def test_summary_matches_the_saved_predictions(self):
        for m in ("CNN_P", "CNN_F", "CNN_PF", "RF_P", "LR_PF"):
            r, s = self.runs(m), self.summary[m]
            self.assertAlmostEqual(np.mean([x["macro_f1"] for x in r]), s["macro_f1_mean"], places=9, msg=m)
            self.assertAlmostEqual(np.mean([x["normal_false_alarm"][0] for x in r]), s["normal_FA_mean"], places=9, msg=m)
            self.assertAlmostEqual(np.mean([x["weak_missed_as_normal"][0] for x in r]), s["weak_missed_mean"], places=9, msg=m)

    def test_criteria_file_matches_the_saved_predictions(self):
        main, runs = self.criteria["main"], self.runs("CNN_PF")
        self.assertEqual(len(runs), main["n_runs"])
        self.assertAlmostEqual(np.mean([x["leak_detection_recall"] for x in runs]), main["leak_recall"]["mean"], places=9)
        self.assertAlmostEqual(np.mean([x["leak_detection_precision"] for x in runs]), main["leak_precision"]["mean"], places=9)
        for i, key in enumerate(("f1_normal", "f1_weak", "f1_severe")):
            self.assertAlmostEqual(np.mean([x["f1"][i] for x in runs]), main[key]["mean"], places=9, msg=key)

    def test_headline_numbers_of_the_report(self):
        c, m = self.criteria, self.criteria["main"]
        self.assertEqual(c["criteria"], {"leak_recall": 0.99, "leak_precision": 0.95,
                                         "f1_normal": 0.95, "f1_weak": 0.95, "f1_severe": 0.95})
        self.assertTrue(m["meets_all"])                        # every seed meets every criterion
        for key in c["criteria"]:
            self.assertEqual(m[key]["min"], 1.0, key)          # 1.000 in every seed
        self.assertEqual(m["missed_leaks"]["max"], 0)          # out of 205 leak cycles
        self.assertEqual(m["false_alarms"]["max"], 0)          # out of 112 normal cycles
        ref = c["reference"]
        self.assertAlmostEqual(ref["RF_PF"]["macro_f1"]["mean"], 0.991, places=3)
        self.assertTrue(ref["RF_PF"]["meets_all"] and ref["LR_PF"]["meets_all"])   # the baselines pass too


if __name__ == "__main__":
    unittest.main()
