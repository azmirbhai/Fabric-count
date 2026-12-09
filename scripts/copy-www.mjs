// Copies the app files from the repo root into www/ (Capacitor's webDir),
// so the APK always gets the same index.html you edit.
// Run before `npx cap sync android`, or just use: npm run sync

import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { WEB_FILES } from './web-files.mjs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of WEB_FILES) copyFileSync(f, `www/${f}`);
console.log(`Copied ${WEB_FILES.join(', ')} to www/`);
