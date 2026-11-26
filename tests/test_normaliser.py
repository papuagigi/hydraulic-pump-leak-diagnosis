"""R3 no leakage: normalisation statistics come from training cycles only."""
import unittest

import numpy as np

from helpers import needs_data


class NormaliserTest(unittest.TestCase):
    def test_timestep_mode_uses_the_training_statistics_only(self):
        from data import Normaliser
        rng = np.random.default_rng(0)
        train = rng.normal(5.0, 2.0, size=(200, 50)).astype(np.float32)
        shifted = train[:10] + 100.0               # another split must keep its offset after the transform
        nz = Normaliser("timestep").fit("X", train)
        z = nz.transform("X", train)
        np.testing.assert_allclose(z.mean(0), 0.0, atol=1e-5)
        np.testing.assert_allclose(z.std(0), 1.0, atol=1e-4)
        np.testing.assert_allclose(nz.transform("X", shifted) - z[:10], np.broadcast_to(100.0 / train.std(0), (10, 50)),
                                   rtol=1e-4)

    def test_scalar_mode_keeps_the_shape_of_the_waveform(self):
        from data import Normaliser
        x = np.tile(np.linspace(0.0, 1.0, 30, dtype=np.float32), (20, 1))
        z = Normaliser("scalar").fit("X", x).transform("X", x)
        self.assertTrue((np.diff(z[0]) > 0).all())   # one mean/std per sensor: the ramp stays a ramp


@needs_data
class PreparedTensorsTest(unittest.TestCase):
    def test_prepared_statistics_come_from_training_rows(self):
        import torch
        from data import get_arrays, split_indices
        from train import Prepared
        P, F, _, tab = get_arrays()
        tr = split_indices(tab)["train"]
        prep = Prepared("timestep", torch.device("cpu"))
        np.testing.assert_allclose(prep.norm_stats["P"][0], P[tr].mean(0), rtol=1e-5)
        np.testing.assert_allclose(prep.norm_stats["F"][0], F[tr].mean(0), rtol=1e-5)


if __name__ == "__main__":
    unittest.main()
