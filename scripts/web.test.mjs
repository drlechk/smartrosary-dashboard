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
  const expected = [
    ['#99ccff','#66b2ff','#3399ff','#1a7fd6','#0066cc'],
    ['#ffe680','#ffdb4d','#ffcc00','#e6b800','#cc9a00'],
    ['#ff6666','#ff3333','#cc0000','#990000','#730000'],
    ['#66ff66','#33e633','#00cc00','#00a300','#007a00']
  ];
  expected.forEach((colors,i) => {
    assert.deepEqual([1,2,3,4,5].map(part => colorFor(i+1,part)), colors);
  });
  assert.equal(colorFor(5,0), '#8B4513');
  assert.equal(colorFor(6,0), '#ffffff');
  assert.equal(colorFor(7,1), '#666');
});

test('dashboard feedback follows the content grid and leaves the progress bar in the header', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  const grid = html.indexOf('<div class="grid">');
  const panel = html.indexOf('<div class="sr-messages">');
  const footer = html.indexOf('<footer');
  assert.match(header, /id="globalProg"/);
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
