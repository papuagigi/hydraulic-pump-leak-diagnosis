"""Metric definitions: misses (FN), false alarms (FP) and severity confusion are counted correctly."""
import unittest

import numpy as np

import helpers  # noqa: F401  (adds src/ to the import path)


class EvaluateTest(unittest.TestCase):
    def test_counts_on_a_small_example(self):
        from metrics import evaluate
        y = np.array([0, 0, 0, 1, 1, 1, 2, 2, 2])      # 0 normal, 1 weak leak, 2 severe leak
        p = np.array([0, 1, 0, 1, 0, 2, 2, 1, 2])
        e = evaluate(y, p)
        self.assertEqual(e["normal_false_alarm"], [1, 3])                # FP: normal called a leak
        self.assertEqual(e["weak_missed_as_normal"], [1, 3])             # FN: weak leak called normal
        self.assertEqual(e["severe_missed_as_normal"], [0, 3])
        self.assertEqual(e["weak_detected_but_called_severe"], [1, 3])   # severity confusion, not FN
        self.assertEqual(e["severe_detected_but_called_weak"], [1, 3])
        self.assertAlmostEqual(e["leak_detection_recall"], 5 / 6)

    def test_perfect_prediction_has_macro_f1_one(self):
        from metrics import evaluate
        y = np.array([0, 1, 2, 2])
        self.assertEqual(evaluate(y, y)["macro_f1"], 1.0)


if __name__ == "__main__":
    unittest.main()
