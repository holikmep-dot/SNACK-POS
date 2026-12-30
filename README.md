# Snack POS (Phase 1)

## Install on Android
The app needs HTTPS or localhost to install, work offline and (later) use the camera. Opening index.html as a file will not work.
1. Upload this folder to a static HTTPS host (for example GitHub Pages). It serves the app files only; your data stays on the phone.
2. Open the address in Chrome, wait for the dashboard, then menu > Add to Home screen > Install.
3. Turn on airplane mode and reopen the app.

Keep the same address for good: a new address starts with an empty database.
There is no backup yet (Phase 7), so do not enter real business data. Clearing Chrome's site data erases it.

## Use
Settings: enter your business profile and tap Save profile.

## Test
`node --test tests/rules.test.mjs`

## Test report
| Test case | Expected | Actual | Result |
|---|---|---|---|
| FEFO skips expired, takes earliest first | Assertion holds | Held | Pass |
| shortage is rejected | Assertion holds | Held | Pass |
| unit conversion | Assertion holds | Held | Pass |
| profit excludes cancelled, applies returns and expenses | Assertion holds | Held | Pass |
| day follows Jakarta time | Assertion holds | Held | Pass |
| Install, offline, persistence on Android | Works | Not run | Pending |
