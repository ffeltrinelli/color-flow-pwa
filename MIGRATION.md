# Color Flow migration to the web

`color-flow-pwa` will replace `color-flow-ios` once the installed web app passes gameplay and device acceptance. The progressive web app (PWA) will run as a standalone Home Screen app on iPhone and Android and support the entire campaign offline after one successful online setup. An installed web app requires no Apple Developer Program membership. The seven-day Personal Team limit applies to native development provisioning. **Release requirement.** The original Home Screen installation must remain playable offline with its saved progress after more than seven days of inactivity, without a reinstall, refresh, or online check-in. [Apple Developer account guidance](https://developer.apple.com/help/account/basics/about-your-developer-account)

## Migration approach

Port the engine and hint solver to TypeScript. Use Swift as a reference during the migration and ship a static web build from this repository. The web app will own its rules, data, tests, and release process. The native reference is [`37e826f`](https://github.com/ffeltrinelli/color-flow-ios/tree/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba). At that revision, the native audit verified 50 winning paths and 30 losing alternatives. These are the starting acceptance fixtures for the port. [Native audit](https://github.com/ffeltrinelli/color-flow-ios/blob/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/Sources/LevelCheck/main.swift)

| Bring over | How the PWA will use it |
| --- | --- |
| `levels.json` and `aphorisms.json` | Bundle all 50 levels and 100 quotes. Preserve campaign order, board metadata, level and quote identifiers, authored box order, and paint queues. |
| `solutions.json` | Replay all winning paths in tests. Bundle the file for offline hints from matching board states. |
| `losing-branch.json` and `generation.json` | Keep as audit fixtures and campaign provenance. Retain the recorded seed. Level generation can wait until the campaign needs new content. |
| Launcher, title, and hint artwork | Reuse the game's source artwork and produce web-sized assets. Carry over the aphorism bibliography and display the author and work with each revealed quote. |
| Native engine tests and gameplay evidence | Port focused fixtures and use screenshots and recordings to check board readability and pour behavior on phones. |

[Campaign data](https://github.com/ffeltrinelli/color-flow-ios/tree/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/Sources/ColorFlowCore/Resources) · [Native assets](https://github.com/ffeltrinelli/color-flow-ios/tree/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/App/Assets.xcassets) · [Aphorism bibliography](https://github.com/ffeltrinelli/color-flow-ios/blob/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/docs/aphorism-sources.md) · [Visual guide](https://github.com/ffeltrinelli/color-flow-ios/blob/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/DESIGN.md)

## Gameplay to preserve

- **Campaign and controls.** Preserve all 50 levels, both board kinds, their authored difficulty and slot counts, and the four reserve queues. The front tin loads the first free slot or recharges an existing bucket of that color, even when all slots are occupied. Two upcoming tins stay visible for planning. Loading and pouring are separate actions. Blocked buckets show their remaining paint and can become usable when another pour opens a lane.
- **Square boards.** Scan exposed entries from left to right. One clear column can expose a wide tray. Paint rises from the bottom in proportion to filled units divided by logical capacity. A full tray disappears. Each gravity step moves every unsupported tray down one row together. Any support beneath the footprint holds a tray in place. Resolve all falls before searching for the next target with the same bucket.
- **Circular boards.** Begin targeting at the lane under the fixed pointer and scan clockwise, wrapping once. After a fill and any falls, start the next search from the new alignment. Rotate the board counterclockwise to the actual exposed entry lane. Trays settle inward and retain their logical capacity and fill ratio. Paint grows outward from the inner edge and fills the corresponding fraction of the tray's area.
- **Outcomes and quotes.** An empty board wins. Full slots with no available pour lose, even if a blocked bucket could be recharged. Other states with no legal action also lose. Preserve victory, retry confirmation, defeat recovery, and Start Again after level 50. Select and save an aphorism per attempt, avoiding the previous quote. Reveal it as trays disappear. Keep the circular quote upright and present it as accessible text on victory.
- **Hints and statistics.** Show up to five moves of a verified winning continuation. Keep a pending search, a proven dead end, and an inconclusive search distinct. Preserve win percentage and average winning time by difficulty, including confirmation before clearing statistics. Count an outcome once. Pause the play timer in menus, hint and result overlays, and while the app is in the background. Include the final pour animation in winning time.

[Native gameplay specification](https://github.com/ffeltrinelli/color-flow-ios/blob/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/docs/game-design.md)

## Implementation boundaries

**Engine.** Keep state validation, legal moves, targeting, paint, gravity, and outcomes in a TypeScript module that can run in tests and in the browser. Choose targeting by the authored board kind. A move returns the settled state and ordered fill, removal, and fall events. Keep the aligned circular lane in game state and the animation angle in presentation.

**Hints.** Run search in a Web Worker so the game interface stays responsive. Replay a stored solution and use its remaining moves only when the exact current state matches. Search from the current state otherwise, using the same engine transitions. Start with the native ten-second time budget. Check that the interface stays responsive in phase 1 and measure on the physical iPhone SE in phase 2. Closing the overlay or backgrounding cancels the request. Discard results for an earlier attempt or board state. A timeout leaves solvability unknown.

**Presentation.** Rebuild the boards as web graphics, with SVG as the starting choice for trays, sectors, paint, and clipping. Use accessible HTML controls for the buckets, queues, menus, and dialogs. At the iPhone SE's 375 × 667 reference size, fit the board and controls within the usable viewport, accounting for system insets. Keep all three queue entries and paint counts legible. Check larger text, VoiceOver and TalkBack, and the system Reduce Motion setting. Retain the game's Cozy Pour visual style and keep the stream hidden during travel and settling.

**Progress.** Store a versioned save in IndexedDB. Persist the level, settled tray state, queue positions, active buckets, circular lane, aphorism ID, attempt outcome and time, and lifetime statistics together. Finish the save before beginning a pour animation. If the save fails, surface the error and allow a retry without applying the move or counting its outcome twice. After a close or interruption, show the settled board and finalize a pending win once using the saved elapsed time. Start the first PWA release with a fresh campaign. Native progress lives in the iOS app's private files.

## Installation and offline behavior

- Serve the static build over HTTPS at a stable address. Set a stable app ID, start URL, scope, standalone display, and launcher icons in the web app manifest. Install from Safari's **Add to Home Screen** on iPhone and Chrome's install menu on Android. On iOS versions that offer **Open as Web App**, leave it enabled. [iPhone installation](https://support.apple.com/en-gb/guide/iphone/iphea86e5236/27/ios/27) · [Safari 17 standalone behavior](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/) · [Android installation](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en)
- On the first online launch from the Home Screen, use a service worker to cache the complete release. Include the app shell, application code, hint worker, all runtime game data, fonts if used, and artwork. Serve gameplay from local resources. On the first-launch splash screen, show **Preparing offline play…** beneath the Color Flow logo while the download runs. Once the service worker controls the app and the full download succeeds, show **Ready offline** briefly in the same spot before opening the board. If setup is interrupted, show a **Retry** button beneath the logo. [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- Stage a complete version before activating it. Keep the current release usable if an update download fails, and switch versions on a safe relaunch with the save committed. Keep asset cache versions separate from save schema versions. Verify that updates can read existing PWA saves. [Service worker cache lifecycle](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Tutorials/CycleTracker/Service_workers)
- Request persistent storage where available. Installed iPhone web apps are exempt from WebKit's seven-day tracking-prevention cap, and that exemption is separate from native provisioning. Clearing site data or storage eviction can still remove the offline copy or progress. Reconnect to download the game files again. [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/) · [WebKit tracking prevention](https://webkit.org/tracking-prevention/)

## Automated test migration

Port behavioral checks from the pinned Swift core and native user interface (UI) suites. Write the new tests alongside the feature they cover during phase 1. Keep the fixtures and expected results in `color-flow-pwa` so contributors and continuous integration (CI) can run the suite with Node.js. [Swift core tests](https://github.com/ffeltrinelli/color-flow-ios/tree/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/Tests/ColorFlowCoreTests) · [Native UI tests](https://github.com/ffeltrinelli/color-flow-ios/blob/37e826f1eb274a32ec60fe9b71b0a60e3e0634ba/UITests/ColorFlowUITests.swift)

| Native coverage | PWA automation |
| --- | --- |
| Puzzle, targeting, and circular geometry tests | Use Vitest to cover legal moves, same-color recharge, blocked buckets, paint conservation, partial fills, and targeting after simultaneous falls. Check circular wraparound, alignment, gap pours, and the relationship between visual fill area and logical capacity. Use small rule fixtures independent of the published campaign. |
| Hint, statistics, and aphorism tests | Use Vitest to verify known-path matching from the exact board state, search from off-path states, cancellation, and the difference between a dead end and a cutoff. Control time and quote selection in tests. Check attempt counting, winning time after interruption, and that restoring a save preserves the selected quote. |
| Native save and restoration tests | Use versioned PWA fixtures for valid, corrupt, and unsupported saves. Check exact restoration of circular alignment, partial fills, outcomes, and statistics. Test write failures and retry so a move or outcome is counted once. Exercise actual IndexedDB writes and reloads in the browser suite. |
| `LevelCheck` | Replay all 50 winning paths and 30 losing alternatives in a dedicated TypeScript campaign audit. Validate the catalog, check move legality and board invariants after each transition, and verify the expected final outcome. Save a small set of native move traces during the port and compare the web engine's ordered events and settled states against them. Include square cascades, circular wraparound, and a partially filled tray falling. Keep the generator seed and metadata for provenance. |
| Native UI flow tests | Use Playwright with Chromium and WebKit at mobile viewport sizes. Cover the splash, queue and bucket controls, blocked paint quantities, read-only board, hint loading and cancellation, retry and statistics confirmations, and accessible names and focus. Replay representative wins and a loss through the controls. Cover levels 1 → 2, 2 → 3, and 50 → 1, plus the quote reveal and save restoration. |
| Native animation, interruption, and media checks | In Playwright, check that a normal pour locks input and presents events in sequence, reduced-motion mode reaches the same settled state, and closing and reopening mid-pour restores that state without replaying the animation. Use screenshots and recordings during the device checks to inspect alignment, paint readability, and motion. |

Use deterministic checkpoints to reach late-campaign and interruption states. Seed browser tests through the same save format the app reads, and give each test isolated storage. Use the same browser profile when testing restoration. Drive the game through accessible controls and wait for observable states such as an enabled bucket, the hint result, or the end of a pour. [Vitest guide](https://vitest.dev/guide/) · [Playwright browser projects](https://playwright.dev/docs/browsers)

### New PWA regression tests

Run offline and update tests against the production build with the real service worker. Wait for the worker to control the page and for offline setup to complete. Disable networking and open a fresh page in the same profile. Check that the saved board resumes and that a hint from a state outside the bundled solution path runs offline. Simulate an interrupted first download and an incomplete update by making a required file unavailable on the test server. Confirm that **Retry** completes first-time setup, that an incomplete update leaves the previous version usable offline, and that a complete update preserves the save. Run the full service-worker suite in Chromium. Exercise the same observable flows in WebKit where the runner supports them and record any gaps for the simulator checklist. [Playwright offline emulation](https://playwright.dev/docs/emulation#offline) · [Playwright service workers](https://playwright.dev/docs/service-workers)

### Continuous integration and device checks

Use the first playable slice to establish the engine and browser suites, then add all campaign fixtures and regression cases as the relevant features land. Add `npm run typecheck`, `npm run test:unit`, `npm run test:campaign`, `npm run build`, and `npm run test:e2e`. Run them on every pull request in GitHub Actions before phase 1 merges. Use the checked-in dependency lockfile and Playwright's matching browser versions. Keep local and CI test selection aligned. Upload Playwright reports and failure traces for diagnosis. Set `retention-days: 1` on every `actions/upload-artifact` step so all CI artifacts expire after one day. [Playwright CI guide](https://playwright.dev/docs/ci) · [GitHub artifact retention](https://docs.github.com/en/actions/tutorials/store-and-share-data#configuring-a-custom-artifact-retention-period)

Use the simulator and emulator in phase 1 for the platform installation flows and compact-screen review. Use physical phones in phase 2 for Home Screen behavior, touch, VoiceOver and TalkBack, real-device timing, and the required seven-day offline check. The browser suite tests the web build on every change and the device checklist provides platform acceptance.

## Delivery milestones

Follow [AGENTS.md](AGENTS.md) for contributor setup. Use one branch and one pull request (PR) into `main` for each phase. Commit and push each completed step to its phase branch, and use that phase’s PR for review.

### Phase 1. Simulator and emulator validation

After the planning PR is merged, create `migration/phase-1` from `main`. Merge the phase 1 PR into `main` once the simulator and emulator checks pass.

Use only the iOS Simulator and Android Emulator for mobile validation in this phase. Use an iPhone SE simulator at the 375 × 667 reference size and an Android emulator with Chrome. Record the runtime versions and any checks the virtual environments cannot exercise so they can be picked up in phase 2.

| Milestone | Exit condition |
| --- | --- |
| 1. Installed vertical slice | Ship one authored circular level and one square level to an HTTPS test deployment. On both virtual devices, check Home Screen launch where supported, request an offline hint, and recover the same settled state after closing mid-pour with networking disabled. |
| 2. Campaign and gameplay parity | Bundle the full campaign. Replay all 50 winning paths and 30 losing alternatives. Cover native rule edge cases, the quote reveal, progress and statistics, and the level 50 → 1 transition. Pass the automated suites in CI and complete the simulator and emulator checks below. |

### Phase 2. Physical-device validation and release

After the phase 1 PR is merged, create `migration/phase-2` from the updated `main`. Merge the phase 2 PR into `main` once physical-device acceptance passes and before deprecating the native app.

Begin physical-device validation when the owner connects the phones. Use the physical iPhone SE as the compact target and an Android phone with Chrome.

Connect both phones over USB for offline testing. Keep airplane mode on and Wi-Fi off during each offline run. Drive Android through Android Debug Bridge (`adb`) over USB. On iPhone, the owner turns on airplane mode, verifies Wi-Fi is off, fully closes Color Flow, and opens it from the Home Screen. Use Safari Web Inspector over USB after the app opens. [Android USB debugging](https://developer.android.com/tools/adb#Enabling) · [Apple wired inspection](https://developer.apple.com/documentation/safari-developer-tools/inspecting-ios)

| Milestone | Exit condition |
| --- | --- |
| 3. Release candidate | Verify install and offline play on the physical iPhone SE and Android phone, including app updates and save restoration after relaunch. Pass the seven-day offline check on the physical iPhone SE before release. Review screenshots and pour recordings from both devices. Document the install steps and any device coverage gaps. |
| 4. Native deprecation | After release acceptance, publish the stable PWA install link. Explain in both READMEs that the PWA starts a fresh campaign and that existing progress and statistics stay in the original iOS app. Mark `color-flow-ios` deprecated and retain its history and reference revision. Make `color-flow-pwa` the sole active implementation. |

## Release acceptance

Record the build, target model, operating system or virtual runtime, browser version, and result. See the [Phase 1 verification record](docs/phase-1.md) for virtual-device results and platform gaps. For the iOS 17 baseline, record the exact tested version and test environment.

### Phase 1. iOS Simulator and Android Emulator

- [ ] Exercise Home Screen installation and standalone launch where the runtime supports them. After **Ready offline**, disable networking and cold-launch. Check both boards, a level outside the first pair, a hint that invokes search, the quote, and the statistics screen. Where the virtual runtime cannot exercise an installed-app behavior, check the equivalent browser flow and record the physical-device check for phase 2.
- [ ] Close mid-pour and after a winning pour. Reopen offline and verify the end-of-move state, quote, level, outcome, and statistics.
- [ ] Interrupt first-time caching and verify that **Retry** on the splash screen completes setup and briefly shows **Ready offline** before the board opens. Interrupt an update and confirm the previous release still launches offline. Complete an update and verify that the existing save resumes and the newly cached version also cold-launches offline.
- [ ] Inspect both boards on the compact iPhone SE simulator and Android emulator. Verify thin fills, circular entry alignment, three visible tins per queue, focus, accessible labels, and reduced motion where supported. Capture screenshots and representative pours for comparison in phase 2.

### Phase 2. Physical iPhone and Android

- [ ] Install on both phones and launch from the icon without browser controls. After **Ready offline**, enable airplane mode with Wi-Fi off, close the app fully, and cold-launch from the icon. Verify the saved game resumes.
- [ ] **Required seven-day offline check.** On the physical iPhone SE, complete **Ready offline** setup and save recognizable progress. Record the setup time and leave the installed app unopened for more than seven full days. Turn on airplane mode with Wi-Fi off before reopening from the original Home Screen icon. Verify the saved board and statistics, then play a move offline. Record the elapsed time and result. This check must pass before release and native deprecation.
- [ ] Repeat the offline gameplay, hint, save restoration, and update checks on both phones. Verify recovery after closing mid-pour and confirm that a completed update preserves the save and cold-launches offline.
- [ ] Inspect screenshots and recordings of representative pours on both board kinds. Check touch controls, VoiceOver and TalkBack, reduced motion, and timing and responsiveness on the physical iPhone SE. Resolve or document any outstanding coverage gaps before deprecating the native app.
