"""R2 input limited to the two waveforms, R4 fair comparison: the three CNNs share one trunk and head,
and their sizes match the report (output shapes, parameter counts)."""
import inspect
import unittest

import torch

import helpers  # noqa: F401  (adds src/ to the import path)


class ModelStructureTest(unittest.TestCase):
    def setUp(self):
        from models import LeakCNN, count_params
        self.LeakCNN, self.count = LeakCNN, count_params
        self.p, self.f = torch.zeros(2, 1, 6000), torch.zeros(2, 1, 600)   # batch of 2 cycles

    def test_each_condition_outputs_three_class_scores(self):
        for s in ("P", "F", "PF"):
            m = self.LeakCNN(s).eval()
            out = m(self.p if "P" in s else None, self.f if "F" in s else None)
            self.assertEqual(tuple(out.shape), (2, 3), s)

    def test_parameter_counts_match_the_report(self):
        for s, n in {"P": 75411, "F": 75315, "PF": 88387}.items():
            self.assertEqual(self.count(self.LeakCNN(s)), n, s)

    def test_both_stems_end_on_the_same_10hz_grid(self):
        m = self.LeakCNN("PF").eval()
        self.assertEqual(tuple(m.p_stem(self.p).shape), (2, 32, 600))   # 100 Hz -> MaxPool 10 -> 600 steps
        self.assertEqual(tuple(m.f_stem(self.f).shape), (2, 32, 600))
        self.assertEqual(tuple(m.embed(self.p, self.f).shape), (2, 128))

    def test_conditions_share_the_same_trunk_and_head(self):
        def trunk_shapes(m):   # every trunk layer except the first convolution, whose input channels differ
            return [tuple(p.shape) for n, p in m.trunks[0].named_parameters() if not n.startswith("net.0.0")]
        a, b, c = (self.LeakCNN(s) for s in ("P", "F", "PF"))
        self.assertEqual(trunk_shapes(a), trunk_shapes(b))
        self.assertEqual(trunk_shapes(a), trunk_shapes(c))
        for m in (a, b, c):
            self.assertEqual(tuple(m.head[1].weight.shape), (3, 128))

    def test_model_input_is_limited_to_the_two_waveforms(self):
        self.assertEqual(list(inspect.signature(self.LeakCNN.forward).parameters), ["self", "p", "f"])

    def test_late_fusion_variant_used_in_the_validation_experiment(self):
        m = self.LeakCNN("PF", fusion="late").eval()
        self.assertEqual(tuple(m(self.p, self.f).shape), (2, 3))
        self.assertEqual(m.head[1].in_features, 256)


if __name__ == "__main__":
    unittest.main()
