"""Regenerate the cross-language cases with Node 24+ and neuralfoil==0.4.3."""
import json
import subprocess
from importlib.metadata import version
from pathlib import Path

import neuralfoil as nf
import numpy as np

assert version("neuralfoil") == "0.4.3"
here = Path(__file__).resolve().parent
out = []
for name in ("0012", "2412", "4412", "23012", "23112"):
    # Use the app's closed-edge geometry, not the Python library's NACA defaults.
    code = f"""
      import {{ nacaSection }} from '../../domain/naca.ts';
      console.log(JSON.stringify(nacaSection('{name}').coordinates));
    """
    c = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", code], cwd=here))
    xy = np.array([c["upper" + axis][::-1] + c["lower" + axis][1:] for axis in "XY"]).T
    for re in (100000, 500000, 2000000):
        for mach in (0.05, 0.2):
            for alpha in (-6, 0, 4, 8, 12, 16):
                p = nf.get_aero_from_coordinates(xy, alpha, re, mach=mach, n_crit=9, model_size="small")
                out.append([name, re, mach, alpha, p["CL"], p["CD"], p["CM"],
                            p["analysis_confidence"], p["transition"]["upper"], p["transition"]["lower"]])
Path(__file__).with_suffix(".json").write_text("[\n" + ",\n".join(json.dumps(row) for row in out) + "\n]\n")
