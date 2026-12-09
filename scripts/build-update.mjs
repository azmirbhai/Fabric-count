// Runs on Vercel at every push (buildCommand in vercel.json).
// 1. Copies the app files to dist/ (what Vercel serves: the website, same as before)
// 2. Zips them into dist/updates/<version>.zip (the live-update bundle for the APK)
// 3. Writes dist/updates/latest.json, which the Android app checks
//
// The version is a hash of the app files, so it only changes when they change
// (editing a README or this script won't push an update to phones).

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { WEB_FILES } from './web-files.mjs';

const OUT_DIR = 'dist';

for (const f of WEB_FILES) {
  if (!existsSync(f)) {
    console.error(`Missing ${f}. Fix the list in scripts/web-files.mjs.`);
    process.exit(1);
  }
}

const hash = createHash('sha256');
for (const f of WEB_FILES) {
  hash.update(f);
  hash.update(readFileSync(f));
}
const version = hash.digest('hex').slice(0, 12);

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(join(OUT_DIR, 'updates'), { recursive: true });

const zip = new AdmZip();
for (const f of WEB_FILES) {
  copyFileSync(f, join(OUT_DIR, f));
  zip.addLocalFile(f); // index.html ends up at the root of the zip
}
zip.writeZip(join(OUT_DIR, 'updates', `${version}.zip`));

// release.json lets you control each release without touching app code
const release = existsSync('release.json') ? JSON.parse(readFileSync('release.json', 'utf8')) : {};

const latest = {
  version,
  url: `/updates/${version}.zip`,
  mandatory: Boolean(release.mandatory),
  notes: release.notes || '',
  minNativeBuild: Number(release.minNativeBuild || 0),
  storeUrl: release.storeUrl || '',
  builtAt: new Date().toISOString(),
};
writeFileSync(join(OUT_DIR, 'updates', 'latest.json'), JSON.stringify(latest, null, 2));

console.log(`Live update bundle ${version} (${WEB_FILES.length} files, mandatory=${latest.mandatory})`);
