"""1D-CNN models for pressure-only, flow-only, and pressure+flow leakage diagnosis.

All three conditions share the same trunk and head. They differ only in which sensor stems feed the trunk.

  Pressure stem : (B,1,6000) @100 Hz --Conv k=11--> (B,16,6000) --MaxPool 10--> (B,16,600) --Conv k=5--> (B,32,600)
  Flow stem     : (B,1, 600) @ 10 Hz --Conv k=5 --> (B,16, 600) --------------------------> --Conv k=5--> (B,32,600)
  mid fusion    : concat stems on the channel axis at the common 10 Hz grid -> (B,64,600)
  late fusion   : each stem gets its own trunk; pooled vectors are concatenated -> (B,256)
  Trunk         : [Conv k=5 ->64, BN, ReLU, MaxPool2] (300) -> [Conv k=5 ->64, BN, ReLU, MaxPool2] (150)
                  -> [Conv k=5 ->128, BN, ReLU] (150) -> global average pool (128)
  Head          : Dropout -> Linear(128 or 256 -> 3)
"""
from __future__ import annotations

import torch
import torch.nn as nn


def conv_bn(cin: int, cout: int, k: int) -> nn.Sequential:
    return nn.Sequential(nn.Conv1d(cin, cout, k, padding=k // 2, bias=False), nn.BatchNorm1d(cout), nn.ReLU(inplace=True))


class PressureStem(nn.Module):
    def __init__(self, c: int = 32):
        super().__init__()
        self.net = nn.Sequential(conv_bn(1, c // 2, 11), nn.MaxPool1d(10), conv_bn(c // 2, c, 5))

    def forward(self, x):  # (B,1,6000) -> (B,c,600)
        return self.net(x)


class FlowStem(nn.Module):
    def __init__(self, c: int = 32):
        super().__init__()
        self.net = nn.Sequential(conv_bn(1, c // 2, 5), conv_bn(c // 2, c, 5))

    def forward(self, x):  # (B,1,600) -> (B,c,600)
        return self.net(x)


class Trunk(nn.Module):
    def __init__(self, cin: int, width: int = 64, out: int = 128):
        super().__init__()
        self.net = nn.Sequential(conv_bn(cin, width, 5), nn.MaxPool1d(2),
                                 conv_bn(width, width, 5), nn.MaxPool1d(2),
                                 conv_bn(width, out, 5))
        self.out_dim = out

    def forward(self, x):  # (B,cin,600) -> (B,out)
        return self.net(x).mean(-1)


class LeakCNN(nn.Module):
    def __init__(self, sensors: str = "PF", fusion: str = "mid", stem_c: int = 32, width: int = 64,
                 out: int = 128, dropout: float = 0.3, n_classes: int = 3):
        super().__init__()
        assert sensors in ("P", "F", "PF") and fusion in ("mid", "late")
        self.sensors, self.fusion = sensors, fusion
        self.p_stem = PressureStem(stem_c) if "P" in sensors else None
        self.f_stem = FlowStem(stem_c) if "F" in sensors else None
        n = len(sensors)
        if fusion == "mid" or n == 1:
            self.trunks = nn.ModuleList([Trunk(stem_c * n, width, out)])
            head_in = out
        else:
            self.trunks = nn.ModuleList([Trunk(stem_c, width, out) for _ in range(n)])
            head_in = out * n
        self.head = nn.Sequential(nn.Dropout(dropout), nn.Linear(head_in, n_classes))

    def stems(self, p=None, f=None):
        feats = []
        if self.p_stem is not None:
            feats.append(self.p_stem(p))
        if self.f_stem is not None:
            feats.append(self.f_stem(f))
        return feats

    def embed(self, p=None, f=None):
        feats = self.stems(p, f)
        if len(self.trunks) == 1:
            return self.trunks[0](torch.cat(feats, dim=1))
        return torch.cat([t(x) for t, x in zip(self.trunks, feats)], dim=1)

    def forward(self, p=None, f=None):
        return self.head(self.embed(p, f))


def count_params(m: nn.Module) -> int:
    return sum(p.numel() for p in m.parameters() if p.requires_grad)
