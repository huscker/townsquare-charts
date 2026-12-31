# Contributing Guide

Hi! I'm really excited that you are interested in contributing to this project. 
Before submitting your contribution, please make sure to take a moment and read through the following guidelines:

- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Issue Reporting Guidelines](#issue-reporting-guidelines)
- [Pull Request Guidelines](#pull-request-guidelines)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)

## Issue Reporting Guidelines

- Report a new issue either through [GitHub](https://github.com/bra1n/townsquare/issues/new/choose) or [Email](mailto:steffen@baumgart.biz)
- Please include with your issue the browser and operating system you're using as well as steps necessary to reproduce the bug, if any
- Be patient, I'm working on this project in my spare time :-)

## Pull Request Guidelines

- All development should be done in dedicated branches with their Pull Request against `develop`. A `vX.Y.Z` tag on
  `develop` builds the Docker images and creates a GitHub release from the matching `CHANGELOG.md` section.

- Work in `web/src` and `server/src` and **DO NOT** checkin `dist` in the commits.

- It's OK to have multiple small commits as you work on the PR - GitHub will automatically squash it before merging.

- If adding a new feature:
  - Provide a convincing reason to add this feature. Ideally, you should open a suggestion issue first before working on it.
  - Add tests for it: Vitest next to the code, Playwright flows in `web/e2e`.

- If fixing a bug:
  - If you are resolving a special issue, add `(fix #xxxx[,#xxxx])` (#xxxx is the issue id) in your PR title for a better release log, e.g. `update entities encoding/decoding (fix #3899)`.
  - Provide a detailed description of the bug in the PR. Live demo preferred.
  
- You'll need to update the `CHANGELOG.md` with a description of your changes before you open a pull request and your code
  should pass the lint check.

## Development Setup

You will need [Node.js](http://nodejs.org) **version 24+**.

After cloning the repo, run:

``` bash
$ npm install
```

`npm run dev` starts the server on port 8080 and Vite on port 5173, with type checks and ESLint in the browser overlay.
Without `DATABASE_URL` the server stores games in PGlite under `server/.data`; set `DATABASE_URL` to use Postgres.
After changing `server/src/schema.ts`, run `npm run generate -w server` to add a migration.

The Docker images are the `frontend` and `backend` targets of the `Dockerfile`.

### Committing Changes

Commit messages should be verbose enough to allow someone else to follow your changes and should include references to issues that are being worked on.

### Commonly used NPM scripts

``` bash
# server, web app and type checks with live reload
$ npm run dev

# ESLint, Prettier and type checks
$ npm run lint

# unit tests
$ npm test

# production build of the web app
$ npm run build

# Playwright flows, or against a running instance with BASE_URL=https://…
$ npm run e2e

# a whole game played by Claude agents against a fresh local instance
$ npm run sim
```

`npm run sim` needs the `claude` CLI logged in. It reads the Storyteller's and players' documents from `SIM_DOCS` (`ru/rules-explanation.md`, `ru/rulebook.txt` and `en/trouble-brewing-almanac.txt`), which are not part of the repository. On NixOS, point `SIM_CHROMIUM` at a Chromium binary. Each player takes the persona at its position in `sim/prompts/personas.md`, so the file needs at least as many personas as there are players. `SIM_SITE=https://…` plays on a running instance instead of a fresh local one. Other settings: `SIM_PLAYERS`, `SIM_ST_MODEL`, `SIM_PLAYER_MODEL`, `SIM_ST_EFFORT`, `SIM_PLAYER_EFFORT`, `SIM_ROUNDS`, `SIM_MAX_DAYS`, `SIM_TURN_MS`, `SIM_MCP_PORT`, and `SIM_STOP=setup` to stop once everyone is seated. Each run writes `events.jsonl` and `report.md` under `sim/runs`.

## Project Structure

- **`data`**: characters, editions, fabled, jinxes and player counts, shared by the web app and the server.

- **`docker`**: the nginx config of the frontend image.

- **`server`**: the game server, written in TypeScript and run by Node directly.

  - **`src`**: the tRPC router, the per-player views, the Drizzle schema and the vote clock.

  - **`drizzle`**: generated SQL migrations, applied on start.

- **`sim`**: the agent simulation: a Storyteller and players run by `claude`, each in its own browser, talking in a mock chat.

  - **`prompts`**: the Storyteller's and players' system prompts.

  - **`src`**: the coordinator, the chat, the browser and chat tools served over MCP, and the run report.

- **`web`**: the Vue 3 app.

  - **`public`**: static assets and `runtime-config.js`, which deployments replace.

  - **`e2e`**: Playwright tests.

  - **`src`**: the source code.

    - **`assets`**: contains all graphical assets like images, fonts, icons, etc.

      - **`editions`**: edition logos and icons

      - **`fonts`**: webfonts used on the page

      - **`icons`**: character token icons

      - **`sounds`**: sound effects used on the page

    - **`components`**: the internal components used in the project

      - **`modals`**: the modals have a separate subfolder

    - **`i18n`**: English and Russian strings

    - **`stores`**: the Pinia stores
