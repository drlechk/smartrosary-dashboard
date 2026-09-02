# SmartRosary Dashboard

Browser-based dashboard for connecting to a SmartRosary device over Web Bluetooth, inspecting device state, managing settings, and linking into update flows.

## What is in this repository

- `index.html` - the static dashboard shell.
- `styles.css` - dashboard styling.
- `js/` - modular browser JavaScript for BLE, state, UI, firmware checks, backup/restore, intentions, wallpaper, charts, history, and diagnostics.
- `presets/` - bundled wallpaper preset images used by the dashboard UI.
- `test-progress.mjs` - a small Node.js smoke test for global progress helpers.
- `test-statistics.mjs` - compatibility tests for statistics and hardware-dependent settings.
- `test-intentions-entry-reader.mjs` - regression tests for complete paginated intention text reads.

## Local development

This is a static web app with no package install step documented.

Web Bluetooth generally requires a secure context. For local testing, serve the repository over `localhost` rather than opening `index.html` directly:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in a Web Bluetooth-capable browser such as Chrome.

## Validation

For the existing progress helper smoke test:

```sh
node test-progress.mjs
node test-statistics.mjs
node test-intentions-entry-reader.mjs
```

For device workflows, validate manually with compatible SmartRosary firmware and a browser that supports Web Bluetooth.

## Related repositories

- `esp32x-rosary` provides the firmware BLE services consumed by the dashboard.
- `smartrosary-web-installer` publishes firmware, language, intentions, wallpaper, and audio packages linked from update flows.
- `smartrosary-language`, `smartrosary-intentions`, and `smartrosary-wallpaper` provide package and asset data used elsewhere in the ecosystem.

## License

This repository is licensed under the PolyForm Noncommercial License 1.0.0. See `LICENSE`.
