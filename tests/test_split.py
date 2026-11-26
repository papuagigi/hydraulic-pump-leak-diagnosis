"""R3 no leakage: a group of consecutive cycles, a setting unit, or a four-value setting combination never
appears in two of train / validation / test."""
import unittest

import pandas as pd

from helpers import ROOT

SPLIT = ROOT / "splits"
SETTING = ["cooler", "valve", "pump", "accumulator"]


class SplitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.t = pd.read_csv(SPLIT / "split_assignment.csv")

    def test_every_cycle_is_assigned_once(self):
        self.assertEqual(len(self.t), 2205)
        self.assertEqual(self.t.cycle_id.tolist(), list(range(1, 2206)))
        self.assertEqual(set(self.t.split), {"train", "val", "test"})

    def test_split_sizes_and_class_counts(self):
        expected = {"train": [1008, 287, 287], "val": [101, 103, 102], "test": [112, 102, 103]}
        for s, counts in expected.items():
            got = self.t[self.t.split == s].pump.value_counts().reindex([0, 1, 2]).tolist()
            self.assertEqual(got, counts, s)

    def test_no_group_spans_two_splits(self):
        self.assertEqual(int(self.t.groupby("group_id").split.nunique().max()), 1)

    def test_no_setting_unit_spans_two_splits(self):
        self.assertEqual(int(self.t.groupby("unit_id").split.nunique().max()), 1)

    def test_setting_combinations_do_not_overlap_between_splits(self):
        combos = {s: set(map(tuple, g[SETTING].drop_duplicates().to_numpy())) for s, g in self.t.groupby("split")}
        self.assertFalse(combos["train"] & combos["test"])
        self.assertFalse(combos["train"] & combos["val"])
        self.assertFalse(combos["val"] & combos["test"])

    def test_cycle_id_lists_match_the_assignment(self):
        for s in ("train", "val", "test"):
            ids = [int(x) for x in (SPLIT / f"{s}_cycle_ids.txt").read_text().split()]
            self.assertEqual(ids, self.t[self.t.split == s].cycle_id.tolist(), s)


if __name__ == "__main__":
    unittest.main()
