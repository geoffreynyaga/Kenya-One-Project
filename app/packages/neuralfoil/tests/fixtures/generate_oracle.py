"""Generate self-contained NeuralFoil v0.4.3 ``small`` scalar test fixtures.

Adapted from upstream NeuralFoil v0.4.3 (https://github.com/peterdsharpe/NeuralFoil,
commit 8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c, MIT License):
- tests/fixtures/generate.py & tests/fixtures/golden.npz
- tests/inference/test_invariants.py
- tests/inference/test_robustness.py
- tests/inference/test_entry_points.py
- tests/inference/test_encode_decode.py

Run offline with Python having ``neuralfoil==0.4.3`` and ``aerosandbox`` installed:
    python tests/fixtures/generate_oracle.py [path/to/upstream/tests/fixtures/golden.npz]
"""

from __future__ import annotations

from importlib.metadata import version
import json
from pathlib import Path
import sys

import aerosandbox as asb
import neuralfoil as nf
import numpy as np

assert version("neuralfoil") == "0.4.3", f"Expected neuralfoil 0.4.3, got {version('neuralfoil')}"

UPSTREAM_REPO = "https://github.com/peterdsharpe/NeuralFoil"
UPSTREAM_TAG = "v0.4.3"
UPSTREAM_COMMIT = "8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c"
MODEL_SIZE = "small"

OUT_PATH = Path(__file__).parent / "upstream-v0.4.3-small.json"

CAMBERED_KULFAN = {
    "upper_weights": [0.20, 0.25, 0.20, 0.27, 0.20, 0.25, 0.20, 0.20],
    "lower_weights": [-0.10, -0.05, -0.10, 0.00, 0.05, 0.05, 0.10, 0.10],
    "leading_edge_weight": 0.15,
    "TE_thickness": 0.002,
}

SYMMETRIC_WEIGHTS = [0.15, 0.20, 0.15, 0.20, 0.15, 0.20, 0.15, 0.15]

# Same 10 cases as upstream tests/fixtures/generate.py
GOLDEN_CASES = [
    (
        "cambered_typical",
        CAMBERED_KULFAN["upper_weights"]
        + CAMBERED_KULFAN["lower_weights"]
        + [0.15, 0.002, 5.0, 1e6, 0.3, 9.0, 1.0, 1.0],
    ),
    (
        "low_re_low_ncrit_neg_alpha",
        CAMBERED_KULFAN["upper_weights"]
        + CAMBERED_KULFAN["lower_weights"]
        + [0.15, 0.002, -5.0, 5e4, 0.0, 4.0, 1.0, 1.0],
    ),
    (
        "symmetric_zero_alpha",
        SYMMETRIC_WEIGHTS
        + [-w for w in SYMMETRIC_WEIGHTS]
        + [0.0, 0.002, 0.0, 1e6, 0.5, 9.0, 1.0, 1.0],
    ),
    (
        "symmetric_high_alpha_forced_upper_trip",
        SYMMETRIC_WEIGHTS
        + [-w for w in SYMMETRIC_WEIGHTS]
        + [0.0, 0.002, 12.0, 1e7, 0.65, 9.0, 0.3, 1.0],
    ),
    (
        "thick_blunt",
        [0.45] * 8 + [-0.40] * 8 + [0.40, 0.010, 2.0, 3e5, 0.2, 9.0, 1.0, 1.0],
    ),
    (
        "very_thin_high_ncrit_neg_alpha",
        [0.05] * 8 + [-0.05] * 8 + [0.0, 0.001, -15.0, 2e6, 0.4, 14.0, 1.0, 1.0],
    ),
    (
        "reflexed_camber_transitional_re",
        CAMBERED_KULFAN["upper_weights"]
        + [-0.10, -0.05, 0.00, 0.05, 0.10, 0.10, -0.05, -0.10]
        + [0.10, 0.002, 8.0, 8e4, 0.1, 9.0, 1.0, 1.0],
    ),
    (
        "ood_post_stall_90deg",
        CAMBERED_KULFAN["upper_weights"]
        + CAMBERED_KULFAN["lower_weights"]
        + [0.15, 0.002, 90.0, 1e6, 0.6, 9.0, 1.0, 1.0],
    ),
    (
        "ood_reversed_flow_low_re",
        CAMBERED_KULFAN["upper_weights"]
        + CAMBERED_KULFAN["lower_weights"]
        + [0.15, 0.002, -180.0, 1e3, 0.0, 9.0, 1.0, 1.0],
    ),
    (
        "very_high_re_forced_le_trips",
        CAMBERED_KULFAN["upper_weights"]
        + CAMBERED_KULFAN["lower_weights"]
        + [0.15, 0.002, 3.0, 1e9, 0.7, 9.0, 0.05, 0.05],
    ),
]


