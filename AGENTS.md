# Development guidance

Use both skills for every code change and code review. If either skill is
unavailable in your local environment, install it from its linked source
before starting.

- [Clean Code](https://github.com/ciembor/agent-rules-books/tree/main/clean-code)
- [Refactoring](https://github.com/ciembor/agent-rules-books/tree/main/refactoring)

## Pull requests

Include screenshots of the game in PR descriptions when relevant to the
changes. For changes to existing visuals, include before-and-after screenshots
where practical. Briefly caption screenshots to identify what they demonstrate.
Screenshots are optional for changes without a relevant visual effect. Use
image attachments or links that PR readers can open from GitHub.

## Web development

- Use Node.js 24 and `npm ci`. Follow the [README check sequence](README.md#development). Playwright verifies the production build with the real service worker.
- Prefer web tests for gameplay, layout, and browser behavior. Use the iOS Simulator or Android Emulator for checks that depend on the mobile platform, such as Home Screen installation, standalone launch, and recovery after the operating system closes the app.
- Keep engine transitions independent of the browser. The authored board kind selects targeting. Presentation replays engine events and owns only the unwrapped rotation angle.
- Preserve authored tray order, IDs, quote IDs, and queues. Saves index trays by authored order. Re-run the campaign audit after any catalog or engine change.
- Commit the settled state and its outcome together before presenting a pour. Keep asset cache versions separate from save schema versions.
- Set one-day retention on CI artifacts.
