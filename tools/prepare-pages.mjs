// Prepare Expo static web export (`dist/`) for GitHub Pages hosting.
// Usage: node tools/prepare-pages.mjs [dir=dist]
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export function preparePagesDir(dirArg = 'dist', { cname = process.env.GITHUB_PAGES_CNAME ?? '' } = {}) {
  const dir = resolve(process.cwd(), dirArg);
  const indexFile = join(dir, 'index.html');
  if (!existsSync(indexFile)) {
    throw new Error(`Missing ${indexFile}. Run "npx expo export --platform web" first.`);
  }

  // Prevent GitHub Pages Jekyll processing from skipping `_expo/` and `_sitemap.html`.
  writeFileSync(join(dir, '.nojekyll'), '');

  // Fallback for dynamic URLs and unknown routes so Expo Router handles them client-side in Arabic.
  const notFoundFile = join(dir, '404.html');
  if (!existsSync(notFoundFile)) {
    copyFileSync(indexFile, notFoundFile);
  }

  const cleanCname = cname.trim();
  if (cleanCname) {
    writeFileSync(join(dir, 'CNAME'), `${cleanCname}\n`);
  }

  return { dir, nojekyll: join(dir, '.nojekyll'), notFound: notFoundFile };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('prepare-pages.mjs')) {
  const res = preparePagesDir(process.argv[2] ?? 'dist');
  console.log(`Prepared GitHub Pages output in ${res.dir}`);
}
