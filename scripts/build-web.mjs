import { build } from 'esbuild';
import { mkdir, readFile, writeFile, cp, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

const pages = ["index.html"];
const temp = await mkdtemp('.web-build-');
const out = join(temp,'site');
try {
  await mkdir(out);

  const files = ["package.json", "package-lock.json", "LICENSE", "README-LICENSES.md", "design", "index.html", "favicon.svg", "presets", "styles.css", "js"];
  for (const name of files) {
    await cp(name, join(out,name), { recursive:true, filter: path => !path.split('/').some(s => s.startsWith('.')) });
  }
  await build({
    entryPoints: ['js/main.js'], bundle: true, format: 'esm', target: 'es2022', minify: true,
    external: ['../design/line-breaks.js'], outfile: join(out, 'js/main.js')
  });
  const packages = {
    "chart.js/dist/chart.umd.js": "chart.js",
    "patternomaly/dist/patternomaly.js": "patternomaly.js",
    "jszip/dist/jszip.min.js": "jszip.js",
    "nosleep.js/dist/NoSleep.min.js": "nosleep.js"
};
  for(const [src,file] of Object.entries(packages)) {
    await cp(join('node_modules',src),join(out,'vendor',file));
  }
  const index = join(out,'index.html');
  const html = (await readFile(index,'utf8'))
    .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]*/g,'vendor/chart.js')
    .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/patternomaly[^"]*/g,'vendor/patternomaly.js')
    .replace(/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip[^"]*/g,'vendor/jszip.js')
    .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/nosleep[^"]*/g,'vendor/nosleep.js');
  await writeFile(index,html);
  for (const name of pages) {
    const file = join(out,name);
    const html = (await readFile(file,'utf8'))
      .trimEnd();
    if (!html.includes('design/site.js')) throw new Error('Missing entry in '+file);
    await writeFile(file,html);
  }
  await writeFile(join(out,'.nojekyll'), '');
  // Publish only after every asset has been generated successfully.
  await rm('dist',{recursive:true,force:true});
  await rename(out,'dist');
} finally {
  await rm(temp,{recursive:true,force:true});
}
