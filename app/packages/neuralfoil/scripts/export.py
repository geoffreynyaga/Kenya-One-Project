"""Rebuild the small scalar model from the NeuralFoil 0.4.3 wheel."""
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path

import neuralfoil
import numpy as np
from neuralfoil.main import _load_model

# Source matches the tagged repository at 8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c.
source = Path(neuralfoil.__file__).parent / "models" / "nn-small.npz"
if version("neuralfoil") != "0.4.3" or sha256(source.read_bytes()).hexdigest() != (
    "4fa7903238ba9b08752f34e03626c72bf36eacd9f3d8205d23aabb54728e6c0d"
):
    raise RuntimeError("Expected the NeuralFoil 0.4.3 small model")

# Use the upstream scalar projection. Only the wide boundary-layer output is omitted.
model = _load_model("small")
arrays = []
for matrix, bias in [
    model.paired_input, *model.folded_layers[1:-1], model.paired_scalar_output
]:
    arrays.extend([matrix, bias])
for key in [
    "confidence_mean_inputs_scaled",
    "confidence_input_whitener_scaled",
    "confidence_distance_offset",
]:
    arrays.append(model.distribution[key])

binary = b"NF043S01" + b"".join(np.asarray(a, dtype="<f8").tobytes() for a in arrays)
target = Path(__file__).resolve().parents[1] / "small-0.4.3.bin"
target.write_bytes(binary)
print(sha256(binary).hexdigest(), target.name)
