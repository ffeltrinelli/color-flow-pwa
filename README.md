# Color Flow

Color Flow is a paint puzzle with 50 authored levels and square and circular boards. Load a reserve tin into a bucket, then tap the bucket to pour into exposed trays of its color. A matching tin recharges its bucket. Clear every tray to reveal the attempt's quote.

The web app starts a fresh campaign. After setup, the installed app can play, save progress and search for hints offline. Progress and statistics are stored on the device. See the [migration plan](MIGRATION.md) and [Phase 1 verification](docs/phase-1.md) for acceptance status. The [aphorism bibliography](docs/aphorism-sources.md) credits the quoted works and editions.

## Development

Use Node.js 24 and npm. Install the locked dependencies with `npm ci` and run `npm run dev` for iterative work. To exercise installation and offline play, build the release, then run `npm run preview`. Deploy the contents of `dist` together over HTTPS. The first launch displays **Ready offline** after the service worker caches the release. When an update is staged, close all Color Flow windows and reopen the app to activate it.

```sh
npx playwright install chromium webkit
npm run typecheck
npm run test:unit
npm run test:campaign
npm run build
npm run test:e2e
```

The browser tests use the production build and run with isolated browser storage. The test server can interrupt release downloads. On Linux, add `--with-deps` to the Playwright install command.

See [the native reference](https://github.com/ffeltrinelli/color-flow-ios/tree/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba) for the original artwork, fixtures, and gameplay design.
