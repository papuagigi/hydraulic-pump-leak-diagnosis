"""Matplotlib style shared by all figures (validated reference palette, Korean font)."""
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

# Categorical slots 1-3 (validated all-pairs, light mode). Text never wears series colour.
BLUE, ORANGE, AQUA, YELLOW = "#2a78d6", "#eb6834", "#1baf7a", "#eda100"
CLASS_COLORS = [BLUE, ORANGE, AQUA]           # normal, weak, severe
SENSOR_COLORS = {"P": BLUE, "F": ORANGE, "PF": AQUA}
INK, INK2, MUTED = "#0b0b0b", "#52514e", "#898781"
GRID, AXIS, SURFACE = "#e1e0d9", "#c3c2b7", "#fcfcfb"
SPLIT_COLORS = {"train": "#e1e0d9", "val": "#cde2fb", "test": "#fbd9ca"}


def apply():
    plt.rcParams.update({
        "font.family": "Apple SD Gothic Neo",
        "axes.unicode_minus": False,
        "figure.facecolor": "white",
        "axes.facecolor": SURFACE,
        "axes.edgecolor": AXIS,
        "axes.labelcolor": INK2,
        "axes.titlecolor": INK,
        "axes.grid": True,
        "grid.color": GRID,
        "grid.linewidth": 0.6,
        "xtick.color": MUTED,
        "ytick.color": MUTED,
        "xtick.labelcolor": INK2,
        "ytick.labelcolor": INK2,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "lines.linewidth": 1.3,
        "legend.frameon": False,
        "font.size": 9.5,
        "axes.titlesize": 10.5,
        "axes.titleweight": "bold",
        "savefig.dpi": 200,
        "savefig.bbox": "tight",
    })
