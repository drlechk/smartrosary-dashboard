import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { Script } from 'node:vm';

test('release includes the theme, license, local dependencies and all entry points', () => {
  new Script(readFileSync('dist/design/site.js','utf8'));
  for (const name of ['LICENSE','README-LICENSES.md','design/base.css']) assert.ok(existsSync('dist/'+name),name);
  for (const name of ["index.html"]) {
    const file = join('dist',name);
    const html = readFileSync(file,'utf8');
    assert.match(html,/design\/site\.js/);
    assert.match(html,/id="sr-mode"/);
    assert.doesNotMatch(html,/id="(?:btnDisconnect|disconnectBtn|btnBleDisconnect)"/);
    assert.equal(html.match(/id="(?:btnConnect|connectBtn|btnBleConnect)"/g)?.length,1);
    assert.ok(html.includes('sr-home" href="https://drlechk.github.io/smartrosary/" aria-label="Smart Rosary"'),name);
    for(const [,url] of html.matchAll(/<(?:script|img|link)\b[^>]*?\s(?:src|href)="([^"]+)"/g)) {
      if (/^(?:https?:|data:|\/\/|#|\$)/.test(url)) continue;
      const path = normalize(join(dirname(file),url.split('?')[0]));
      assert.ok(path.startsWith('dist/') && existsSync(path),path);
    }
  }
});

import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

async function themeHarness({ systemDark = false, saved, blocked = false } = {}) {
  const bundle = await build({
    entryPoints: ['src/theme.ts'], write: false, format: 'iife', globalName: 'theme'
  });
  const button = new EventTarget();
  button.setAttribute = (name, value) => { button[name] = value; };
  const preference = new EventTarget();
  preference.matches = systemDark;
  const root = { lang: 'de-DE', dataset: {}, classList: { toggle() {} } };
  let render;
  const context = {
    document: {
      documentElement: root, body: { classList: root.classList },
      querySelector: id => id === '#sr-mode' ? button : null, dispatchEvent() {}
    },
    matchMedia: () => preference, CustomEvent,
    MutationObserver: class {
      constructor(fn) { render = fn; }
      observe() {}
    },
    localStorage: {
      getItem() { if (blocked) throw Error('blocked'); return saved; },
      setItem(key, value) { if (blocked) throw Error('blocked'); saved = value; }
    }
  };
  runInNewContext(bundle.outputFiles[0].text, context);
  context.theme.enableTheme();
  return { button, preference, root, render, saved: () => saved };
}

test('system changes apply until the user chooses a theme, even with storage blocked', async () => {
  const { root, button, preference } = await themeHarness({ blocked: true });
  assert.equal(root.dataset.srTheme, 'light');
  preference.matches = true;
  preference.dispatchEvent(new Event('change'));
  assert.equal(root.dataset.srTheme, 'dark');
  button.dispatchEvent(new Event('click'));
  preference.dispatchEvent(new Event('change'));
  assert.equal(root.dataset.srTheme, 'light');
});

test('saved choice wins over system settings and translated labels track the next action', async () => {
  const { root, button, render, saved } = await themeHarness({ saved: 'dark' });
  assert.equal(button['aria-label'], 'Heller Modus');
  button.dispatchEvent(new Event('click'));
  assert.equal(saved(), 'light');
  assert.equal(button.title, 'Dunkler Modus');
  const translations = new Set();
  for (const lang of ['en','pl','de','fr','pt','it','la','es']) {
    root.lang = lang;
    render();
    translations.add(button['aria-label']);
    assert.equal(button.title, button['aria-label']);
  }
  assert.equal(translations.size, 8);
  root.lang = 'unknown';
  render();
  assert.equal(button.title, 'Dark mode');
});

test('history respects firmware order, all five shades and both chaplets', async () => {
  const { colorFor } = await import('../dist/design/history-colors.js');
  const { plotShades } = await import('../dist/js/chart-style.js');
  const expected = [plotShades.joyful, plotShades.luminous, plotShades.sorrowful, plotShades.glorious];
  expected.forEach((colors,i) => {
    assert.deepEqual([1,2,3,4,5].map(part => colorFor(i+1,part)), colors);
  });
  assert.equal(colorFor(5,0), '#ae8065');
  assert.equal(colorFor(6,0), '#ffffff');
  assert.equal(colorFor(7,1), '#666');
});

test('dashboard feedback follows the content grid and leaves the progress bar in the header', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  const grid = html.indexOf('<div class="grid">');
  const panel = html.indexOf('<div class="sr-messages">');
  const footer = html.indexOf('<footer');
  assert.match(header, /id="globalProg"[^>]*role="progressbar"/);
  assert.doesNotMatch(header, /transferLabel|transferValue/);
  assert.doesNotMatch(readFileSync('dist/styles.css', 'utf8'), /#globalProg/);
  assert.match(readFileSync('dist/design/base.css', 'utf8'), /#globalProg\s*\{[^}]*bottom:-1px;[^}]*height:2px;/);
  assert.ok(grid > 0 && panel > grid && footer > panel);
  for (const id of ['status', 'fileOriginWarning', 'fwUpdateBanner', 'fwWarning', 'wpFullMsg', 'rcStatus']) {
    const marker = `id="${id}"`;
    assert.equal(html.split(marker).length, 2, id);
    assert.ok(html.slice(panel, footer).includes(marker), id);
  }
  assert.match(html, /id="status" role="status"/);
});

test('device feedback follows the last content card outside the sticky header', () => {
  const html = readFileSync('dist/index.html','utf8');
  const feedback = html.indexOf('class="sr-messages"');
  assert.ok(feedback > html.lastIndexOf('class="card'));
  assert.ok(html.indexOf('id="status"') > feedback);
  assert.match(html.slice(feedback),/role="status"/);
});

test('one shared banner contains the device readings, subheadings stay plain', () => {
  const html = readFileSync('dist/index.html','utf8');
  assert.equal(html.match(/class="overview-card-head"/g)?.length,1);
  const banner = html.slice(html.indexOf('class="overview-card-head"'),html.indexOf('class="grid"'));
  for (const id of ['sectionTitle','valBattery','valDeviceTime','valRssi']) {
    assert.ok(banner.includes(`id="${id}"`));
  }
  assert.doesNotMatch(html,/sr-section-title/);
  assert.match(html,/<h3 id="lblBackupRestore">/);
});

test('storage pills report device file bytes against the board layout', async () => {
  const { storageReading } = await import('../dist/design/storage.js');
  const read = (bytes, hw = 'esp32-01') =>
    storageReading('history', bytes, hw, 'de').value.replaceAll(/\s/g, ' ');
  for (const id of ['esp32-01', 'esp32-c3-01']) assert.equal(read(73728, id), '73.728 B · 50 %');
  for (const suffix of ['1-75','1-8','1-8-portrait','1-8-landscape']) {
    assert.equal(read(131072, 'esp32-s3-touch-amoled-' + suffix), '131.072 B · 50 %');
  }
  for (const invalid of [-1, null, NaN, 0.1, Infinity]) assert.equal(read(invalid), '—');
  assert.equal(read(0), '0 B · 0 %');
  assert.equal(read(5), '5 B · <0,1 %');
  assert.equal(read(147455), '147.455 B · >99,9 %');
  assert.equal(read(147456), '147.456 B · 100 %');
  assert.equal(read(150000), '150.000 B');
  assert.equal(read(2345, 'unknown'), '2.345 B');
  for (const lang of ['en','pl','de','es','fr','pt']) {
    const {value} = storageReading('intentions', 10240, 'esp32-c3-01', lang);
    assert.match(value, /^≈ .* B · 50\s?%$/);
  }
});

test('intention usage follows the compact NVS layout, including UTF-8 and page boundaries', async () => {
  const { estimateIntentionsBytes: measure, buildIntentionsBin } = await import('../dist/js/intentions-nvs.js');
  assert.equal(measure([]), 0);
  assert.equal(measure([{title:'A'}]), null);
  const one = desc => [{title:'A', desc}];
  assert.equal(measure(one('B')), 4 * 64 + (2 + 3 + 3 + 3) * 32);
  assert.equal(measure(one('ą'.repeat(17))) - measure(one('a'.repeat(17))), 32);
  for (const size of [1,32,33,3800,4096,8100,12000]) {
    const desc = 'x'.repeat(size);
    const image = buildIntentionsBin({numIntentions:1, titles:['A'], iS:'A', descs:[desc]});
    let occupied = 0;
    for (let i=0; i<image.length; i+=32) {
      if (i<4*4096 && (i%4096<64 || image.subarray(i,i+32).some(x => x!==255))) occupied += 32;
    }
    assert.equal(measure(one(desc)), occupied);
  }
  assert.equal(measure(one('x'.repeat(20480))), null);
});

test('section links select a tab without scrolling past the dashboard banner', () => {
  const html = readFileSync('dist/index.html','utf8');
  for (const section of ['overviewTitle','historyTitle','avgTitle','intentionsTitle','wpTitle','rcTitle','settingsTitle']) {
    assert.ok(html.includes(`<span id="${section}" hidden></span>`), section);
  }
});

test('editors start collapsed below their overview with a linkable summary', () => {
  const html = readFileSync('dist/index.html','utf8');
  for (const name of ['history', 'intentions']) {
    const section = name + 'Title';
    const editor = name + 'Editor';
    const cards = [...html.matchAll(/<(?:div|details) class="card[^"]*" data-section="([^"]+)" id="([^"]+)"/g)];
    assert.deepEqual(cards.filter(match => match[1] === section).map(match => match[2]), [name + 'Card', editor]);
    const panel = html.match(new RegExp('<details [^>]*id="' + editor + '"[^>]*>'))[0];
    assert.doesNotMatch(panel, /\sopen\b/);
    assert.ok(html.split(panel)[1].trimStart().startsWith('<summary><h3 id="' + editor + 'Title"'));
    assert.ok(!html.includes('data-section="' + editor + 'Title"'));
  }
  assert.doesNotMatch(html, /id="heOffline"|data-he="Not connected"/);
  assert.match(html, /data-section="historyTitle" id="heStatus" role="status"/);
});

test('history offers four page sizes and one overall count and a separate period breakdown', async () => {
  const html = readFileSync('dist/index.html','utf8');
  const sizes = html.split('<select id="hePageSize">')[1].split('</select>')[0];
  const options = [...sizes.matchAll(/<option( selected)?>(\d+)<\/option>/g)];
  assert.deepEqual(options.map(match => Number(match[2])), [10, 20, 50, 100]);
  assert.deepEqual(options.filter(match => match[1]).map(match => match[2]), ['20']);
  const keys = [...html.matchAll(/class="pill" data-history-count="(\w+)"/g)].map(match => match[1]);
  assert.deepEqual(keys, ['nrec']);
  assert.ok(html.indexOf('id="histPeriodLabel"') > html.indexOf('data-history-count="nrec"'));
  assert.ok(html.indexOf('id="histPeriodLabel"') < html.indexOf('id="histPeriodCounts"'));
  const periodKeys = [...html.matchAll(/data-period-count="(\w+)"/g)].map(match => match[1]);
  const { i18n } = await import('../dist/js/i18n.js');
  for (const lang of ['en', 'de', 'pl', 'fr', 'es', 'pt']) {
    const { counts, legendSets } = i18n[lang].history;
    periodKeys.forEach((key, i) => assert.ok(counts[key] ?? legendSets[i-1], lang + ' ' + key));
  }
});

test('the Marian emblem stays independent of hardware and orientation', () => {
  const page = readFileSync('dist/index.html','utf8');
  assert.match(page, /class="sr-mini"[^]*?class="sr-marian" src="favicon.svg"/);
  assert.doesNotMatch(page, /class="sr-connected"/);
  assert.doesNotMatch(readFileSync('dist/design/site.js','utf8'), /sr-connected/);
});

test('the editor has a two-row legend above the filters and the chart belongs only to History', () => {
  const html = readFileSync('dist/index.html','utf8');
  const editor = html.split('id="historyEditor"')[1].split('</details>')[0];
  const legend = editor.split('id="heFilters"')[0];
  assert.equal(legend.match(/class="legend-row"/g)?.length, 2);
  assert.doesNotMatch(editor, /<canvas/);
  const card = html.match(/<div [^>]*id="historyCard"[^>]*>/)[0];
  assert.match(card, /data-section="historyTitle"/);
  assert.doesNotMatch(card, /data-shared/);
  assert.equal(html.match(/id="histChart"/g)?.length, 1);
});

test('last mystery uses the history shade for each stats name and part', async () => {
  const { lastMysteryColor, entryColor } = await import('../dist/design/history-colors.js');
  const sets = ['None','Joyful','Luminous','Sorrowful','Glorious'];
  for (const [kind,set] of sets.entries()) {
    for (let part = 1; part <= 5; part++) {
      assert.equal(lastMysteryColor(set,part),entryColor(kind,part));
    }
  }
  assert.equal(lastMysteryColor('Joyful',5),'#305f96');
  assert.equal(lastMysteryColor('Chaplet',0),'#ae8065');
  assert.equal(lastMysteryColor('Peace',0),'#ffffff');
  for (const [set,index] of [['None',0],['Unknown',3],['Glorious',6],['Joyful',0],['Joyful',1.5],[]]) {
    assert.equal(lastMysteryColor(set,index),null);
  }
});

test('intentions editor round-trips standalone JSON, Unicode text and multi-page NVS blobs', async () => {
  const { buildIntentionsBin, parseIntentionsBin } = await import('../dist/js/intentions-nvs.js');
  const { readIntentions, exportIntentions } = await import('../dist/js/intentions-model.js');
  const entries = [{ title: 'Für Łódź', desc: 'Für den Frieden.\n'.repeat(310) }, { title: 'Paix', desc: '' }];
  const payload = exportIntentions(entries);
  assert.deepEqual(readIntentions(payload), entries);
  const bin = buildIntentionsBin(payload);
  assert.equal(bin.length, 20480);
  assert.deepEqual(parseIntentionsBin(bin), entries);
  bin[1024] ^= 1;
  assert.throws(() => parseIntentionsBin(bin));
  assert.throws(() => parseIntentionsBin(new Uint8Array(20480)));
  assert.throws(() => readIntentions({ titles: ['Missing description'], descs: [] }));
  assert.throws(() => readIntentions({ entries: Array(33).fill(entries[0]) }));
  assert.throws(() => readIntentions({ entries: [{ start: 123, set: 1, part: 2 }] }));
  const schedule = { auto: false, starts: [123, 456], sets: [1, 2], parts: [4, 5] };
  const imported = readIntentions({ ...payload, scheduler: schedule });
  assert.deepEqual(exportIntentions(imported, false).scheduler, schedule);
});

test('each bundled intention preset fits the device and preview supports all six languages', async () => {
  const { estimateIntentionsBytes } = await import('../dist/js/intentions-nvs.js');
  const { readIntentions, previewShape } = await import('../dist/js/intentions-model.js');
  const { intentionLabel } = await import('../dist/js/intentions-messages.js');
  const { suggest } = await import('../dist/design/line-breaks.js');
  const { items } = JSON.parse(readFileSync('dist/js/intentions-data.json', 'utf8'));
  assert.ok(items.length);
  for (const item of items) {
    const rows = readIntentions(item);
    assert.equal(rows.length, item.count);
    assert.ok(estimateIntentionsBytes(rows) > 0);
  }
  const html = readFileSync('dist/index.html', 'utf8');
  for (const lang of ['en', 'de', 'pl', 'fr', 'es', 'pt']) {
    for (const [,key] of html.matchAll(/data-ie="(\w+)"/g)) assert.ok(intentionLabel(lang, key));
    assert.match(suggest('abcdefghij '.repeat(8), lang, 45, text => text.length * 10), /\n/);
  }
  assert.equal(previewShape('esp32-s3-touch-amoled-1-8-landscape'), 'landscape');
  assert.equal(previewShape('esp32-01'), 'round');
});

import { liveModel, liveWallpaper } from '../dist/js/live-view.js';
import { BleClient } from '../dist/js/ble.js';

test('live view uses the connected board and supports compact settings without UI events', () => {
  for (const [hardwareId, size] of [
    ['esp32-01', [240, 240]],
    ['esp32-c3-01', [240, 240]],
    ['esp32-s3-touch-amoled-1-75', [466, 466]],
    ['esp32-s3-touch-amoled-1-8-portrait', [368, 448]],
    ['esp32-s3-touch-amoled-1-8-landscape', [448, 368]],
  ]) {
    const settings = { hardwareId, mystery: { pos: 2, part: 1, beadIndex: 2 }, language: { id: 'de' } };
    const view = liveModel(settings, null, 'en');
    assert.deepEqual([view.width, view.height], size);
    assert.deepEqual(view.leds.slice(0, 4), [1, 1, 2, 0]);
    assert.equal(view.short, 'Lichtreiche');
    assert.match(view.description, /Taufe/);
  }
  assert.equal(liveModel({ hardwareId: 'esp32-01' }), null);
  assert.equal(liveModel({ hardwareId: 'unknown', mystery: { beadIndex: 0 } }), null);
});

test('live UI flags override settings and distinguish Peace from Chaplet at position five', () => {
  const settings = { hardwareId: 'esp32-01', mystery: { pos: 1, beadIndex: -1 } };
  const flags = { mystery_pos: 5, bead_index: 2, bead_state: '48' + '0'.repeat(28) };
  const chaplet = liveModel(settings, { flags }, 'en');
  assert.equal(chaplet.count, 59);
  assert.deepEqual(chaplet.leds.slice(0, 4), [1, 0, 2, 0]);
  assert.equal(chaplet.title, 'Chaplet');
  const peace = liveModel(settings, { flags: { ...flags, rosary_type: 'peace', bead_index: 14 } }, 'de');
  assert.equal(peace.count, 22);
  assert.equal(peace.group, 5);
  assert.equal(peace.description, 'Gegrüßet seist du, Maria');
  assert.equal(peace.title, 'Friedenskorone');
});

test('live tracking recovers short notifications and detaches on exit', async t => {
  const client = new BleClient();
  const ui = new EventTarget();
  const writes = [], states = [];
  client.device = { gatt: { connected: true } };
  client.consentOk = true;
  client.chUi = ui;
  client.chCtrl = { writeValue: async data => {
    assert.equal(data[0], 0x70);
    writes.push(JSON.parse(new TextDecoder().decode(data.slice(1))));
  }};
  const state = { screen: 'rosary', flags: { bead_index: 4 } };
  const bytes = new TextEncoder().encode(JSON.stringify({ ok: true, event: 'state.changed', state }));
  ui.startNotifications = async () => {};
  ui.readValue = async () => bytes;
  const stop = client.watchUiState(value => states.push(value), () => false);
  t.after(stop);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(writes, [{ cmd: 'trace.set', enabled: true }, { cmd: 'state.get' }]);
  ui.value = bytes.slice(0, 20);
  ui.dispatchEvent(new Event('characteristicvaluechanged'));
  await new Promise(resolve => setTimeout(resolve, 350));
  assert.deepEqual(states, [state]);
  stop();
  assert.deepEqual(writes.at(-1), { cmd: 'trace.set', enabled: false });
  ui.value = bytes.slice();
  ui.dispatchEvent(new Event('characteristicvaluechanged'));
  assert.equal(states.length, 1);
});

test('history period pills count records within the plotted half-open interval', async () => {
  const { historyCounts, rowsInPeriod } = await import('../dist/js/history-summary.js');
  const start = new Date('2026-12-01T00:00:00Z');
  const end = new Date('2027-01-01T00:00:00Z');
  const rows = [
    { date: new Date(+start - 1), dec: 1 },
    { date: start, dec: 2, pk: 2, intent: true },
    { date: start, dec: 0, pk: 5 },
    { date: new Date(+end - 1), dec: 0, pk: 6, intent: true },
    { date: end, dec: 1 },
    { dec: 0, pk: 6 },
  ];
  const period = historyCounts(rowsInPeriod(rows, start, end));
  assert.deepEqual(period, { nrec: 3, none: 0, joyful: 0, sorrowful: 0, glorious: 0, luminous: 1, chaplets: 1, peaceRosaries: 1, intentions: 2 });
  assert.equal(historyCounts(rows).nrec, 6);
  const split = historyCounts([0,1,1,3,3,3,4,4,4,4,2,2,2,2,2].map(pk => ({pk, dec: 1})));
  assert.deepEqual([split.none, split.joyful, split.sorrowful, split.glorious, split.luminous], [1,2,3,4,5]);
  assert.equal(historyCounts(rowsInPeriod(rows, end, end)).nrec, 0);
  const html = readFileSync('dist/index.html','utf8');
  assert.deepEqual([...html.matchAll(/data-period-count="(\w+)"/g)].map(m => m[1]), Object.keys(period));
});

test('statistics and history share seven colors in display order and five distinct shades', async () => {
  const { legendColors, partSets, plotColor, plotShades } = await import('../dist/js/chart-style.js');
  assert.deepEqual(partSets, ['none', 'joyful', 'sorrowful', 'glorious', 'luminous']);
  assert.deepEqual([0,1,3,4,2,5,6].map(kind => plotColor(kind, 3)), legendColors);
  assert.equal(legendColors[6], '#ffffff');
  for (const shades of Object.values(plotShades)) {
    assert.equal(new Set(shades).size, 5);
    const brightness = shades.map(hex => hex.slice(1).match(/../g).reduce((sum, h) => sum + parseInt(h, 16), 0));
    assert.deepEqual(brightness, [...brightness].sort((a,b) => b-a));
  }
});

test('live view ignores saved positions during handshake and while awaiting a new UI snapshot', async () => {
  const { buildSync } = await import('esbuild');
  const code = buildSync({
    entryPoints: ['js/live-view.js'], bundle: true, write: false, globalName: 'preview',
  }).outputFiles[0].text;
  const events = new EventTarget();
  const root = {
    hidden: true, closest: () => null,
    querySelector: () => ({ parentElement: { closest: () => ({}) } }),
  };
  events.getElementById = () => root;
  const { initLiveView } = runInNewContext(code + '\npreview', {
    document: events, ResizeObserver: class { observe() {} },
  });
  let watches = 0;
  const client = {
    device: {gatt: {connected: true}}, consentOk: true, chUi: {},
    watchUiState() { watches++; return () => watches--; },
  };
  const live = initLiveView(client, () => 'de', () => false);
  const saved = {hardwareId: 'esp32-01', mystery: {beadIndex: 12, pos: 1, part: 3}};
  for (let connection = 0; connection < 2; connection++) {
    live.settings(saved);
    assert.equal(watches, 0);
    assert.ok(root.hidden);
    live.ready();
    live.settings(saved);
    assert.equal(watches, 1);
    assert.ok(root.hidden);
    events.dispatchEvent(new Event('sr-hardware'));
    assert.equal(watches, 0);
  }
  client.chUi = null;
  client.watchUiState = () => null;
  live.settings(saved);
  live.ready();
  assert.ok(root.hidden);
});

test('both automatic selection controls use the settings switch and start disabled', () => {
  const html = readFileSync('dist/index.html','utf8');
  for (const id of ['swIntentionsAuto','intentionsAuto']) {
    assert.match(html, new RegExp('<label class="switch">\\s*<input type="checkbox" role="switch" id="' + id + '"[^>]* disabled>'));
  }
});

test('ring edges leave a uniform two-pixel gap around unequal slices', async () => {
  const { ringSlice } = await import('../dist/js/charts.js');
  const edges = [], arcs = [];
  const path = {
    lineTo() {},
    quadraticCurveTo(x,y) { edges.push([x,y]); },
    arc(...args) { arcs.push(args); }, closePath() {}, moveTo() {},
  };
  for (const [a,b] of [[-2,0],[0,0.3],[0.3,4]]) {
    edges.length = 0;
    ringSlice(path, 60, 100, a, b, false);
    for (const [i, [x,y]] of edges.entries()) {
      const angle = i === 0 || i === 3 ? a : b;
      assert.ok(Math.abs(Math.abs(x*Math.sin(angle)-y*Math.cos(angle))-1) < 1e-8);
    }
  }
  edges.length = 0;
  ringSlice(path, 60, 100, 0, Math.PI*2, true);
  assert.equal(edges.length, 0, 'a complete ring has no radial seam');
  ringSlice(path, 60, 100, 0, 0.0001, false);
  for (const [,,,a,b,reverse] of arcs.slice(-2)) assert.ok(reverse ? a > b : b > a);
});

test('the connection screen only releases the dashboard for the current session', async () => {
  const { buildSync } = await import('esbuild');
  const code = buildSync({ entryPoints:['js/connection-screen.js'], bundle:true,
    write:false, format:'iife', globalName:'view' }).outputFiles[0].text;
  const elements = {
    dashboardSplash: {open:true, dataset:{}, querySelector:()=>bar, close(){this.open=false;}},
    splashTools: {children:[], append(){}, contains:()=>false},
    splashConsent: {hidden:true}, consentScreen: {}, splashUSB: {},
    splashStatus: {dataset:{}}, splashConnect: {focus(){}}, connectBtn: {focus(){}},
    langSelect: {addEventListener(){}}
  };
  const bar = {};
  const ctx = { navigator:{bluetooth:{requestDevice(){}}}, window:{isSecureContext:true},
    document:{documentElement:{lang:'de'}, getElementById:id=>elements[id], querySelector:()=>({append(){}})} };
  new Script(code).runInNewContext(ctx);
  const {dashboardSplash, splashConnect, splashStatus} = elements;
  const request = () => ctx.view.reportConnection(0, 'statusRequestingDevice');
  await ctx.view.initConnectionScreen(request, request);
  assert.equal(splashConnect.textContent, 'Verbinden');
  assert.equal(bar.hidden, true);
  for (const [lang, label] of Object.entries({en:'Allow', de:'Erlauben', pl:'Zezwól', fr:'Autoriser', es:'Permitir', pt:'Permitir'})) {
    ctx.document.documentElement.lang = lang;
    ctx.view.showConnection();
    splashConnect.onclick();
    assert.equal(elements.splashConsent.hidden, true);
    ctx.view.reportConnection(10, 'statusAwaitingConsent');
    assert.equal(elements.splashConsent.hidden, false);
    assert.ok(splashStatus.textContent.includes(label));
    assert.equal(elements.consentScreen.src, 'design/consent/' + lang + '.webp');
    assert.doesNotMatch(splashStatus.textContent, /USB/);
    ctx.navigator.serial = {requestPort(){}};
    ctx.view.showConnection();
    assert.equal(elements.splashUSB.hidden, false);
    elements.splashUSB.onclick();
    assert.equal(elements.splashConsent.hidden, true);
    ctx.view.reportConnection(10, 'statusAwaitingConsent');
    assert.equal(elements.splashConsent.hidden, false);
    assert.ok(splashStatus.textContent.includes(label));
    assert.match(splashStatus.textContent, /USB/);
    assert.equal(elements.consentScreen.src, 'design/consent/usb/' + lang + '.webp');
    ctx.view.reportConnection(15, 'statusDeviceConnected');
    assert.equal(elements.splashConsent.hidden, true);
    ctx.view.showConnection();
    elements.splashUSB.onclick();
    ctx.view.reportConnection(10, 'statusAwaitingConsent');
    delete ctx.navigator.serial;
    ctx.view.showConnection('Cancelled');
    assert.equal(elements.splashConsent.hidden, true);
  }
  ctx.document.documentElement.lang = 'de';
  ctx.view.showConnection();
  ctx.view.reportConnection(10, 'statusAwaitingConsent');
  ctx.view.reportConnection(75, 'statusLoadingHistory');
  assert.equal(elements.splashConsent.hidden, true);
  ctx.view.reportConnection(88);
  ctx.view.reportConnection(78);
  assert.match(splashStatus.textContent, /Gebetsverlauf.*88 %/);
  assert.equal(bar.value, 88);
  assert.equal(splashConnect.hidden, true);
  await assert.rejects(ctx.view.revealDashboard(()=>false), /Connection lost/);
  assert.equal(dashboardSplash.open, true);
  ctx.view.showConnection('Retry');
  assert.equal(splashConnect.hidden, false);
  assert.equal(splashStatus.textContent, 'Retry');
  ctx.view.reportConnection(0, 'statusRequestingDevice');
  assert.equal(bar.value, 0);
  await ctx.view.revealDashboard(()=>true);
  assert.equal(bar.value, 100);
  assert.equal(dashboardSplash.open, false);
});

test('failed Bluetooth consent writes and dropped connections release the handshake', async () => {
  const { BleClient, UUID } = await import('../js/ble.js');
  const client = new BleClient();
  const status = new EventTarget();
  status.startNotifications = async () => {};
  const control = {writeValue:async()=>{throw Error('Write rejected');}};
  client.server = {getPrimaryService:async()=>({getCharacteristic:async id=>id===UUID.STATUS ? status : control})};
  await assert.rejects(client.requestConsent(), /Write rejected/);
  control.writeValue = async()=>{client.dispatchEvent(new Event('disconnected'));};
  await assert.rejects(client.requestConsent(), {name:'NotAllowedError'});
  assert.equal(client.consentOk,false);
});

test('prayer wallpaper settings distinguish seven groups and five individual mysteries', async () => {
  const { checkedPage } = await import('../js/prayer-wallpapers.js');
  const group = {ok:true,enabled:false,page:0,files:['/a','/b','/c','/d','/e','/02_jezus.bin','/05_medjugorje.bin']};
  assert.equal(checkedPage(group,0).enabled,false);
  assert.throws(()=>checkedPage(group,1));
  assert.throws(()=>checkedPage({...group,files:[]},0));
  assert.throws(()=>checkedPage({...group,ok:false},0));
  const parts={...group,page:1,files:['','','/own.bin','','']};
  assert.equal(checkedPage(parts,1).files[2],'/own.bin');
});

test('mobile browser handoff preserves language and section without passing extra intent data', async () => {
  const { buildSync } = await import('esbuild');
  const code = buildSync({entryPoints:['js/browser-access.js'],bundle:true,
    write:false,format:'iife',globalName:'access'}).outputFiles[0].text;
  const ctx = {URL, URLSearchParams};
  new Script(code).runInNewContext(ctx);
  const {mobileBrowser, destinations, handoffBrowser} = ctx.access;
  for (const supported of [true,false]) {
    assert.equal(handoffBrowser({userAgent:'Android SamsungBrowser/29.0'},supported),'Chrome');
    assert.equal(handoffBrowser({userAgentData:{brands:[{brand:'Samsung Internet'}]}},supported),'Chrome');
  }
  assert.equal(handoffBrowser({userAgent:'Android SAMSUNG SM-S921B Chrome/140'},true),null);
  assert.equal(handoffBrowser({userAgent:'iPhone Bluefy'},true),null);
  for (const userAgent of ['Android Firefox','HUAWEI HarmonyOS','MiuiBrowser','Android wv'])
    assert.equal(mobileBrowser({userAgent}), 'Chrome');
  assert.equal(mobileBrowser({platform:'MacIntel',maxTouchPoints:5}), 'Bluefy');
  assert.equal(mobileBrowser({userAgent:'iPhone Safari'}), 'Bluefy');
  assert.equal(mobileBrowser({platform:'MacIntel',maxTouchPoints:0}), null);
  const page = new URL('https://example.org/dashboard/?unused=private#settingsTitle');
  const ios = destinations('Bluefy',page,'de');
  assert.equal(new URL(ios.open).searchParams.get('url'),'https://example.org/dashboard/?lang=de#settingsTitle');
  assert.match(ios.download,/apps.apple.com\/app\/id1492822055/);
  page.hash = '#Intent;package=unrelated;end';
  const android = destinations('Chrome',page,'pl');
  assert.match(android.open,/^intent:\/\/example.org\/dashboard\/\?lang=pl#Intent;scheme=https;package=com.android.chrome;/);
  assert.ok(android.open.includes(encodeURIComponent(android.download)));
  assert.doesNotMatch(android.open,/unrelated|private/);
  const selected = new URL('https://example.org/?wallpaper=jp2-graphic&private=1#wpTitle');
  assert.equal(destinations('Chrome',selected,'pl').url,'https://example.org/?lang=pl&wallpaper=jp2-graphic#wpTitle');
  // A browser Location, unlike URL, exposes search but no searchParams.
  const {origin,pathname,search,hash} = selected;
  assert.equal(destinations('Chrome',{origin,pathname,search,hash},'pl').url,'https://example.org/?lang=pl&wallpaper=jp2-graphic#wpTitle');
  selected.searchParams.set('wallpaper',';end');
  assert.doesNotMatch(destinations('Chrome',selected,'pl').url,/wallpaper/);
});

test('live clock advances from the device sample across midnight and rejects uptime', async () => {
  const { liveTime } = await import('../js/live-view.js');
  const epoch = Date.parse('2026-12-16T23:59:59+01:00') / 1000;
  assert.equal(liveTime(epoch, 0), '23:59:59');
  assert.equal(liveTime(epoch, 2040), '00:00:01');
  assert.equal(liveTime(Date.parse('2026-06-01T10:00:00Z') / 1000, 0), '12:00:00');
  for(const time of [undefined, null, 0, 3600, 4102444801, NaN]) assert.equal(liveTime(time, 0), '');
});

test('live backgrounds use device order, exact catalog matches and current brightness', () => {
  const settings = {wallpaper:{imageIndex:0, brightness:64}};
  const catalog = {
    deviceFiles:['/01_fatima.bin','/kolbe-g.bin','/photo.bin','../fatima.bin'].map(name=>({name})),
    presets:[{id:'fatima',fullUrl:'a'}, {id:'kolbe-graphic',fullUrl:'b'}]
  };
  const lookup = (index, brightness) => liveWallpaper(settings, {flags:{
    wallpaper_index:index,wallpaper_brightness:brightness
  }}, catalog);
  assert.deepEqual(lookup(), {url:'a',opacity:.64});
  assert.deepEqual(lookup(1,48), {url:'b',opacity:.48});
  for (const i of [-1,2,3,4]) assert.equal(lookup(i),null);
  assert.equal(lookup(0,0),null);
  assert.equal(liveWallpaper({},null,catalog),null);
});

test('wall.get skips only confirmed inherited pages and supports legacy devices', async () => {
  const { inheritsPage } = await import('../js/prayer-wallpapers.js');
  const pages = [1,2,3,4];
  assert.deepEqual(pages.filter(i=>inheritsPage(0,i)), pages);
  assert.deepEqual(pages.filter(i=>inheritsPage(9,i)), [2,3]);
  for (const mask of [undefined, null, '0', 16, -1, 15]) assert.ok(!pages.some(i=>inheritsPage(mask,i)));
});

test('recover brightness from compact BLE packets without guessing or mixing devices', async () => {
  const { completeBrightness } = await import('../dist/js/brightness.js');
  const ids = [];
  const client = {chUi:{}, chCtrl:{}, requestUiCommand:async (cmd,{id})=>{
    assert.equal(cmd,'ui.get');
    ids.push(id);
    return {ok:true, widget:{id,value:id.includes('display')?72:0}};
  }};
  const data = {device:'a',compact:true,wallpaper:{imageIndex:4}};
  await completeBrightness(data,client);
  assert.deepEqual(data.display,{brightness:72});
  assert.deepEqual(data.wallpaper,{imageIndex:4,brightness:0});
  await completeBrightness(data,client);
  await completeBrightness({requireConsent:true},client);
  assert.deepEqual(ids,['settings.display.brightness','settings.wallpaper.brightness']);
  const poll = {device:'a',display:{brightness:0}};
  await completeBrightness(poll,null,data);
  assert.equal(poll.display.brightness,0);
  assert.equal(poll.wallpaper.brightness,0);
  const other = {device:'b'};
  await completeBrightness(other,{...client,requestUiCommand:async()=>({ok:true,widget:{id:'wrong',value:88}})},data);
  assert.equal(other.display,undefined);
  assert.equal(other.wallpaper,undefined);
});

test('update links open an existing Rosary on the Bluetooth firmware tab', async () => {
  const { getInstallerUrl } = await import('../js/firmware-update.js');
  const url = new URL(getInstallerUrl('pl'));
  assert.equal(url.searchParams.get('setup'), 'existing');
  assert.equal(url.searchParams.get('lang'), 'pl');
  assert.equal(url.hash, '#otaFwBox');
});

test('wallpaper search ignores accents, case and device filename separators', async () => {
  const { normalizeSearch } = await import('../design/gallery.js');
  assert.equal(normalizeSearch('FÁTIMA'), 'fatima');
  assert.equal(normalizeSearch('Częstochowa'), 'czestochowa');
  assert.equal(normalizeSearch('Jan-Paweł_II'), 'jan pawel ii');
  assert.equal(normalizeSearch('Međugorje'), 'medugorje');
});

test('audio status precedes the battery and Bluetooth in the live view', () => {
  const html = readFileSync('dist/index.html','utf8');
  const icons = html.split('class="live-icons">')[1].split('</div>')[0];
  assert.match(icons,/id="liveMuted"[\s\S]*id="liveBattery"[\s\S]*id="liveSD"[\s\S]*id="liveBluetooth"/);
  assert.match(html,/id="speakerMuted".*volume-on.*volume-off.*\n\s*<span class="overview-status-sep"/);
});

test('preview follows device orientation, language and resolved schedule', async () => {
  const {previewShape} = await import('../dist/js/intentions-model.js');
  assert.equal(previewShape(' ESP32-S3-Touch-AMOLED-1-8 '), 'portrait');
  assert.equal(previewShape('esp32-s3-touch-amoled-1-8-portrait'), 'portrait');
  assert.equal(previewShape('esp32-s3-touch-amoled-1-75'), 'round');
  const html = readFileSync('dist/index.html','utf8');
  assert.match(html,/design\/intention-reader\.js/);
  assert.match(html,/id="ieReader"/);
  const reader = readFileSync('dist/design/intention-reader.js','utf8');
  new Script(reader);
  assert.match(reader,/Lichtreiche/);
  assert.match(reader,/Módl się/);
});

test('intention wallpapers use bounded pages, retain slot identity and allow inheritance', async () => {
  const { checkedPage, intentionPages } = await import('../js/prayer-wallpapers.js');
  assert.equal(intentionPages(undefined),0);
  assert.equal(intentionPages(0),0);
  assert.equal(intentionPages(32),8);
  assert.throws(()=>intentionPages(33));
  const root = {ok:true,enabled:true,page:0,files:Array(7).fill('')};
  assert.equal(checkedPage(root,0),root);
  assert.throws(()=>checkedPage({...root,intentionCount:-1},0));
  const page = {ok:true,enabled:true,page:6,titles:['Ä','B'],tokens:['ab','cd'],files:['','sd:fatima']};
  assert.equal(checkedPage(page,6,6),page);
  for (const bad of [{tokens:['ab']},{titles:[]},{files:['']},{tokens:['ab',null]}])
    assert.throws(()=>checkedPage({...page,...bad},6,6));
  assert.throws(()=>checkedPage(page,6,4));
});

test('schedule shows the inherited mystery before its group', async () => {
  const { scheduledWallpaper } = await import('../js/prayer-wallpapers.js');
  const pages = [{files:['/default.bin','/group.bin']},{files:['','/second.bin']}];
  assert.equal(scheduledWallpaper(pages,1,2),'/second.bin');
  assert.equal(scheduledWallpaper(pages,1,1),'/group.bin');
  assert.equal(scheduledWallpaper(pages,0,0),'/default.bin');
  const pack = {files:{'1-0':'sd:joy0','1-1':'sd:joy1','1-2':'sd:joy2'}};
  assert.equal(scheduledWallpaper(pages,1,0,pack),'sd:joy0');
  assert.equal(scheduledWallpaper(pages,1,1,pack),'sd:joy1');
  assert.equal(scheduledWallpaper(pages,1,2,pack),'/second.bin');
  assert.equal(scheduledWallpaper(pages,1,3,pack),'/group.bin');
});

test('device formats and feedback follow reported capabilities',async()=>{
  const {validFormat, formatStamp, feedbackKind} = await import('../js/display-format.js');
  const stamp = new Date('2026-12-30T23:05:06Z');
  assert.equal(formatStamp(stamp,0), '31.12.2026 00:05');
  assert.equal(formatStamp(stamp,1), '31.12.2026 12:05 AM');
  assert.equal(formatStamp(stamp,2), '12/31/2026 00:05');
  assert.equal(formatStamp(new Date('2026-12-31T11:05Z'),3),'12/31/2026 12:05 PM');
  for(const fmt of [null,undefined,'1',true,4,-1])assert.equal(validFormat(fmt),false);
  assert.equal(feedbackKind({hardwareId:'esp32-01', haptic:true}),null);
  assert.equal(feedbackKind({hardwareId:'esp32-c3-01', haptic:false}),'motor');
  assert.equal(feedbackKind({hardwareId:'esp32-c3-01', feedbackMode:'none'}),null);
  for(const id of ['1-75','1-8-portrait','1-8-landscape']){
    const hardwareId='esp32-s3-touch-amoled-'+id;
    assert.equal(feedbackKind({hardwareId,haptic:true}),null);
    assert.equal(feedbackKind({hardwareId,feedbackMode:'audio'}),'audio');
  }
});

test('intention preview uses a black screen behind the coloured controls', () => {
  const reader = readFileSync('dist/design/intention-reader.js', 'utf8');
  assert.match(reader, /:host\{[^}]*background:#000\}/);
  assert.match(reader, /footer\{[^}]*color:#09131f;background:#c4b1f5/);
});

test('end dates include the selected UTC day and legacy deadlines keep their cutoff', () => {
  const ctx = {};
  new Script(readFileSync('dist/design/intentions-expiry.js', 'utf8')).runInNewContext(ctx);
  const {valid, expired, text, endOfDay} = ctx.IntentionExpiry;
  assert.equal(endOfDay(NaN), 0);
  for (const day of [Date.UTC(2028,1,29), Date.UTC(2026,11,31), Date.UTC(2099,11,31)]) {
    const last = endOfDay(day);
    assert.equal(last, day / 1000 + 86399);
    assert.ok(valid(day / 1000, last));
    assert.equal(expired(last, true, day + 86399999), false);
    assert.equal(expired(last, true, day + 86400000), true);
  }
  const end = Date.UTC(2027, 1, 1) / 1000;
  assert.ok(valid(end, 0) && valid(0, end) && valid(end - 86400, end));
  for (const invalid of [-1, end - 1, end, 'invalid', 4102444801]) assert.equal(valid(end, invalid), false);
  assert.equal(expired(end, true, end * 1000 - 1), false);
  assert.equal(expired(end, true, end * 1000), true);
  assert.equal(expired(end, false, end * 1000), false);
  assert.equal(expired(0, true, end * 1000), false);
  for (const lang of ['en','de','pl','es','fr','it','pt','la']) assert.ok(text(lang).tag && text(lang).hint.includes('23:59:59 UTC'));
});

test('duration shortcuts fill both UTC dates including short months and Sundays', () => {
  const ctx = {};
  new Script(readFileSync('dist/design/intentions-expiry.js', 'utf8')).runInNewContext(ctx);
  const {periodDates, text} = ctx.IntentionExpiry;
  for (const [period, first, last] of [
    ['today', '2099-12-31', '2099-12-31'],
    ['thisWeek', '2026-12-27', '2026-12-27'],
    ['thisWeek', '2026-12-28', '2027-01-03'],
    ['oneWeek', '2026-12-24', '2026-12-30'],
    ['thisMonth', '2028-02-05', '2028-02-29'],
    ['oneMonth', '2026-12-24', '2027-01-23'],
    ['oneMonth', '2028-01-31', '2028-02-29'],
    ['oneMonth', '2027-01-31', '2027-02-28'],
  ]) {
    const dates = periodDates(period, new Date(first + 'T23:59:59Z'));
    assert.equal(dates.start, Date.parse(first));
    assert.equal(dates.end, Date.parse(last));
    for (const lang of ['en','de','pl','es','fr','it','pt','la']) {
      assert.ok(text(lang).duration && text(lang)[period]);
    }
  }
  assert.equal(periodDates('oneMonth', new Date('2099-12-31')), null);
  assert.equal(periodDates('unknown'), null);
});

import { deviceStatus, prayerCounts, scheduleInput } from '../js/webmcp.js';

test('the deployed WebMCP module and skill agree with the installed repository revision', () => {
  const source = readFileSync(new URL(import.meta.resolve('smartrosary-mcp')), 'utf8');
  for (const file of ['js/webmcp.js','dist/js/webmcp.js'])
    assert.equal(readFileSync(file,'utf8').split('\n').slice(1).join('\n'),source);
  const names = text => [...new Set(text.match(/smartrosary_[a-z_]+/g))].sort();
  const tools = names(readFileSync('node_modules/smartrosary-mcp/skills/smartrosary-webmcp/SKILL.md','utf8'))
    .filter(name=>name!=='smartrosary_pair');
  assert.deepEqual(names(source),tools);
  const bundle = readFileSync('dist/js/main.js','utf8');
  for (const name of tools) assert.ok(bundle.includes(name),name);
});

test('WebMCP schedules one intention with strict inclusive UTC dates and firmware mystery IDs', () => {
  const request = { title:'Grudzień 2026', slot:2, startDate:'2026-12-01', endDate:'2026-12-31', mystery:'luminous', part:2 };
  assert.deepEqual(scheduleInput(request), { title:request.title, slot:2, start:Date.UTC(2026,11,1)/1000,
    end:Date.UTC(2027,0,1)/1000-1, set:2, part:2 });
  for (const [i,mystery] of ['joyful','luminous','sorrowful','glorious'].entries()) {
    const one = scheduleInput({ ...request, mystery, startDate:'2028-02-29', endDate:'2028-02-29' });
    assert.equal(one.set,i+1);
    assert.equal(one.end-one.start,86399);
  }
  for (const invalid of [{slot:0},{slot:33},{part:'2'},{part:0},{part:6},{title:' '},{title:'a\nb'},
    {force:true},{auto:true},{mystery:'none'},{startDate:'2026-02-29'},{endDate:'2026-11-30'},
    {endDate:'2026-12-31T12:00Z'},{endDate:'2100-01-01'}]) {
    assert.throws(()=>scheduleInput({...request,...invalid}),/Invalid schedule/);
  }
});

test('WebMCP uses explicit projections and distinguishes missing data from zero', () => {
  const settings = {hardwareId:'esp32-01', fwVersion:'2.17', appPairing:{secret:'private'}, wifi:'private'};
  assert.deepEqual(deviceStatus(settings, 'usb', 0, false), {
    hardware:'esp32-01', firmware:'2.17', connection:'usb', batteryPercent:0, sdReady:false
  });
  assert.deepEqual(deviceStatus({hardwareId:'user name', fwVersion:'<script>'}, undefined, -1), {
    hardware:null, firmware:null, connection:'bluetooth', batteryPercent:null, sdReady:null
  });
  assert.deepEqual(prayerCounts({beads:0, decades:-1, rosaries:7, chaplets:'private', history:[]}), {
    beads:0, decades:null, rosaries:7, chaplets:null, peaceRosaries:null
  });
});

test('package months use the declared year, including leap day and the December boundary',async()=>{
  const {packageDates}=await import('../js/intentions-model.js');
  const dates=packageDates(['2028-02','2028-12'],2);
  assert.equal(dates[0].start,Date.UTC(2028,1,1)/1000);
  assert.equal(dates[0].end,Date.UTC(2028,1,29,23,59,59)/1000);
  assert.equal(dates[1].end,Date.UTC(2029,0,1)/1000-1);
  assert.equal(packageDates(undefined,12),null);
  for (const bad of [[],['2027-13'],['2027-02','2027-02'],['2027-00'],[null]]) {
    assert.throws(()=>packageDates(bad,bad.length));
  }
});

// Map static controls deliberately. Dynamic rows, galleries and embedded files
// additionally run in Rosary Lab. A new control needs a workflow or a reason
// for staying local, even when automatic discovery already makes it visible.
test('WebMCP coverage includes each Dashboard section and classified static control', async()=>{
  const {sections}=await import('../js/dashboard-tools.js');
  const {browserTools}=await import('../js/webmcp.js');
  const html=readFileSync('index.html','utf8');
  const cards=[...new Set(Array.from(html.matchAll(/data-section="([^"]+)"/g),m=>m[1]))];
  assert.deepEqual(cards.sort(),Object.values(sections).sort());
  const view=browserTools.find(t=>t.name==='smartrosary_dashboard_view');
  assert.deepEqual(view.inputSchema.properties.section.enum.slice().sort(),[...Object.keys(sections),'toolbar','dialog'].sort());
  const coverage={
    // Connection, WebMCP grants, diagnostics and the OS file chooser stay local.
    local:'splashUSB splashConnect connectBtn webmcpAccess dbgCopyBtn dbgHideBtn dbgClearBtn dbgShowBtn restoreAllInput heFile wpFileInput ieFile',
    toolbar:'refreshBtn sr-mode themeToggle langSelect',
    overview:'wifiManage wifiUpdates backupAllBtn restoreAllBtn resetAllBtn',
    settings:'swAudio slAudioVolume swPreset swAutosave swIntentionsAuto swHaptic soundTheme soundPreview slAudioFeedbackVolume slDispBright slWallBright selShutdown clockFormat dateFormat swHideExpired swUsbOff',
    history:'histBucketSel histPrevBtn histNextBtn heOpen heRaw heRevert heRefresh heClock heClear heAdd heSave heUpload heKinds heParts heIntents hePeriod heFrom heTo heResetFilters ts pk dec intent hePrev heNext hePageSize',
    dialog:'cancelDelete confirmDelete heBackup heAbortUpload heConfirmUpload heTime heKind heFull hePart heIntent heDelete heCancel wpPictureClose selStats selHistory selIntentions selIntentionsBin dialogCancelBtn dialogConfirmBtn',
    wallpapers:'wpSelectBtn wpUploadBtn wpGallery wpPresetSelect wpSaveBinBtn wpSavePngBtn',
    intentions:'intentionsEraseBtn intentionsSelectBtn intentionsSaveBtn intentionsAuto ieAdd iePresets ieOpen ieRevert ieList ieUp ieDown ieRemove ieTitle ieDesc ieStrength ieSuggest ieUndo ieJson ieBin ieUpload',
    remote:'btnUp btnLeft btnCenter btnRight btnDown lvgl_canvas',
    // Two splash/notice buttons, a readonly field, two expiry switches,
    // three expandable sections and the history editor submit button.
    anonymous:'button button input input input summary summary summary button'
  };
  const tags=html.match(/<(?:button|input|textarea|summary|select)\b[^>]*>|<canvas id="lvgl_canvas"[^>]*>/g);
  const names=tags.map(tag=>tag.match(/\b(?:id|data-sort)="([^"]+)"/)?.[1] || tag.match(/^<(\w+)/)[1]);
  assert.deepEqual(names.sort(),Object.values(coverage).join(' ').split(' ').sort(),'Update WebMCP and Rosary Lab with this control change');
});

test('opening beads and cross match the device framebuffers', async () => {
  const { introLayout } = await import('../dist/js/live-view.js');
  for (const [w, h, first, cross] of [
    [240, 240, [60,72,85,97], 28], [466, 466, [116,140,164,189], 54],
    [368, 448, [103,128,153,178], 54], [448, 368, [63,88,113,138], 14],
  ]) {
    const intro = introLayout(w, h, false);
    assert.deepEqual([0,1,2,3].map(intro.y), first);
    assert.equal(intro.cross, cross);
    assert.equal(introLayout(w, h, true).y(0), Math.floor(Math.min(w,h)*38/240));
  }
});
