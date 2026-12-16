# Aster Web

This repository contains the foundation of a client-rendered workspace. The shell renders localized controls and protects project links. Identity verification requires a backend contract. There is no sign-in flow or demo principal.

## Local development

Use Node 22.17.1. Enable Corepack and let the root manifest select pnpm. Set `NODE_OPTIONS=--max-old-space-size=2048`. Run heavy tasks individually.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm run dev
```

Keep the verified private artifact in a separate directory as described in [the contract rules](contracts/AGENTS.md). The development server supplies a non-secret runtime configuration. Test the production bundle separately.

```sh
pnpm exec playwright install chromium firefox webkit --only-shell
pnpm run typecheck
pnpm run test:unit
pnpm run check:css
pnpm run check:i18n
pnpm run check:chunks
pnpm run test:components
pnpm run test:e2e:shell
pnpm run test:lazy-network
pnpm run test:visual
```

The CSS gate builds Web and Storybook and probes their linked styles in Chromium. The localization gate reads the resulting story index, compares the router inventory and runs marked translations through a separate Chromium test build. Browser tests serve Web from its production output, with the config request intercepted in the test harness. Visual comparisons use local Noto Sans SC, a fixed viewport, locale, time zone and device scale. Review each changed screenshot before accepting it. The baseline environment is Windows. Set `MATRIX=pr` for Chromium plus other-engine smoke tests or `MATRIX=full` for the scheduled and release matrix. CI requires all 48 images before sharding and disables snapshot updates. The CI inventory compares both modes with independently specified case lists and checks screenshot evidence per case across both shards.

See [the gate list](AGENTS.md) for all commands and [the design summary](docs/architecture.md) for package ownership. Fixture validation is independent of the official artifact. Run `pnpm run check:contract-real <target>` and `pnpm run check:sdk-drift <target>` against the pinned release. Append the previous directory when changing an existing pin. The local aggregate takes the same arguments and still requires trusted CI job and shard results.

## Deployment

`pnpm run image:build` builds a local image. `pnpm run test:image` starts the same image twice on an isolated network with a loopback test upstream. On failure the test prints container logs and state, plus the last request's output and errors when available, capped at 4 KiB of input per stream. The workflow never publishes an image.

The container listens on port 8080. Set `ASTER_DEPLOYMENT` to `cloud` or `private`, `ASTER_LOCALE` to `en` or `zh-CN`, and `ASTER_API_UPSTREAM` to an HTTP(S) origin with no path or trailing slash. Use a trusted TLS upstream outside isolated tests. Only deployment and locale are exposed at `/runtime-config.json`. Keep secrets out of build inputs and runtime configuration. API routes use `/open/` or `/api/`. A deep link requires a browser navigation accepting HTML. Publish hashed resources before switching the page entry atomically. Keep old resources available for open tabs.
