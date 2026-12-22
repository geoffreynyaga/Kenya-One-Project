# Ostrich developer guide

![Ostrich](images/banner.png)

Ostrich runs in a browser or a Tauri desktop window. Both use the same React interface and local calculation client. See the [README](https://github.com/geoffreynyaga/ostrich#run-ostrich-locally) for installation instructions.

## Python calculations and Django API

The Python design calculations live in `aircraft_design/`. The Django configuration lives in `ostrich/`. Only contributors working with Python or the API need this setup.

1. From the repository root, create a virtual environment with Python 3.12 and install the dependencies.

   ```sh
   python3.12 -m venv venv
   source venv/bin/activate
   python -m pip install -r requirements.txt
   ```

2. For a new installation, copy `.env.sample` to `.env` and set `DATABASE_PASSWORD` to the local PostgreSQL password. The default local settings expect a database named `kenya_one_db` and the user `postgres` on port 5432. Create the database if needed.

3. Apply the migrations and start the API.

   ```sh
   python manage.py migrate
   python manage.py runserver
   ```

4. Run `python -m pytest` from the repository root. The test user needs permission to create a PostgreSQL test database.

## Drone study files

The app publishes a [guide for agents](https://github.com/geoffreynyaga/ostrich/blob/main/app/public/agents/drone-study.md) at `/agents/drone-study.md`, with example studies under `/agents/designs/`. It lists every entry in a drone study file and what the entry is for. These files are generated from `app/src/drones/guide/agentGuide.ts`. After changing a drone entry or an existing design, run `npx vitest run src/drones/tests/agentGuide.test.ts -u` from `app/` to rebuild them.

## Upgrading from Kenya One

Existing installations can keep their database and environment file. The desktop bundle identifier and browser storage keys are unchanged. Browser data remains tied to the site where the design was saved.

If you set `DJANGO_SETTINGS_MODULE` outside this repository, replace the `Kenya_One.settings` prefix with `ostrich.settings` and keep your environment suffix. For a WSGI deployment, use `ostrich.wsgi:application`.

If you move an existing checkout, recreate any Python virtual environment that contains absolute paths to the old directory.

## Artwork

The ostrich symbol comes from the vector files in `brand/`. Run `sh brand/export-web.sh` from the repository root to rebuild the banner, web icons and favicon. Desktop icon generation is documented in `app/src-tauri/icons/README.md`.
