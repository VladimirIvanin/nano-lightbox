import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const output = resolve('site-dist');
if (dirname(output) !== process.cwd()) throw new Error('Documentation output must be inside the workspace');
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const index = await readFile('index.html', 'utf8');
const marker = '{{DOCS_VERSION}}';
if (!/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(version) || index.split(marker).length !== 3) {
  throw new Error('Expected a package version and two documentation version markers (header and footer)');
}
// Cache the docs shell and its build together even when main changes without a version bump.
const entryPoints = [
  'dist/core.css', 'dist/gallery.css', 'dist/thumbs.css', 'docs/docs.css',
  'dist/auto.js', 'docs/docs.js',
];
const docsImports = ['dist/core.js', 'dist/sizes.json'];
const hash = createHash('sha256');
for (const path of [...entryPoints, ...docsImports]) hash.update(await readFile(path));
const stamp = '?v=' + hash.digest('hex').slice(0, 12);
const revisionedIndex = entryPoints.reduce((html, path) => html.replace(`"${path}"`, `"${path}${stamp}"`), index);
const docsScript = docsImports.reduce((js, path) => js.replace(`'../${path}'`, `'../${path}${stamp}'`),
  await readFile('docs/docs.js', 'utf8'));

await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const path of ['README.md', 'LICENSE', 'docs', 'examples', 'dist', 'browser-build']) {
  await cp(resolve(path), join(output, path), { recursive: true });
}
await writeFile(join(output, 'index.html'), revisionedIndex.replaceAll(marker, version));
await writeFile(join(output, 'docs/docs.js'), docsScript);
await writeFile(join(output, '.nojekyll'), '');
console.log(`Documentation ready: ${output}`);
