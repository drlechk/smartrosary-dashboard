import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

// Direct GitHub Pages hosting and the bundled build must use the same module.
const modulePath = 'js/webmcp.js';
const webmcp = '// Generated from smartrosary-mcp. Run npm run compile to refresh.\n' +
  await readFile(new URL(import.meta.resolve('smartrosary-mcp')), 'utf8');
if (process.argv.includes('--check')) {
  if (await readFile(modulePath,'utf8') !== webmcp) throw new Error('Run npm run compile to refresh ' + modulePath);
} else {
  await writeFile(modulePath,webmcp);
}

for (const [entry, output, format] of [
  ['src/line-breaks.ts', 'design/line-breaks.js', 'esm'],
  ['src/storage.ts', 'design/storage.js', 'esm'],
  ['src/history-editor.ts', 'design/history-editor.js', 'esm'],
  ['src/main.ts', 'design/site.js', 'iife'],
  ['src/history-colors.ts', 'design/history-colors.js', 'esm']
]) {
  const result = await build({
    entryPoints: [entry], bundle: true, write: false, format, minify: entry === 'src/line-breaks.ts',
    target: 'es2022', legalComments: 'inline',
    banner: { js: '// Generated from ' + entry + '. Run npm run compile after editing.' }
  });
  const source = result.outputFiles[0].text;
  if (process.argv.includes('--check')) {
    if (await readFile(output,'utf8') !== source) throw new Error('Run npm run compile to refresh ' + output);
  } else {
    await writeFile(output,source);
  }
}

// Keep the preview fonts and package notices available on direct source hosting.
for (const [file, name] of [
  ['hyphen/LICENSE', 'hyphen-LICENSE.txt'],
  ['@fontsource/montserrat/LICENSE', 'Montserrat-LICENSE.txt'],
  ...['latin', 'latin-ext'].map(part => {
    const font = 'montserrat-' + part + '-400-normal.woff2';
    return ['@fontsource/montserrat/files/' + font, font];
  })
]) {
  const content = await readFile('node_modules/' + file);
  const output = 'design/' + name;
  if (process.argv.includes('--check')) {
    if (!content.equals(await readFile(output))) throw new Error('Run npm run compile to refresh ' + name);
  } else {
    await writeFile(output, content);
  }
}