def scalar_dict(aero: dict) -> dict[str, float]:
    return {
        "cl": float(aero["CL"]),
        "cd": float(aero["CD"]),
        "cm": float(aero["CM"]),
        "confidence": float(aero["analysis_confidence"]),
        "upperTransition": float(aero["transition"]["upper"]),
        "lowerTransition": float(aero["transition"]["lower"]),
    }


def split_nose_to_te(airfoil: asb.Airfoil) -> dict[str, list[float]]:
    upper = airfoil.upper_coordinates()[::-1]
    lower = airfoil.lower_coordinates()
    assert np.allclose(upper[0], lower[0], atol=1e-12), f"Nose mismatch for {airfoil.name}"
    return {
        "upperX": [float(v) for v in upper[:, 0]],
        "upperY": [float(v) for v in upper[:, 1]],
        "lowerX": [float(v) for v in lower[:, 0]],
        "lowerY": [float(v) for v in lower[:, 1]],
    }


def rejoin_loop(coords: dict[str, list[float]]) -> np.ndarray:
    upper = np.column_stack([coords["upperX"], coords["upperY"]])[::-1]
    lower = np.column_stack([coords["lowerX"], coords["lowerY"]])[1:]
    return np.concatenate([upper, lower], axis=0)


def eval_coords(
    coords: dict[str, list[float]],
    *,
    alpha: float,
    Re: float,
    mach: float = 0.0,
    n_crit: float = 9.0,
    xtr_upper: float = 1.0,
    xtr_lower: float = 1.0,
) -> dict[str, float]:
    aero = nf.get_aero_from_coordinates(
        rejoin_loop(coords),
        alpha=alpha,
        Re=Re,
        mach=mach,
        n_crit=n_crit,
        xtr_upper=xtr_upper,
        xtr_lower=xtr_lower,
        model_size=MODEL_SIZE,
        include_boundary_layer=False,
    )
    return scalar_dict(aero)


