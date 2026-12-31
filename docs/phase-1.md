# Phase 1 verification

The pinned Swift revision, campaign generator metadata, and acceptance criteria are recorded in the [migration plan](../MIGRATION.md). The [campaign suite](../tests/campaign/audit.test.ts) replays the published paths and compares ordered events and settled states against three traces exported from that Swift engine.

## Virtual devices

Record the build, runtime, browser version, and evidence for each run. Phase 2 owns physical-device, assistive-technology, and seven-day offline acceptance.

| Target | Runtime | Status |
| --- | --- | --- |
| iPhone SE simulator, 375 × 667 | iOS 27.2 | Pending |
| Medium Phone emulator | Android API 35 | Pending |
| iOS 17 baseline | Runtime unavailable locally | Pending |
