# neuralfoil-ts

An independent TypeScript port of the **small scalar model** from [Peter Sharpe’s NeuralFoil 0.4.3](https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3). It predicts the 2D lift, profile drag, pitching moment, transition locations and model confidence of an airfoil from surface coordinates. The ESM package includes types, source and trained weights. It runs locally with no runtime dependencies or Python process.

```sh
npm install neuralfoil-ts
```

## Node example

Save this as `example.mjs` and run `node example.mjs` with Node 22 or newer.

```js
import { readFile } from "node:fs/promises";
import { loadSmall } from "neuralfoil-ts";

const file = new URL(import.meta.resolve("neuralfoil-ts/small.bin"));
const bytes = await readFile(file);
const forSection = loadSmall(Uint8Array.from(bytes).buffer);

// A synthetic symmetric section for this example. Both sides start at the nose.
const x = Array.from({ length: 121 }, (_, i) => (1 - Math.cos(Math.PI * i / 120)) / 2);
const y = x.map(t => 0.15 * Math.sqrt(t) * (1 - t));
const predict = forSection({
  upperX: x, upperY: y, lowerX: x, lowerY: y.map(v => -v),
});

for (const alphaDeg of [-4, 0, 4]) {
  const result = predict({
    alphaDeg, reynolds: 500_000, mach: 0.05,
    nCrit: 9, xtrUpper: 1, xtrLower: 1,
  });
  console.log(alphaDeg, result);
}
```

## Browser example with Vite

Replace the Node imports and loading code above with the following. Vite includes the binary as a local asset. For offline use, ship the asset with the app or include it in your offline cache.

```ts
import { loadSmall } from "neuralfoil-ts";
import url from "neuralfoil-ts/small.bin?url";

const response = await fetch(url);
if (!response.ok) throw new Error("Unable to load the NeuralFoil weights");
const forSection = loadSmall(await response.arrayBuffer());
```

## Inputs and outputs

Load the 200,560-byte model once. Call `forSection(coordinates)` once per shape to fit 18 Kulfan parameters. Reuse the returned function across flow conditions.

- `Coordinates` contains four arrays of finite numbers. Each surface needs at least 12 points from the shared leading edge to the trailing edge. Use a unit chord with the nose at the origin and the trailing edge at x = 1. A gap at the trailing edge is allowed.
- `Condition` requires all six fields. `alphaDeg` is measured against the coordinate x-axis. `reynolds` is positive and per unit coordinate length. `mach` and the transition amplification factor `nCrit` are nonnegative. Forced transition locations `xtrUpper` and `xtrLower` are chord fractions from 0 to 1. Set both to 1 for natural transition.
- `Prediction` contains `cl`, `cd`, `cm` about (0.25, 0), `upperTransition` and `lowerTransition` as chord fractions, and `confidence` from 0 to 1. The score flags unfamiliar or sensitive conditions. It does not give the probability of a correct answer.
- Loading, fitting and prediction throw on malformed inputs. This port rejects invalid trip locations and negative Ncrit, which Python clamps. It omits other network sizes, boundary-layer profiles, automatic differentiation and Python’s file readers.

## Accuracy and scope

[NeuralFoil’s documentation](https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3#valid-range) describes training coverage up to about ±40° and Mach 0.7, mostly at Reynolds numbers of 1,000 to 100 million. The package can return finite predictions outside this range, even when they are far off. Verify conditions near stall and avoid using section predictions alone to determine whole-wing stall speed.

The [upstream benchmark](https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3#speed) reports mean absolute errors against XFOIL of 0.008 in lift coefficient, 0.023 in log drag coefficient, 0.0015 in moment coefficient and 0.012 chord in transition location. It used 8,487 converged cases on 358 UIUC sections with the same fitted geometry in both models. Those sections informed final model selection. Wind-tunnel accuracy requires separate evidence.

## Verification and provenance

In the source checkout, run `npm test` and `npm run build` from this package after installing development dependencies. The Vitest suite adapts [upstream inference tests](https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3/tests/inference), including all ten small-model golden cases. It also checks the binary, reflection symmetry, coordinate transformations, resampling, transition and invalid inputs. Ostrich checks 180 additional conditions using its own NACA coordinates.

The TypeScript implementation and tests derive from NeuralFoil commit [8c6a6ed](https://github.com/peterdsharpe/NeuralFoil/tree/8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c). The exported model uses the original trained parameters with the upstream scalar projection. No retraining was performed. The MIT license and Peter Sharpe’s copyright notice are included in LICENSE.txt. Keep them when redistributing the code or weights.

To regenerate fixtures in the source checkout, use Python 3.12 with `neuralfoil==0.4.3`, `aerosandbox==4.4.1` and `numpy==2.5.5`. Run `python scripts/export.py` to verify and convert the original weights. Run `python tests/fixtures/generate_oracle.py /path/to/NeuralFoil/tests/fixtures/golden.npz` against the tagged upstream checkout to refresh the package cases. Python is only needed for regeneration.
