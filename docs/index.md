# Ostrich developer guide

![Ostrich](images/banner.png)

Ostrich runs in a browser or a Tauri desktop window. Both use the same React interface and local TypeScript calculation client under `app/src/compute/` and `app/src/data/`. See the [README](https://github.com/geoffreynyaga/ostrich#run-ostrich-locally) for installation instructions.

## Drone study files

The app publishes a [guide for agents](https://github.com/geoffreynyaga/ostrich/blob/main/app/public/agents/drone-study.md) at `/agents/drone-study.md`, with example studies under `/agents/designs/`. It lists every entry in a drone study file and what the entry is for. These files are generated from `app/src/drones/guide/agentGuide.ts`. After changing a drone entry or an existing design, run `npx vitest run src/drones/tests/agentGuide.test.ts -u` from `app/` to rebuild them.

## Upgrading from Kenya One

The desktop bundle identifier and browser storage keys are unchanged. Browser data remains tied to the site where the design was saved.

## Artwork

The ostrich symbol comes from the vector files in `brand/`. Run `sh brand/export-web.sh` from the repository root to rebuild the banner, web icons and favicon. Desktop icon generation is documented in `app/src-tauri/icons/README.md`.
