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

    def test_headline_numbers_of_the_report(self):
        self.assertAlmostEqual(self.summary["CNN_P"]["macro_f1_mean"], 0.876, places=3)
        self.assertEqual(self.summary["CNN_PF"]["macro_f1_mean"], 1.0)
        self.assertAlmostEqual(self.summary["CNN_P"]["normal_FA_mean"], 3.2)     # false alarms out of 112 normal cycles
        self.assertEqual(self.summary["CNN_P"]["weak_missed_mean"], 0.0)         # weak leaks called normal out of 102

    def test_weak_leak_f1_matches_the_saved_analysis(self):
        w = read_json(FIN / "weak_leak_test.json")
        for m, expected in (("CNN_P", 0.829), ("CNN_F", 0.990), ("CNN_PF", 1.0)):
            f1 = float(np.mean([x["f1"][1] for x in self.runs(m)]))
            self.assertAlmostEqual(f1, w[f"{m}_weak_f1"]["point"], places=9, msg=m)
            self.assertAlmostEqual(f1, expected, places=3, msg=m)


if __name__ == "__main__":
    unittest.main()
