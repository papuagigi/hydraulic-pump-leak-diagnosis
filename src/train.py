"""Train one CNN configuration with one seed on the fixed split. Model selection uses validation macro-F1 only.

The test split is never touched here unless `predict_splits` contains "test"; only run_final.py does that,
after the configuration has been frozen.
"""
from __future__ import annotations

import copy
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import set_seed  # noqa: E402
from data import Normaliser, get_arrays, split_indices  # noqa: E402
from metrics import evaluate  # noqa: E402
from models import LeakCNN, count_params  # noqa: E402

DEFAULT_CFG = {
    "sensors": "PF",        # "P", "F", or "PF"
    "fusion": "mid",        # only used when sensors == "PF"
    "norm": "scalar",       # "scalar" or "timestep"
    "epochs": 60,
    "batch_size": 64,
    "lr": 1e-3,
    "weight_decay": 1e-4,
    "dropout": 0.3,
    "class_weight": True,   # inverse-frequency CE weights from the training split
    "aug_noise": 0.0,       # Gaussian noise std in normalised units (train only)
    "aug_scale": 0.0,       # random per-cycle amplitude scale +/- (train only)
}


def get_device() -> torch.device:
    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


class Prepared:
    """Normalised tensors for all splits, built once per (sensors, norm)."""

    def __init__(self, norm: str, device: torch.device):
        P, F, y, tab = get_arrays()
        self.tab, self.y_np = tab, y
        self.idx = split_indices(tab)
        tr = self.idx["train"]
        nz = Normaliser(norm).fit("P", P[tr]).fit("F", F[tr])
        self.norm_mode = norm
        self.norm_stats = {k: (np.asarray(v[0], dtype=np.float32), np.asarray(v[1], dtype=np.float32))
                           for k, v in nz.stats.items()}
        self.P = torch.from_numpy(nz.transform("P", P)).unsqueeze(1).to(device)
        self.F = torch.from_numpy(nz.transform("F", F)).unsqueeze(1).to(device)
        self.y = torch.from_numpy(y).to(device)
        self.device = device


def _inputs(model: LeakCNN, prep: Prepared, idx):
    p = prep.P[idx] if model.p_stem is not None else None
    f = prep.F[idx] if model.f_stem is not None else None
    return p, f


@torch.no_grad()
def predict(model: LeakCNN, prep: Prepared, idx: np.ndarray, bs: int = 256):
    model.eval()
    logits = []
    for i in range(0, len(idx), bs):
        b = torch.as_tensor(idx[i:i + bs], device=prep.device)
        logits.append(model(*_inputs(model, prep, b)).float().cpu())
    logits = torch.cat(logits)
    return logits


