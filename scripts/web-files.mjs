// The files that make up the app. Used by build-update.mjs (Vercel + live-update zip)
// and copy-www.mjs (the copy that goes inside the APK).
// If you add a new local file that index.html loads (an image, a .js file), add it here.
export const WEB_FILES = ['index.html', 'sw.js', 'updater.js'];
