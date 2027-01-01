# SmartRosary Dashboard

The Smart Rosary logo opens the [product home page](https://drlechk.github.io/smartrosary/). The connection button switches between Connect and Disconnect according to the Bluetooth session. Refresh remains a separate action.

Browser-based dashboard for connecting to a SmartRosary device over Web Bluetooth or Web Serial, inspecting device state, managing settings, and linking into update flows.

[Open website](https://drlechk.github.io/smartrosary-dashboard/)

<a href="https://buymeacoffee.com/drlechk"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" width="180"></a>

If Web Bluetooth is unavailable on a phone, the welcome screen offers [Chrome for Android](https://play.google.com/store/apps/details?id=com.android.chrome) or [Bluefy for iPhone and iPad](https://apps.apple.com/app/id1492822055). Tap the browser button to open the dashboard there. If the device blocks the handoff or has no Play Store, copy the link into a compatible browser. Browsers exposing Web Bluetooth can connect directly.

If the Rosary is absent from the Bluetooth picker, disconnect any active Dashboard USB session and the Companion app first. A charging cable alone does not prevent discovery. Select the device to trigger the approval prompt.

Choose **USB** in a Web Serial desktop browser with supported firmware 2.03 or later. Close serial monitors before connecting. ESP32-C3 uses Bluetooth only. For wireless access choose **Bluetooth** or **Connect** on the Marian welcome screen, then select the rosary. After selecting a port or Bluetooth device, tap **Allow** on the left of the rosary display. The dashboard shows the matching USB or Bluetooth prompt while waiting for approval. The image is a guide for the physical controls. Language and theme are available before pairing. The initial resource loader changes to a separate connection progress bar. Its percentage reflects completed stages, intention records and history bytes. The dashboard opens on the requested section only after settings, statistics, the supported wallpaper list and intentions, and history have loaded. A cancelled selection, failed transfer or disconnect returns to **Connect**. Retry there. A browser without Web Bluetooth shows a compatibility notice.

On an approved USB session, **Overview → Firmware via USB** appears when
the connected model advertises `usbOta`. Download the verified model package,
review the version and confirm the installation. Keep the cable connected
until restart. A lost final acknowledgement requires a version check after
reconnecting. Older receivers need a wireless update first. WebMCP uses the
existing Overview and dialog controls with fresh references for each step.

While connected over USB, a short delay in a status read can occur when a reply fills the last USB packet. The dashboard checks the same session and keeps the open view. The same session can retry a missed intention summary, page read or exact slot and byte offset query once. USB acknowledges this query after preparing the page. Bluetooth still uses its separate ready signal. The dashboard never repeats an edit after losing its acknowledgement. If the device stops responding or the session expires, reconnect and check the device state before repeating an upload or restore.

The question mark opens the [dashboard guide](https://drlechk.github.io/smartrosary-howto/howto/dashboard.html) in a separate tab at the current section, with the selected language and recognized device model.

Open one section at a time using the navigation or mobile menu. The pinned header offers refresh and one Bluetooth button for connection and disconnection. A supported `?lang=` value preselects the interface language. The thin lower edge shows transfer progress. Status messages and notices appear in a separate panel below the active section, before the footer. Section URLs support bookmarks and browser history.

History editing starts collapsed. The intentions editor opens after connection. Select their headings to collapse or expand them. For local editing without pairing, use the [standalone history editor](https://drlechk.github.io/smartrosary-history-editor/) or [standalone intentions editor](https://drlechk.github.io/smartrosary-intentions-editor/).

## WebMCP source

The [Smart Rosary MCP repository](https://github.com/drlechk/smartrosary-mcp) owns the browser module and its matching skill. The npm lockfile pins the source revision. Run `npm ci` and `npm run compile` to refresh `js/webmcp.js` for direct Pages hosting. The release build verifies the generated module before bundling it. The guide, Installer and landing page link directly to the latest MCP release for downloads. No code is fetched from GitHub by the user's browser.

## Optional WebMCP access

Add the [Smart Rosary skill](https://github.com/drlechk/smartrosary-mcp) to a compatible assistant. The Dashboard exposes 14 WebMCP tools in the browser. The skill describes them. The client also needs a transport to the connected tab. If the Dashboard reports that WebMCP is unavailable in Chrome, save any unsaved edits first. Paste `chrome://flags/#enable-webmcp-testing` into the address bar. If the experimental option is listed, choose **Enabled**, relaunch Chrome, then reopen the Dashboard and reconnect. Skip this step if WebMCP already works. The [Chrome WebMCP setting](https://developer.chrome.com/docs/ai/webmcp#local-webmcp) does not enable WebRTC or grant access to the Rosary.

Connect the Rosary and open **Settings → AI access via WebMCP**. Enable access only if you trust your AI assistant and its AI provider. A compatible assistant can then answer questions such as “How many rosaries have I completed?” while the page is open. The switch starts off and access expires on disconnect or navigation. Turn it off to revoke access immediately.

Open the [step-by-step guide with examples](https://drlechk.github.io/smartrosary-howto/howto/dashboard-en.html#webmcp) from the WebMCP card. Keep the connected tab open. In a WebMCP-compatible AI assistant, select that tab if prompted and ask “Use Smart Rosary to check the battery level and tell me whether the SD card is ready.” If the switch is disabled or the assistant cannot see the tools, use the Dashboard directly.

#### Local Codex bridge

Follow the [optional bridge setup](https://github.com/drlechk/smartrosary-mcp#optional-local-bridge-for-codex). In a new Codex session, ask for `smartrosary_pair` and enter the returned code within two minutes under **Settings → WebMCP → Local MCP bridge**. Only use a code from your own computer. Chrome may ask for local network access. The client listens only on loopback. Nothing contacts it before you click Connect. Closing the tab, revoking WebMCP or disconnecting the Rosary ends access. Device changes still require confirmation.

#### Schedule an existing intention

> Set “Peace”, number 2, to 1–31 December 2026, Luminous Mystery II.

Only share a title you are comfortable giving to your assistant. Check the title, dates and mystery in the Dashboard confirmation. If the assistant cannot reach the open Dashboard, you can enter the dates and mystery directly in the Intention planner.

#### Draft an intention with ChatGPT, Claude or Gemini

The Dashboard URL cannot be used as a server address in [ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) or [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). [WebMCP works inside the open page](https://developer.chrome.com/docs/ai/webmcp/compare-mcp). In an ordinary chat, leave access off and ask for a draft without names or sensitive details.

> Write a short title and one sentence for the intention “May people who are alone find companionship.” Use the second Joyful Mystery, the Visitation, from 1 through 31 May 2027. List the mystery, part and dates separately.

Review the draft. In **Intentions**, keep the current device entries, choose **Add entry** and paste the title and description. Upload replaces the entire list. Check it before confirming. Reconnect, choose **Edit** beside the new entry, select Joyful and part II, enter the dates and save. An end date requires device support.

The secure top-level page uses the browser's native WebMCP API. It provides no listening port, standalone MCP endpoint, extension, external model connection or additional installation. Browsers without support show a disabled switch. Status, counts, capabilities and package discovery are available after opt-in. The Dashboard asks before sharing private views and before acting. Controls are limited to the currently available device features. Inspect a fresh view to verify a dispatched action.

- Use smartrosary_capabilities, smartrosary_live_view, smartrosary_statistics, smartrosary_history and smartrosary_list_intentions for device capabilities, a live model and paged data.
- Use smartrosary_remote_key or smartrosary_remote_touch for one confirmed key, tap or swipe.
- Use smartrosary_dashboard_view and smartrosary_dashboard_action to work through settings, media, SD, editor, backup and Wi-Fi workflows. The user chooses local files, grants permissions and changes networks. References expire after two minutes or one use. View the dialog after opening a workflow. Never replay an interrupted action.

- `smartrosary_device_status` returns model, firmware, connection type, battery percentage and reported SD readiness.
- `smartrosary_prayer_counts` returns the last synced cumulative counts for beads, decades, rosaries, chaplets and peace rosaries. Its yearToDate field compares dated decades for each group and parts I–V since January 1 in device time. It is null without usable history. Counts reflect the stored history, which may be incomplete.
- `smartrosary_list_intention_packages` lists bundled packages by ID, language, label and size in entries.
- `smartrosary_schedule_intention` sets inclusive UTC calendar dates, a mystery and part on one existing entry. Supply its full title and optionally its one-based slot. Ambiguous matches, unsaved edits, stale entries and devices without end dates block the request. The Dashboard asks before writing, verifies the result and leaves texts, other entries, automatic selection and filtering unchanged. If confirmation fails, reconnect and inspect the schedule before trying again.
- `smartrosary_install_intention_package` takes one exact `packageId`. The Dashboard checks the target layout and asks before appending the package. A second prompt offers the declared calendar months. Existing slots keep their dates and wallpaper assignments. After restart, select a mystery and decade for each new entry. Save any local edits and check assignments after reconnecting. This tool requires record writes.

The [Pope’s prayer intentions for 2027](https://www.popesprayer.va/pray/) are available as twelve monthly entries per language. Choose the exact package ID listed by the Dashboard, such as `papal-2027-pl` for Polish. The other editions use `de`, `en`, `es`, `fr`, `it` and `pt`. The editor links to the original PDF after selecting a package. WebMCP includes the same optional `sourceUrl` in the package list and shows it when requesting confirmation. No Latin edition is listed. Never substitute another publisher, year or language.

Unknown values are null. The tools never return stored intention texts, individual history entries, files, pairing details and credentials. This limits the tools themselves. Separate browser assistant permissions may allow access to visible page content.

## History Editor

Select **History** in the dashboard menu. The [History Editor](https://drlechk.github.io/smartrosary-dashboard/#historyEditorTitle) appears directly below the activity chart. The editor uses the same dashboard session, consent, refresh and clock as History. It can also open a local `history.bin` without Bluetooth. The list starts at 20 entries per page. Use the selector below the list to show 10, 20, 50 or 100 entries. Sort the list by date, prayer, part or intention. Edit or delete individual records locally and download the original or edited file. The compact legend above the filters shows prayer colors and part shades. Toggle multiple prayer types, parts and intention states directly in the dropdowns. Each All switch selects or clears just its own group. Limit the view to today, the last 7 or 30 local calendar days, an inclusive custom date range, dated records or undated records. Reset clears all criteria. Filters affect only the list. Downloads and transfers retain all entries in file order, including hidden ones. The first row shows storage, the total number of entries and the selected period. Only the second row breaks down the selected day, week, month or year by mystery set in device time (CET/CEST). The second row and chart exclude undated records. An intention counts alongside its prayer. Both the chart and unified backups use the device copy.

**Add prayer** records a missed prayer. Choose all five parts to create five records in the draft. Review the draft, then download or transfer it.

**Refresh history** reads only the device history and its file size. The progress pill shows bytes received and the percentage of the announced file size. A local file or edited draft stays open. Use **Show device history** to switch to the refreshed copy.

**Delete Log** clears all entries on the device, including filtered-out records. The firmware recreates an empty file, so a separate New Log action is unnecessary. Both deletion and upload open a confirmation dialog that reads the current device log and offers a dated `history-backup-*.bin` download. Check the saved file before confirming the separate operation. Cancel or press Escape to keep editing without writing. The firmware truncates the device file when an upload starts, so keep the device connected until it confirms the final byte count. The toolbar also offers clock sync. Refreshing or disconnecting preserves local edits in memory until you discard them or leave the page. Five-byte records retain their original timestamp and flags when the date is unchanged.

## Intentions Editor

The automatic selection switch appears in **Settings** and **Intentions**. Either switch writes only the start-date selection preference immediately. Choose **Save Changes** for dates, durations and mystery assignments. **Refresh** first offers to save pending edits. Cancel keeps the draft open. The Dashboard reads the schedule back before confirming a save. If verification fails, your draft stays open in the current session. Keep the connection open until the operation finishes.

In **Intentions**, choose **Edit** beside a scheduled entry.
Choose **Duration from today** to fill both dates at once. **This week**
ends on Sunday and **This month** on the last day of the current month.
**One week** includes today and six more days. **One month** from 24 December
runs through 23 January. If the matching date is missing, the last day of
the shorter month is included. **Today** sets a single day. All dates use
UTC. You can change either date manually before saving. These shortcuts
require a device that reports end date support.

A new end date is inclusive through 23:59:59 UTC and enables the filter on
the rosary. Clear the end date to remove the deadline. The scheduler and
editor keep expired intentions labeled **Expired** and available to edit.

Choose **Select multiple** in the scheduler to start with an empty selection. A row’s **Delete** button preselects only that row. Check the titles and count before confirming. The Dashboard checks for changes on the device and verifies each moved entry with its original dates, mystery and part before shortening the list. The device saves the remaining list and restarts once. Wait for the restart and reconnect to verify the entries. After an interrupted transfer, read the device again before retrying.

Select **Intentions**. The [Intentions Editor](https://drlechk.github.io/smartrosary-dashboard/#intentionsEditorTitle) sits below the scheduler and uses the same connection. Start with device entries, a preset, a local editor JSON or NVS BIN file, or **Add entry**. Edit titles and descriptions, reorder entries and preview line breaks. The preview uses the connected device shape and the interface language for hyphenation. Undo restores the text before the suggestion.

Changes stay in memory across section changes, refreshes and disconnects. **Show device entries** returns to the last complete read. Save JSON to keep a local copy. BIN export and upload require a list that fits the 20,480-byte partition and the 32-entry limit. Save pending schedule changes first. Preset uploads append only and require record writes. For a monthly preset, accept or decline the dates before upload. A manually edited device list replaces the device list after confirmation and leaves the schedule attached to slot numbers. Check the assignments after reconnecting, especially after reordering entries. Older firmware without record writes requires an additional warning before a full partition upload.

The dashboard bundles a copy of `smartrosary-intentions/intentions-data.json` in `js/`. Refresh that file from the canonical catalog when presets change. The display layout and line breaking in `src/line-breaks.ts` come from SmartRosary Intentions Editor.

## Live view

After approving the Bluetooth connection, open **Overview** to follow the current prayer. The preview draws the reported beads, mystery and Peace group in the connected model's case. The screen name identifies other pages on the device. The dashboard looks up known device filenames in the wallpaper catalog. It never requests personal photos or streams screenshots. Firmware 1.79 reports the slot and brightness live. Earlier versions use the last settings reading.

While Overview is visible, the dashboard uses the firmware UI channel (`trace.set` and `state.get`). After each connection the preview waits for initial synchronization and a new UI snapshot. Devices without that channel wait for the next settings reading with a bead position. Disconnecting hides the panel. Unknown hardware IDs are omitted. Keep the display strings in `js/live-text.js` aligned with the `mysteries` entries in `smartrosary-language/fixtures/*.js`.

## Storage on a connected rosary

Overview displays both readings. History and Intentions repeat their own reading. Refresh reloads the device values. A dash means no valid result yet. Disconnecting clears the readings.

- History uses the file size of `history.bin` from BLE LIST or OPEN, excluding filesystem overhead. ESP32-01 and ESP32-C3-01 reserve 147,456 B. The supported S3 AMOLED models reserve 262,144 B.
- Intentions shows an estimate (≈) relative to the 20,480 B partition. It rebuilds the compact NVS layout of the complete device records including the name index, UTF-8 data, page headers and entry metadata. An empty list means zero content. The schedule is stored separately. Flash fragmentation, deleted records and filesystem metadata are not reported by BLE.
- Unknown board layouts show bytes only. Check the firmware partition CSVs before extending `src/storage.ts`.

## What is in this repository

- `index.html` - the static dashboard shell.
- `styles.css` - dashboard styling.
- `js/` - modular browser JavaScript for BLE, state, UI, firmware checks, backup/restore, intentions, wallpaper, charts, history, and diagnostics.
- `presets/` - bundled wallpaper preset images used by the dashboard UI.
- `test-progress.mjs` - a small Node.js smoke test for global progress helpers.
- `test-statistics.mjs` - compatibility tests for statistics and hardware-dependent settings.
- `test-intentions-entry-reader.mjs` - regression tests for complete paginated intention text reads.

## Local development

The source remains directly servable. Use the npm build below for a release.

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

## Web release

Use Node.js 22 or newer and npm.

```sh
npm ci
npm run build
npm test
python3 -m http.server 8080 --directory dist
```

Edit the TypeScript in `src/` and run `npm run compile` to refresh the checked-in browser entry for direct source hosting. The build checks that it matches and stages only public assets in `dist/`. The workflow runs on main pushes, v-prefixed tags, published releases and manual dispatch. CI uploads the static web artifact. The existing hosting configuration remains independent of this workflow.

## License and credits

Credit **SmartRosary and its contributors**. Noncommercial forks and changes are permitted with attribution. See [LICENSE](LICENSE) and [third-party credits and dependencies](README-LICENSES.md).

## Page header

The Marian emblem stays the same for every device and connection state. The help link still follows the connected model and active section.

## Prayer wallpapers

Open **Settings → Prayer wallpapers** on compatible firmware. Assign an installed image to a prayer group, the Divine Mercy Chaplet or the Rosary of Peace. Under **Individual mysteries**, choose a group and assign I–V individually. **Use group image** clears an individual override. **Factory default** restores the group assignment.

A manual selection on the device or in Wallpaper updates the current assignment. With switching disabled, the last selected wallpaper stays visible across prayers. Settings are stored on the device. Older firmware hides these controls. Fresh audio devices start with speech off and bell volume at 25%. Stored preferences take priority.

## Wallpaper gallery

In Settings, select the preview beside a prayer or individual mystery to choose from the installed images. The speaker icon shows sound on in white or mute in red. Search the Wallpapers gallery by name and combine the query with the style and category filters.

After connecting, open Wallpapers to see the images installed on this rosary. Previews and free slots match the connected screen, including portrait and landscape orientation. Select a thumbnail to preview the picture, assign a prayer or individual mystery, show it on the device or confirm deletion. Download is available only for images without a usable catalog preview. The file list opens only when you expand **Details**. Renaming stays in the list. A down arrow marks an image that needs to be downloaded for preview.

The Wallpaper gallery offers additional images by category and style. On phones, use the category dropdown. Its counts reflect the selected styles. Check Painted, Graphic or both. Under Mary, choose from 55 pilgrimage sites including Aparecida, Kibeho, La Vang, Licheń and Sydney. Under Saints, look for St. Thomas Aquinas, St. Edith Stein or St. Pier Giorgio Frassati. The catalog supplies translated names and categories. The Saints category includes the original Maximilian Kolbe portrait and a separate Auschwitz memorial. Select one image, review the device preview and choose Upload. After a successful upload, wait for the rosary to restart and reconnect to the dashboard. A device with prayer wallpaper settings can use the uploaded picture for a group or an individual mystery. Complete packages are available only in the USB installer.

## Sound and prayer settings

On AMOLED models with firmware 1.82 and an updated audio package, the
Sound theme selector displays the active theme and only installed alternatives.
The three presets are Chapel bell, Olive wood and Evening light. The prayer
wallpaper card follows the general settings. Desktop file details have a
separate prayer column. A narrow screen places the control below the file.

## Prayer wallpapers and speaker status

Open **Settings → Prayer wallpapers** or select an installed image under **Wallpaper**. The same prayer selector is available in its file row under **Details**. The file list shows group assignments
and individual overrides. Use Settings to restore the default or inherit the
group image. Switching off automatic backgrounds keeps one image in use.

In **Individual mysteries**, choose a group and tap **Intro** before I–V.
This edits the same group image used for the opening beads and inherited
by decades with no specific picture. Existing individual pictures stay assigned.

On supported SD devices the active pack supplies the group openings and
individual mystery previews in Settings. The dashboard matches the reported
style to files on the card. Opening the picker still edits the internal
assignment. Turning the pack off reveals those choices again. Intention
previews honor specific intention and decade images before using the pack.

Firmware 1.80 includes an optional four-bit `overridePages` mask in page zero
of `wall.get`. Bit zero denotes Joyful and bit three Glorious. An absent mask
requires reading all four pages. Retry incomplete reads without writing
defaults to the device. A red speaker indicates master mute, independently of
speech and bell preferences.

## Optional SD card (rectangular SD firmware)

After connection open **File browser → SD card**. The panel only appears if
the firmware advertises SD support. It shows card capacity and the counts
of voices, pictures and sound themes. Refresh after changing cards.
For larger libraries choose **Load choices**. Select **Internal voice**
or **Use prayer assignments** to restore normal device behavior. A selected
card wallpaper overrides automatic switching until a manual change.
The usual sound theme control lists the combined internal and SD themes.

Open **File browser** from the main menu. The left column offers internal
wallpapers even without a card. On a ready card, filter by picture, voice or
sound theme. Choose **Settings → Prayer wallpapers** for automatic assignment.
Open **Wallpaper → 20 Rosary mysteries** to download or switch packs.
On devices reporting `packIntro: 1`, download either style as a ZIP with
20 decade pictures and four opening pictures. Extract it, merge the Rosary
folder into the root of the microSD card and rescan the card before selecting
the style. The opening lasts until the first decade. A set of 20 still works.
To edit archives, release a dashboard USB connection before opening File Manager.
Select a thumbnail for the same actions and prayer assignments as in the
wallpaper list. The selector shows the current prayer and a count for additional
assignments. Open it to see every checked prayer. The USB File Manager opens
internal storage when the firmware advertises a flash token without a card.

1. Choose **Create SD package → Wallpaper gallery**. Select and apply
   pictures, then remove individual previews with × if needed. A ZIP with
   just pictures needs no audio catalog. Load voices and sound themes separately
   if you also want audio.
   Up to 100 images can be added per ZIP. Choose the correct screen orientation
   by connecting the corresponding rosary before creating a package.
2. Download the ZIP. Use a card reader to merge its Rosary folder into the
   root of a FAT32 card. To remove an item, delete its individual file on the
   computer. Voice files end in `.srv`, themes in `.srt`, portrait pictures
   in `.srp` and landscape pictures in `.srl`. Keep `SR1.TXT`.
3. Eject safely, insert the card and refresh. Bluetooth controls selections.
   Card files are separate from regular flash uploads and device backups.

On an unprepared FAT card, **Set up** keeps existing files. **Format** erases
all card data and requires confirmation on the physical device. Do not remove
the card until setup finishes. If the card cannot be read, internal media
remain available.

Panel previews use simulated device responses. Both orientations use the
same controls.
- de · [Light](docs/sd/sd-de-light.png) · [Dark](docs/sd/sd-de-dark.png)
- en · [Light](docs/sd/sd-en-light.png) · [Dark](docs/sd/sd-en-dark.png)
- es · [Light](docs/sd/sd-es-light.png) · [Dark](docs/sd/sd-es-dark.png)
- fr · [Light](docs/sd/sd-fr-light.png) · [Dark](docs/sd/sd-fr-dark.png)
- pl · [Light](docs/sd/sd-pl-light.png) · [Dark](docs/sd/sd-pl-dark.png)
- pt · [Light](docs/sd/sd-pt-light.png) · [Dark](docs/sd/sd-pt-dark.png)

The rectangular Rosary shows the speaker, battery, card and Bluetooth in that
order on a ready rectangular device. The card icon disappears on removal.
The separate Smart Rosary File Manager can transfer individual media over
USB with compatible SD firmware. Formatting stays on the device.

### Intention wallpapers

Open Prayer wallpapers in Settings and expand Intentions. Select a visible
installed file or an available microSD image. Automatic uses the current
mystery and then its group or the device default. The fixed wallpaper still
wins when switching is off. Only devices advertising `intentionCount` on
`wall.get` page zero provide the extra pages. Reload after replacing intentions.

The intention schedule also shows the selected wallpaper next to the entry.
Choose its thumbnail to change the picture immediately. Automatic previews
the individual mystery or group for the selected schedule. Known catalog
images have thumbnails. Custom filenames remain visible without a thumbnail.
Save date and mystery changes separately.

## Sound preview

In Settings, use Play next to Sound theme to hear the selected theme in the
browser. Select Stop or change sections to end playback. Playback uses the
installer WAV preview and needs internet access on first use. The playback
button does not write to the device or change its speaker volume.

## Wi-Fi management

In Overview, select **Manage over Wi-Fi** after Bluetooth approval. On a
device advertising wifiManage and wifiGcm, join the displayed network and
confirm in the dialog. Only the approved browser session can use the
encrypted management channel. Keep Bluetooth enabled for session control.
Settings, history, live controls, media and backups reuse the same screens.
Disconnect ends both connections. A lost session stops pending commands.
Choose packages while internet access is available. If this computer has no
other internet connection, use Wi-Fi updates to download before switching.

## Wi-Fi updates

Use the published Dashboard or a local server on localhost with a port.
Connect with Web Bluetooth, confirm on the Rosary and keep the connection
open. Overview offers **Wi-Fi updates** only for devices reporting both
wifiApp and wifiOta with a known hardware ID. USB and older devices keep
the installer link. The C3 has no Wi-Fi update transport.

Select firmware or device language. Check the target and download the
package while still online. Close the File Manager hotspot. Join the
temporary network shown in the dialog and allow local network access
when prompted. For management and updates, devices advertising wifiShared
use rosary-xxxx. Firmware 2.19 with wifiGcm uses rosary-update-xxxx. Both
use encrypted sessions without a Wi-Fi password. Keep the approved Bluetooth session open for the encrypted
transfer. Older devices use rosary-app-xxxx and the password shown.
Restart Wi-Fi in the dialog if the network expires, rejoin on the computer
and confirm installation again. The network has no internet. Leave the tab open. Internal
voice and sound pickers show which file is downloading and verify the
selection before offering Wi-Fi. The intention editor also offers Wi-Fi before
sending. The browser must permit the local WebSocket. If it blocks access,
check the installed version and use the existing installer or Companion.

The installer release ZIP must contain a matching hardware directory and
SHA256SUMS.txt. The client checks version, image length, chip and digest.
The access point accepts one session and one upload. There is no automatic
retry or fallback after an unconfirmed write. Firmware uses the inactive
slot. A failed in-place language or voice installation may need repeating.
The SD File Manager remains a separate service.


## Dashboard publication time

Before connecting, check the date and time under the project links. The dashboard reads the Last-Modified header of the deployed HTML page once and displays it in the chosen language and local time zone. If the server omits the header, the line stays hidden. This check is independent of the rosary and its firmware version.
