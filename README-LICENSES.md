# Credits and dependencies

Credit **SmartRosary and its contributors** when using this project.
The [SmartRosary Noncommercial Attribution License 1.0](LICENSE) permits noncommercial use, forks, modification and sharing with attribution. Keep the notices and mark changes. Commercial use is prohibited.

## Components and external services

The decorative device view comes from the SmartRosary mockup and its Fátima wallpaper.

- Chart.js and Patternomaly draw statistics and intention patterns. JSZip handles backups. NoSleep.js helps keep the screen awake. The production build packages those dependencies locally. The source page also supports loading the libraries through jsDelivr and cdnjs.
- The dashboard adapts the SmartRosary Intentions Editor preview and NVS format and bundles presets from SmartRosary Intentions. The preview uses [hyphen and its six language patterns](design/hyphen-LICENSE.txt) and [Montserrat Regular](design/Montserrat-LICENSE.txt) locally.
- Material Symbols Outlined (Google Fonts) and the existing hosted Cloudflare Web Analytics beacon are external resources.

The project license applies only to original material for which the contributors can grant rights. Third-party components, embedded art, fonts, model outputs and separately licensed files retain their original terms. This inventory does not grant rights to them.

## Web toolchain

Manrope is served locally under the [SIL Open Font License](design/Manrope-LICENSE.txt). TypeScript checks the new browser entry points. esbuild compiles them. [package.json](package.json) lists direct packages and [package-lock.json](package-lock.json) pins the dependency graph.

| Direct npm package | Version | Declared license |
| --- | --- | --- |
| [@fontsource/montserrat](https://www.npmjs.com/package/@fontsource/montserrat) | 5.3.1 | OFL-1.1 |
| [hyphen](https://www.npmjs.com/package/hyphen) | 1.14.1 | ISC |
| [chart.js](https://www.npmjs.com/package/chart.js) | 4.4.9 | MIT |
| [esbuild](https://www.npmjs.com/package/esbuild) | 0.25.12 | MIT |
| [jszip](https://www.npmjs.com/package/jszip) | 3.10.1 | (MIT OR GPL-3.0-or-later) |
| [nosleep.js](https://www.npmjs.com/package/nosleep.js) | 0.12.0 | MIT |
| [patternomaly](https://www.npmjs.com/package/patternomaly) | 1.3.2 | MIT |
| [typescript](https://www.npmjs.com/package/typescript) | 5.9.3 | Apache-2.0 |

Local notices for bundled packages are in [the vendor notices](design/THIRD-PARTY.txt).

The connected Waveshare illustration uses local LVGL 8.4 renders of the Smart Rosary firmware layout and [Fátima wallpaper](https://github.com/drlechk/smartrosary-wallpaper). The time, prayer progress and device status in these renders are illustrative.