def main() -> None:
    golden_npz = None
    if len(sys.argv) > 1:
        golden_npz = dict(np.load(sys.argv[1]))

    # 1. Golden fixture cases (10 cases from tests/fixtures/generate.py)
    golden_records = []
    for idx, (label, row) in enumerate(GOLDEN_CASES):
        kp = {
            "upper_weights": np.array(row[0:8]),
            "lower_weights": np.array(row[8:16]),
            "leading_edge_weight": float(row[16]),
            "TE_thickness": float(row[17]),
        }
        cond = {
            "alphaDeg": float(row[18]),
            "reynolds": float(row[19]),
            "mach": float(row[20]),
            "nCrit": float(row[21]),
            "xtrUpper": float(row[22]),
            "xtrLower": float(row[23]),
        }
        kulfan_aero = scalar_dict(
            nf.get_aero_from_kulfan_parameters(
                kp,
                alpha=cond["alphaDeg"],
                Re=cond["reynolds"],
                mach=cond["mach"],
                n_crit=cond["nCrit"],
                xtr_upper=cond["xtrUpper"],
                xtr_lower=cond["xtrLower"],
                model_size=MODEL_SIZE,
                include_boundary_layer=False,
            )
        )
        if golden_npz is not None:
            assert np.allclose(golden_npz["inputs"][idx], row, rtol=0, atol=1e-15)
            assert np.isclose(kulfan_aero["cl"], float(golden_npz["outputs/small/CL"][idx]), rtol=1e-12, atol=1e-12)
            assert np.isclose(kulfan_aero["cd"], float(golden_npz["outputs/small/CD"][idx]), rtol=1e-12, atol=1e-12)
            assert np.isclose(kulfan_aero["cm"], float(golden_npz["outputs/small/CM"][idx]), rtol=1e-12, atol=1e-12)
            assert np.isclose(
                kulfan_aero["confidence"],
                float(golden_npz["outputs/small/analysis_confidence"][idx]),
                rtol=1e-12,
                atol=1e-12,
            )
            assert np.isclose(
                kulfan_aero["upperTransition"],
                float(golden_npz["outputs/small/transition.upper"][idx]),
                rtol=1e-12,
                atol=1e-12,
            )
            assert np.isclose(
                kulfan_aero["lowerTransition"],
                float(golden_npz["outputs/small/transition.lower"][idx]),
                rtol=1e-12,
                atol=1e-12,
            )

        coords_200 = split_nose_to_te(asb.KulfanAirfoil(**kp).to_airfoil(n_coordinates_per_side=200))
        coord_aero = eval_coords(
            coords_200,
            alpha=cond["alphaDeg"],
            Re=cond["reynolds"],
            mach=cond["mach"],
            n_crit=cond["nCrit"],
            xtr_upper=cond["xtrUpper"],
            xtr_lower=cond["xtrLower"],
        )
        golden_records.append(
            {
                "label": label,
                "kulfan": {
                    "upperWeights": row[0:8],
                    "lowerWeights": row[8:16],
                    "leadingEdgeWeight": float(row[16]),
                    "teThickness": float(row[17]),
                },
                "condition": cond,
                "kulfanOracle": kulfan_aero,
                "coordinates200Oracle": coord_aero,
            }
        )

    # 2. Compact self-contained airfoils used across upstream inference tests
    # Repanel dense NACA / Selig airfoils to 60 pts/side to keep fixture compact;
    # keep e387 (61 pts), atr72sm (79 pts), clarky (121 pts) at native resolution.
    airfoil_specs = {
        "naca4412": asb.Airfoil("naca4412").repanel(60),
        "naca0012": asb.Airfoil("naca0012").repanel(60),
        "naca2412": asb.Airfoil("naca2412").repanel(60),
        "s1223": asb.Airfoil("s1223").repanel(60),
        "e387": asb.Airfoil("e387"),
        "clarky": asb.Airfoil("clarky"),
        "atr72sm": asb.Airfoil("atr72sm"),
    }
    airfoils = {name: split_nose_to_te(af) for name, af in airfoil_specs.items()}

    # Kulfan parameters for e387 (for upstream test_leading_edge_can_lie_between_two_points)
    e387_kp = asb.KulfanAirfoil("e387").kulfan_parameters
    e387_kulfan = {
        "upperWeights": [float(v) for v in e387_kp["upper_weights"]],
        "lowerWeights": [float(v) for v in e387_kp["lower_weights"]],
        "leadingEdgeWeight": float(e387_kp["leading_edge_weight"]),
        "teThickness": float(e387_kp["TE_thickness"]),
    }

    # 3. Oracle checks for geometry & robustness tests
    airfoil_oracles = {
        name: eval_coords(coords, alpha=4.0, Re=2e6, mach=0.4)
        for name, coords in airfoils.items()
    }

    # Scaled & rotated naca4412 (test_every_entry_point_passes_on_every_condition)
    naca4412_drawn_coords = {
        "upperX": [float(2 * (x * np.cos(np.deg2rad(-3)) - y * np.sin(np.deg2rad(-3)))) for x, y in zip(airfoils["naca4412"]["upperX"], airfoils["naca4412"]["upperY"])],
        "upperY": [float(2 * (x * np.sin(np.deg2rad(-3)) + y * np.cos(np.deg2rad(-3)))) for x, y in zip(airfoils["naca4412"]["upperX"], airfoils["naca4412"]["upperY"])],
        "lowerX": [float(2 * (x * np.cos(np.deg2rad(-3)) - y * np.sin(np.deg2rad(-3)))) for x, y in zip(airfoils["naca4412"]["lowerX"], airfoils["naca4412"]["lowerY"])],
        "lowerY": [float(2 * (x * np.sin(np.deg2rad(-3)) + y * np.cos(np.deg2rad(-3)))) for x, y in zip(airfoils["naca4412"]["lowerX"], airfoils["naca4412"]["lowerY"])],
    }
    drawn_oracle = eval_coords(
        naca4412_drawn_coords,
        alpha=4.0,
        Re=2e6,
        mach=0.5,
        n_crit=5.0,
        xtr_upper=0.3,
        xtr_lower=0.2,
    )

    # Kulfan roundtrip (test_points_from_kulfan_parameters_give_them_back)
    roundtrip_kp = {
        "upper_weights": np.linspace(0.3, 0.2, 8),
        "lower_weights": np.linspace(-0.1, 0.05, 8),
        "leading_edge_weight": 0.1,
        "TE_thickness": 0.002,
    }
    roundtrip_oracle = scalar_dict(
        nf.get_aero_from_kulfan_parameters(
            roundtrip_kp,
            alpha=4.0,
            Re=2e6,
            mach=0.3,
            model_size=MODEL_SIZE,
            include_boundary_layer=False,
        )
    )

    # Non-standard Kulfan exponent N1=1.0 (test_kulfan_airfoil_with_other_exponents)
    n1_coords = split_nose_to_te(
        asb.KulfanAirfoil(
            upper_weights=np.array(CAMBERED_KULFAN["upper_weights"]),
            lower_weights=np.array(CAMBERED_KULFAN["lower_weights"]),
            leading_edge_weight=CAMBERED_KULFAN["leading_edge_weight"],
            TE_thickness=CAMBERED_KULFAN["TE_thickness"],
            N1=1.0,
        ).to_airfoil(n_coordinates_per_side=100)
    )
    n1_oracle = eval_coords(n1_coords, alpha=4.0, Re=2e6)

    # Sharp-corner leading edge (test_leading_edge_at_a_corner, n_lower >= 12 for TS fit)
    corner_oracles = {}
    for n_lower in (12, 20):
        x_up = np.linspace(0, 1, 30)
        y_up = 0.4 * x_up * (1 - x_up)
        x_lo = np.linspace(0, 1, n_lower)
        y_lo = np.zeros_like(x_lo)
        corner_coords = {
            "upperX": [float(v) for v in x_up],
            "upperY": [float(v) for v in y_up],
            "lowerX": [float(v) for v in x_lo],
            "lowerY": [float(v) for v in y_lo],
        }
        corner_oracles[str(n_lower)] = eval_coords(corner_coords, alpha=4.0, Re=2e6)

    # OOD grid (test_always_returns_an_answer)
    cambered_coords_100 = split_nose_to_te(
        asb.KulfanAirfoil(
            upper_weights=np.array(CAMBERED_KULFAN["upper_weights"]),
            lower_weights=np.array(CAMBERED_KULFAN["lower_weights"]),
            leading_edge_weight=CAMBERED_KULFAN["leading_edge_weight"],
            TE_thickness=CAMBERED_KULFAN["TE_thickness"],
        ).to_airfoil(n_coordinates_per_side=100)
    )
    ood_grid = []
    for alpha in (-180.0, -90.0, 90.0, 180.0):
        for Re in (1e2, 1e10):
            ood_grid.append(
                {
                    "alphaDeg": alpha,
                    "reynolds": Re,
                    "mach": 1.2,
                    "oracle": eval_coords(cambered_coords_100, alpha=alpha, Re=Re, mach=1.2),
                }
            )

    # Mach confidence sweep (test_encode_decode & test_robustness)
    mach_sweep = []
    for mach in (0.0, 0.5, 0.7, 0.8, 0.93, 1.2, 2.0, 3.0):
        mach_sweep.append(
            {
                "mach": mach,
                "oracle": eval_coords(cambered_coords_100, alpha=3.0, Re=1e6, mach=mach),
            }
        )

    # Boundary flow conditions (mach=0, nCrit=0, xtr in {0, 1})
    boundary_conditions = [
        {"label": "zero_mach_zero_ncrit", "alphaDeg": 3.0, "reynolds": 1e6, "mach": 0.0, "nCrit": 0.0, "xtrUpper": 1.0, "xtrLower": 1.0},
        {"label": "forced_le_trips_zero", "alphaDeg": 3.0, "reynolds": 1e6, "mach": 0.2, "nCrit": 9.0, "xtrUpper": 0.0, "xtrLower": 0.0},
        {"label": "mixed_extreme_trips", "alphaDeg": 3.0, "reynolds": 1e6, "mach": 0.2, "nCrit": 9.0, "xtrUpper": 0.0, "xtrLower": 1.0},
    ]
    for bc in boundary_conditions:
        bc["oracle"] = eval_coords(
            cambered_coords_100,
            alpha=bc["alphaDeg"],
            Re=bc["reynolds"],
            mach=bc["mach"],
            n_crit=bc["nCrit"],
            xtr_upper=bc["xtrUpper"],
            xtr_lower=bc["xtrLower"],
        )

    # Crossed trailing edge (TE_thickness = -0.001) to verify constrained closed-TE fit projection
    crossed_te_coords = split_nose_to_te(
        asb.KulfanAirfoil(
            upper_weights=np.array(CAMBERED_KULFAN["upper_weights"]),
            lower_weights=np.array(CAMBERED_KULFAN["lower_weights"]),
            leading_edge_weight=CAMBERED_KULFAN["leading_edge_weight"],
            TE_thickness=-0.001,
        ).to_airfoil(n_coordinates_per_side=150)
    )
    crossed_te_oracle = eval_coords(crossed_te_coords, alpha=3.0, Re=1e6, mach=0.0)

    # Repaneled airfoils matching upstream test_fit_matches_aerosandbox (adapted min 10 -> 12 for TS)
    repanel_cases = {}
    for name in ("naca4412", "e387", "s1223", "naca0012"):
        native_af = asb.Airfoil(name)
        native_oracle = scalar_dict(
            nf.get_aero_from_coordinates(
                native_af.coordinates,
                alpha=4.0,
                Re=2e6,
                mach=0.0,
                model_size=MODEL_SIZE,
                include_boundary_layer=False,
            )
        )
        panels = {}
        for n_pts in (12, 30):
            rp_coords = split_nose_to_te(native_af.repanel(n_pts))
            panels[str(n_pts)] = {
                "coords": rp_coords,
                "oracle": eval_coords(rp_coords, alpha=4.0, Re=2e6, mach=0.0),
            }
        repanel_cases[name] = {
            "nativeOracle": native_oracle,
            "panels": panels,
        }

    payload = {
        "meta": {
            "upstreamRepo": UPSTREAM_REPO,
            "upstreamTag": UPSTREAM_TAG,
            "upstreamCommit": UPSTREAM_COMMIT,
            "modelSize": MODEL_SIZE,
            "license": "MIT (Copyright (c) 2023 Peter Sharpe)",
        },
        "goldenCases": golden_records,
        "airfoils": airfoils,
        "e387Kulfan": e387_kulfan,
        "airfoilOracles": airfoil_oracles,
        "drawnNaca4412Oracle": drawn_oracle,
        "kulfanRoundtripOracle": roundtrip_oracle,
        "nonStandardN1Oracle": n1_oracle,
        "cornerOracles": corner_oracles,
        "oodGrid": ood_grid,
        "machSweep": mach_sweep,
        "boundaryConditions": boundary_conditions,
        "crossedTeOracle": crossed_te_oracle,
        "repanelCases": repanel_cases,
    }

    OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
