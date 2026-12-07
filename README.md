# @data-fair/processing-eco-visio

Data-fair processing plugin that imports the count data of [Eco-Visio](https://www.eco-visio.net/)
(Eco-Compteur) counting sites into a data-fair REST dataset.

## How it works

The user declares the identifiers of their counting sites and their Eco-Visio API key. Each run
calls the [Eco-Counter API v2](https://www.eco-counter.com/solutions/data-sharing-api) for every
site and writes one line per counter and per interval to the dataset.

API access is included in the Eco-Visio Expert subscription or in the API add-on: without it
there is no key and nothing to import (the public daily data of a community is available through
its open data portal, `processing-ods` covers that case).

- **Create mode**: creates the REST dataset (site, counter, date, count, travel mode, direction,
  coordinates) and switches the config to update mode.
- **Update mode**: upserts the lines. Each line carries a stable `_id` built from the site, the
  counter, the timestamp, the travel mode and the direction, so a replayed window updates the
  measures instead of duplicating them.

The default window is the last 3 days, which also catches measures published late. Set a start
date once to backfill the history.

## Development

- Node 24 (`nvm use`), native TypeScript (no build step).
- `npm install`
- `npm run build-types` generates the types from the JSON schemas.
- `npm test` runs the `node:test` suite (`test-it/`, no data-fair instance needed).
- `npm run lint` / `npm run lint-fix`.

## Release

Publishing to the registry is done by GitHub Actions: a push on `master` publishes to staging,
a `v*` tag publishes to production. Never publish manually.
