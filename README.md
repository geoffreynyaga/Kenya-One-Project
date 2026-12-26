<p align="center">
  <img src="docs/images/banner.png" width="540" alt="Ostrich" />
</p>

# Ostrich aircraft design software

[![Property-based tests](https://github.com/geoffreynyaga/ostrich/actions/workflows/pbt.yml/badge.svg?branch=main)](https://github.com/geoffreynyaga/ostrich/actions/workflows/pbt.yml)
[![Aircraft proofs](https://github.com/geoffreynyaga/ostrich/actions/workflows/proofs.yml/badge.svg?branch=main)](https://github.com/geoffreynyaga/ostrich/actions/workflows/proofs.yml)
[![App tests](https://github.com/geoffreynyaga/ostrich/actions/workflows/app-tests.yml/badge.svg?branch=main)](https://github.com/geoffreynyaga/ostrich/actions/workflows/app-tests.yml)
[![Drone empty mass against real aircraft](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fgeoffreynyaga%2Fostrich%2Fmain%2Fapp%2Fsrc%2Fdrones%2Ftests%2Fbenchmark%2Fbadge.json)](app/src/drones/tests/benchmark/benchmark.md)

Ostrich is an open-source application for conceptual aircraft design. Start with a mission and an aircraft category, estimate takeoff weight, size the wing and powerplant, and check performance as the design changes.

[Try the web app](https://ostrich.geoffreynyaga.com/) · [Read the documentation](docs/index.md) · [MIT license](License.md)

The project began as Kenya One in the Aerospace Department at the Technical University of Kenya. It grew from the design of a single aircraft into a tool for exploring general aviation aircraft and uncrewed aircraft.

## Design workflow

1. Create a project and select an aircraft category.
2. Enter mission requirements and compare weight estimates.
3. Choose wing loading and power, then check takeoff, climb, cruise and landing performance.
4. Refine the design with component weights, drag estimates, control surface sizing and cost analysis.

![Aircraft category selection for a new project](docs/images/aircraft-category.png)

<details>
<summary>View the project list and weight sizing screen</summary>

![Project list](docs/images/projects.png)

![Takeoff weight sizing](docs/images/sizing.png)

</details>

## NeuralFoil section analysis

Ostrich includes [neuralfoil-ts](app/packages/neuralfoil/README.md), an independent TypeScript port of [Peter Sharpe’s NeuralFoil 0.4.3](https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3). The small model runs locally in the web and desktop apps. The trained weights ship with the calculation code. You can also [install the standalone npm package](https://www.npmjs.com/package/neuralfoil-ts) with `npm install neuralfoil-ts`.

1. In **Wing & Airfoil**, pick a NACA section. In **Drones → Airframe → Design**, select a section under **Airfoil section**.
2. Open **NeuralFoil section analysis**. Enter Reynolds number, Mach number, Ncrit and angle of attack. Drones can also use confirmed cruise conditions at the root, mean aerodynamic chord or tip.
3. Enter an optional end angle to plot a sweep. Move the slider to inspect lift, drag, pitching moment, transition on each surface and model confidence.

These estimates describe an isolated airfoil with natural transition. They leave measured data and aircraft stall calculations unchanged. The [upstream documentation](https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3#valid-range) describes the training range and the [XFOIL benchmark](https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3#speed) describes the accuracy comparison.

The [TypeScript source](app/packages/neuralfoil/src/neuralfoil.ts), [adapted upstream tests](app/packages/neuralfoil/tests) and [MIT notice](app/packages/neuralfoil/LICENSE.txt) live together. The [Ostrich integration tests](app/src/compute/tests/neuralfoil.test.ts) compare all six outputs against Python on 180 conditions across five NACA sections.

## General aviation layout

Open **Sizing → 3D layout** and choose **Cutaway** to see where the seats, engine and fuel tanks sit relative to the wing ribs and landing gear. This example shows a pilot and three passengers in two rows.

![Cutaway of a four-seat aircraft showing the occupants, engine, wing ribs, fuel tanks and landing gear](docs/images/aircraft-cutaway.png)

<details>
<summary>See the aluminium exterior and cabin cross section</summary>

![The same four-seat aircraft with its aluminium skin visible](docs/images/aircraft-aluminium.png)

Choose **Cabin** to compare the space around each row of seats with the internal width and height.

![Cabin cross section showing two seated occupants and the internal dimensions](docs/images/aircraft-cabin.png)

</details>

## Drone equipment layouts

In the Equipment view, choose **Clear** to see the wing ribs, spar and equipment through the aircraft skin.

### Tail-sitter inspection drone

![A two-metre flying wing with twin motors, a central battery and ribs along the swept wing](docs/images/tail-sitter-inspection.png)

### VTOL survey drone

![A survey drone with four lift motors on two booms and paired ribs where the booms meet the wing](docs/images/vtol-survey.png)

## Run Ostrich locally

Install Bun and Node.js 24. From a terminal, run the following commands.

```sh
git clone https://github.com/geoffreynyaga/ostrich.git
cd ostrich/app
bun install --frozen-lockfile
bun run start
```

Open [localhost:3000](http://localhost:3000). The React app runs all calculations locally in both the browser and the Tauri desktop app.

For desktop development, stop the web server, install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform and run `bun run tauri:dev` from `app/`.

## Check your changes

From `app/`, run `bun run typecheck`, `bun run test:run` and `bun run build`. To check the desktop shell, run `cargo check --locked` from `app/src-tauri/`.

Each TypeScript suite has its own workflow. Run these commands from `app/` with Node.js 24.

| Command | What it checks |
| --- | --- |
| `bun run test:pbt` | Each property runs 200 generated designs through the sizing calculations. |
| `bun run test:proofs` | Worked examples and two aircraft profiles check the calculations against published methods. |
| `bun run test:app` | The remaining unit, integration and interface tests run together. |

The drone benchmark retains its own workflow. `bun run test:run` includes all four suites. Use `.pbt.test.ts` for new properties and `.proof.test.ts` for reference checks. To replay a fast-check failure, copy the reported seed and path into `FC_SEED=123 FC_PATH=0:1 bun run test:pbt -t "mass, planform"` and select the failing test by name.

### Comparing design methods

The [aircraft profiles](app/src/testing/aircraft/tests/aircraft.json) contain design choices. Each run selects one takeoff weight method and carries its result through wing sizing, mission performance and tail sizing. The proof workflow summarises the differences between methods. A numerical check fails when a result deviates from its own reference beyond the stated tolerance. Compare estimates only when they describe the same quantity, units, aircraft class and operating conditions. Keep each method's assumptions and tolerance with its check. Report the spread separately and carry forward the selected method without averaging the estimates.

All four weight methods currently feed Raymer's single-engine fuselage length estimate. A chosen length takes precedence. Outside width comes from Component weights and remains unresolved until supplied. Cabin clear width and equivalent diameter describe different dimensions.

For tapered wings the tail sheet uses area divided by span, while Gudmundsson's Example 11-9 uses a taper-dependent reference chord. The report shows both tail arms so this difference stays visible. Tests use the equations and numerical references directly and require no textbook files.

The [developer guide](docs/index.md) covers drone study generation, artwork exports and upgrading from Kenya One.