def train_one(cfg: dict, seed: int, prep: Prepared, predict_splits=("val",), ckpt_path: Path | None = None,
              verbose: bool = False) -> dict:
    cfg = {**DEFAULT_CFG, **cfg}
    set_seed(seed)
    dev = prep.device
    model = LeakCNN(cfg["sensors"], cfg["fusion"], dropout=cfg["dropout"]).to(dev)
    tr, va = prep.idx["train"], prep.idx["val"]
    y_tr = prep.y_np[tr]
    if cfg["class_weight"]:
        cnt = np.bincount(y_tr, minlength=3).astype(np.float32)
        w = torch.tensor(cnt.sum() / (3 * cnt), device=dev)
    else:
        w = None
    crit = nn.CrossEntropyLoss(weight=w)
    crit_eval = nn.CrossEntropyLoss()  # unweighted, for reporting
    opt = torch.optim.AdamW(model.parameters(), lr=cfg["lr"], weight_decay=cfg["weight_decay"])
    steps_per_epoch = int(np.ceil(len(tr) / cfg["batch_size"]))
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=cfg["lr"], total_steps=cfg["epochs"] * steps_per_epoch,
                                                pct_start=0.2)
    g = torch.Generator().manual_seed(seed)
    hist, best, best_key = [], None, (-1.0, 0.0)
    t0 = time.time()
    for ep in range(1, cfg["epochs"] + 1):
        model.train()
        perm = tr[torch.randperm(len(tr), generator=g).numpy()]
        for i in range(0, len(perm), cfg["batch_size"]):
            b = torch.as_tensor(perm[i:i + cfg["batch_size"]], device=dev)
            p, f = _inputs(model, prep, b)
            if cfg["aug_noise"] > 0 or cfg["aug_scale"] > 0:
                p, f = _augment(p, cfg), _augment(f, cfg)
            loss = crit(model(p, f), prep.y[b])
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            sched.step()
        # epoch-end evaluation (eval mode) on train and val
        lt = predict(model, prep, tr)
        lv = predict(model, prep, va)
        yt, yv = torch.as_tensor(prep.y_np[tr]), torch.as_tensor(prep.y_np[va])
        rec = {"epoch": ep,
               "train_loss": float(crit_eval(lt, yt)), "val_loss": float(crit_eval(lv, yv)),
               "train_macro_f1": evaluate(prep.y_np[tr], lt.argmax(1).numpy())["macro_f1"],
               "val_macro_f1": evaluate(prep.y_np[va], lv.argmax(1).numpy())["macro_f1"]}
        hist.append(rec)
        key = (rec["val_macro_f1"], -rec["val_loss"])
        if key > best_key:
            best_key, best = key, {"epoch": ep, "state": copy.deepcopy(model.state_dict())}
        if verbose and (ep % 10 == 0 or ep == 1):
            print(f"  ep{ep:3d} tl={rec['train_loss']:.3f} vl={rec['val_loss']:.3f} "
                  f"tF1={rec['train_macro_f1']:.3f} vF1={rec['val_macro_f1']:.3f}")
    model.load_state_dict(best["state"])
    out = {"cfg": cfg, "seed": seed, "best_epoch": best["epoch"], "history": hist,
           "n_params": count_params(model), "train_time_s": time.time() - t0, "preds": {}}
    for sp in predict_splits:
        idx = prep.idx[sp]
        lg = predict(model, prep, idx)
        prob = torch.softmax(lg, 1).numpy()
        out["preds"][sp] = {"cycle_id": prep.tab["cycle_id"].to_numpy()[idx], "y_true": prep.y_np[idx],
                            "prob": prob, "y_pred": prob.argmax(1)}
        out[f"{sp}_metrics"] = evaluate(prep.y_np[idx], prob.argmax(1))
    if ckpt_path is not None:
        ckpt_path.parent.mkdir(parents=True, exist_ok=True)
        torch.save({"state_dict": best["state"], "cfg": cfg, "seed": seed, "best_epoch": best["epoch"],
                    "norm_mode": prep.norm_mode,
                    "norm_stats": {k: (torch.from_numpy(np.atleast_1d(m)), torch.from_numpy(np.atleast_1d(sd)))
                                   for k, (m, sd) in prep.norm_stats.items()}}, ckpt_path)
    return out


def _augment(x, cfg):
    if x is None:
        return None
    if cfg["aug_scale"] > 0:
        s = 1 + cfg["aug_scale"] * (2 * torch.rand(x.shape[0], 1, 1, device=x.device) - 1)
        x = x * s
    if cfg["aug_noise"] > 0:
        x = x + cfg["aug_noise"] * torch.randn_like(x)
    return x


if __name__ == "__main__":
    # smoke test: one short run per sensor condition
    dev = get_device()
    prep = Prepared("scalar", dev)
    for s in ["P", "F", "PF"]:
        r = train_one({"sensors": s, "epochs": 3}, 0, prep, verbose=True)
        print(s, "params", r["n_params"], "best_ep", r["best_epoch"], "val F1", round(r["val_metrics"]["macro_f1"], 3),
              "time", round(r["train_time_s"], 1), "s")
