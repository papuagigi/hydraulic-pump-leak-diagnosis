"""R1 data integrity: the official files line up row by row, have the documented size, no missing values,
and the documented class counts."""
import unittest

import numpy as np

from helpers import ROOT, needs_data, needs_raw


@needs_data
class ProcessedDataTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from common import load_processed
        cls.d = load_processed()

    def test_shapes_and_row_alignment(self):
        self.assertEqual(self.d["ps1"].shape, (2205, 6000))      # 60 s x 100 Hz
        self.assertEqual(self.d["fs1"].shape, (2205, 600))       # 60 s x 10 Hz
        self.assertEqual(self.d["profile"].shape, (2205, 5))
        np.testing.assert_array_equal(self.d["cycle_id"], np.arange(1, 2206))

    def test_no_missing_or_infinite_values(self):
        for k in ("ps1", "fs1"):
            self.assertTrue(np.isfinite(self.d[k]).all(), k)

    def test_class_counts_match_the_dataset_documentation(self):
        counts = np.bincount(self.d["profile"][:, 2].astype(int), minlength=3)
        self.assertEqual(counts.tolist(), [1221, 492, 492])     # normal, weak, severe

    def test_values_are_physically_possible(self):
        self.assertGreater(float(self.d["ps1"].min()), 0.0)        # pressure in bar
        self.assertGreaterEqual(float(self.d["fs1"].min()), 0.0)   # flow in L/min


@needs_raw
class RawFileTest(unittest.TestCase):
    def test_each_file_has_one_row_per_cycle(self):
        for name in ("PS1.txt", "FS1.txt", "profile.txt"):
            with open(ROOT / "data" / "raw" / "extracted" / name, "rb") as f:
                self.assertEqual(sum(1 for _ in f), 2205, name)


if __name__ == "__main__":
    unittest.main()
