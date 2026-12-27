# Aster Web

This repository contains the foundation of a client-rendered workspace. The shell renders localized controls and protects project links. There is no sign-in flow or demo principal.

## Local development

Use Node 22.17.1. Enable Corepack and let the root manifest select pnpm. Set `NODE_OPTIONS=--max-old-space-size=2048`. Run heavy tasks individually.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm run dev
```

The development server supplies a non-secret runtime configuration. Test the production bundle separately.

```sh
pnpm exec playwright install chromium firefox webkit --only-shell
pnpm run tokens:check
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

The CSS gate builds Web and Storybook and probes their linked styles in Chromium. The localization gate reads the resulting story index, compares the router inventory and runs marked translations through a separate Chromium test build. Browser tests serve Web from its production output, with the config request intercepted in the test harness. Visual comparisons use the bundled Inter Variable Latin subset and pinned Noto Sans SC for CJK, a fixed viewport, locale, time zone and device scale. Review each changed screenshot before accepting it. The baseline environment is Windows. Set `MATRIX=pr` for Chromium plus other-engine smoke tests or `MATRIX=full` for the scheduled and release matrix. CI requires all 69 images (48 shell and dialog images plus 21 foundation galleries) before sharding and disables snapshot updates. The CI inventory compares both modes with independently specified case lists and checks screenshot evidence per case across all shards.

See [the gate list](AGENTS.md) for all commands and [the design summary](docs/architecture.md) for package ownership. Only CI can supply the job and shard results required by `pnpm run ci:required`.

## Design foundations

Follow the [design system](docs/design-system.md). Edit the DTCG inputs under `packages/tokens/src` and run `node packages/tokens/generate.mjs`. The [token reference](docs/design-tokens.md), typed names and theme stylesheet are generated together. Run `pnpm run tokens:check` for contrast and drift. UI serves Inter Latin from the same origin and uses system CJK fonts. Import glyphs from `@aster/ui/icons` and `TypeIcon` from `@aster/ui`. Build Web and Storybook before comparing screenshots.

## Build output

`pnpm run build` writes static files to `apps/web/dist`. The host must serve these files at the origin root and return `index.html` as the SPA fallback for navigation to client routes. At startup the app fetches `/runtime-config.json` from the same origin. Return HTTP 200 with `Content-Type: application/json`, a `deployment` of `cloud` or `private` and a `locale` of `en` or `zh-CN`. Keep secrets out of this file.

Files go straight from the browser to the object storage, at addresses that the server signs. When the host sends a content security policy, its `connect-src`, `img-src` and `frame-src` must name the origin of the storage. The last two let the page show pictures and PDF files. The storage must allow `PUT` from the origin of the app.
