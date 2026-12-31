# Phase 1 verification

[HTTPS preview](https://ffeltrinelli.github.io/color-flow-pwa/phase-1/) · [Phase 1 pull request](https://github.com/ffeltrinelli/color-flow-pwa/pull/2)

## Automated checks

The audit replays 50 authored wins and 30 losses, checks settled-state invariants after every move, and compares three ordered event traces with the Swift reference at `37e826f`. The traces cover square cascades, circular wraparound, and a partially filled tray falling before a gap pour. The campaign files retain the generator seed and metadata.

Playwright runs the production service worker on mobile Chromium and WebKit. It covers an interrupted first install, an incomplete update, save-preserving activation, offline hint search from an off-path state, and offline recovery when closed mid-pour on either board. Chromium uses the browser offline switch. The WebKit runner makes the test origin unavailable because its offline switch can reject the navigation before the service worker receives it.

## Virtual devices

The final device runs used production asset release `deb24d6855c95cb9f3e1`. The iPhone offline test served that build from a loopback origin so the test could stop the server without affecting the Mac's network.

| Target | Observed on the preview | Remaining platform checks |
| --- | --- | --- |
| iPhone SE simulator at 375 × 667, iOS 27.2 (24B8117), bundled Safari | Installed with **Open as Web App**, launched from its icon, and settled a pour with system Reduce Motion enabled. After stopping the local server and rebooting the simulator, the installed app restored the red bucket and found a winning hint from that board. | Repeat the standalone checks in airplane mode on a physical iPhone in Phase 2. Playwright covers interrupted setup and updates. |
| Medium Phone emulator, Android 15 (API 35), Chrome 124.0.6367.219 | With airplane mode on and Wi-Fi off, Chrome restored a saved red bucket, found an off-path winning continuation, and advanced from level 1 to level 2. After force-stopping Chrome during level 2’s winning pour and reopening offline, the exact settled board and quote returned. The save recorded one win and one winning time. | Chrome accepted the install confirmation, then Google Play rejected the standalone package with `unknown_account`. Verify launcher installation and standalone recovery on a physical Android phone in Phase 2. |
| iOS 17 baseline | The local simulator had iOS 27.2 runtimes. | Record the exact iOS 17 version tested during device acceptance. |

### Evidence

- iPhone SE simulator [standalone launch](evidence/ios-standalone.png), [settled circular pour](evidence/ios-settled.png), [cold launch with the server stopped](evidence/ios-offline-restore.png), and [off-path hint](evidence/ios-offline-hint.png).
- [Android emulator square board](evidence/android-square.png) and [offline off-path hint](evidence/android-offline-hint.png).
- Android emulator [winning pour in airplane mode](evidence/android-mid-pour.png) and [restored result after closing Chrome](evidence/android-offline-pour-restore.png).
- WebKit at 375 × 667, with normal-motion pours on the [circular board](evidence/webkit-circular.webm) and [square board](evidence/webkit-square.webm).

The [release checklist](../MIGRATION.md#release-acceptance) tracks physical-device acceptance, including the seven-day offline check.
