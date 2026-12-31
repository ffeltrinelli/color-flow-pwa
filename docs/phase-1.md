# Phase 1 verification

[HTTPS preview](https://ffeltrinelli.github.io/color-flow-pwa/phase-1/) · [Phase 1 pull request](https://github.com/ffeltrinelli/color-flow-pwa/pull/2)

## Automated checks

The audit replays 50 authored wins and 30 losses, checks settled-state invariants after every move, and compares three ordered event traces with the Swift reference at `37e826f`. The traces cover square cascades, circular wraparound, and a partially filled tray falling before a gap pour. The campaign files retain the generator seed and metadata.

Playwright runs the production service worker on mobile Chromium and WebKit. It covers an interrupted first install, an incomplete update, save-preserving activation, offline hint search from an off-path state, and offline recovery when closed mid-pour on either board. Chromium uses the browser offline switch. The WebKit runner makes the test origin unavailable because its offline switch can reject the navigation before the service worker receives it.

## Virtual devices

Visual and gameplay checks used the Phase 1 HTTPS preview. The iPhone offline test used the same production build at a simulator-local origin.

| Target | Observed on the preview | Remaining platform checks |
| --- | --- | --- |
| iPhone SE simulator at 375 × 667, iOS 27.2 (24B8117), bundled Safari | Installed with **Open as Web App**, launched from its icon, and settled a pour with system Reduce Motion enabled. After stopping the local server and rebooting the simulator, the installed app restored the red bucket and found a winning hint from that board. | Repeat the standalone checks in airplane mode on a physical iPhone in Phase 2. Playwright covers interrupted setup and updates. |
| Medium Phone emulator, Android 15 (API 35), Chrome 124.0.6367.219 | Chrome reported no installability errors. After a Chrome process restart with airplane mode on and Wi-Fi off, the saved red bucket returned and an off-path hint found a winning continuation. Won level 1 and opened the square board on level 2 while still offline. | Chrome launcher installation and an emulator-level mid-pour interruption remain open. The browser suite verifies both board kinds through mid-pour recovery, as well as update, quote and statistics behavior. |
| iOS 17 baseline | The local simulator had iOS 27.2 runtimes. | Record the exact iOS 17 version tested during device acceptance. |

### Evidence

- iPhone SE simulator: [standalone launch](evidence/ios-standalone.png), [settled circular pour](evidence/ios-settled.png), [cold launch with the server stopped](evidence/ios-offline-restore.png), and [off-path hint](evidence/ios-offline-hint.png).
- [Android emulator square board](evidence/android-square.png) and [offline off-path hint](evidence/android-offline-hint.png).
- WebKit at 375 × 667, with normal-motion pours on the [circular board](evidence/webkit-circular.webm) and [square board](evidence/webkit-square.webm).

The [release checklist](../MIGRATION.md#release-acceptance) tracks physical-device acceptance, including the seven-day offline check.
