import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

for (const [entry, output, format] of [
  ['src/storage.ts', 'design/storage.js', 'esm'],
  ['src/history-editor.ts', 'design/history-editor.js', 'esm'],
  ['src/main.ts', 'design/site.js', 'iife'],
  ['src/history-colors.ts', 'design/history-colors.js', 'esm']
]) {
  const result = await build({
    entryPoints: [entry], bundle: true, write: false, format,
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
