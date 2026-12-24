<p align="center">
  <img src="docs/images/banner.png" width="540" alt="Ostrich" />
</p>

# Ostrich aircraft design software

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

Open [localhost:3000](http://localhost:3000). The React app runs calculations locally. Both the browser and Tauri desktop app work without a Django server.

For desktop development, stop the web server, install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform and run `bun run tauri:dev` from `app/`.

## Check your changes

From `app/`, run `bun run typecheck`, `bun run test:run` and `bun run build`. To check the desktop shell, run `cargo check --locked` from `app/src-tauri/`.

The [developer guide](docs/index.md) covers the separate Python calculations, Django API and configuration changes for existing installations.
