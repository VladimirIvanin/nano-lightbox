import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';

const output = resolve('site-dist');
if (dirname(output) !== process.cwd()) throw new Error('Documentation output must be inside the workspace');
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const index = await readFile('index.html', 'utf8');
const marker = '{{DOCS_VERSION}}';
if (!/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(version) || index.split(marker).length !== 3) {
  throw new Error('Expected a package version and two documentation version markers (header and footer)');
}
await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const path of ['README.md', 'LICENSE', 'docs', 'examples', 'dist', 'browser-build']) {
  await cp(resolve(path), join(output, path), { recursive: true });
}
await writeFile(join(output, 'index.html'), index.replaceAll(marker, version));
await writeFile(join(output, '.nojekyll'), '');
console.log(`Documentation ready: ${output}`);
