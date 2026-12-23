/**
 * Wraps Scoreboard.html into a double-clickable Scoreboard.app.
 *
 * The bundle carries the page inside it and launches a Chromium browser in
 * app mode, so the shoot machine gets a clean window with no tabs, no address
 * bar and nothing else on camera. Falls back to the default browser.
 *
 * The icon comes from icon.mjs, drawn at every size rather than resampled
 * from one file.
 */
import { mkdir, writeFile, copyFile, rm, chmod } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawIcon } from './icon.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = join(root, 'Scoreboard.html');
const app = join(root, 'Scoreboard.app');
const iconset = join(root, 'Scoreboard.iconset'); // iconutil insists on this suffix

const fail = (msg) => {
  console.error(`\n  ✗ ${msg}\n`);
  process.exit(1);
};

if (process.platform !== 'darwin') fail('สคริปต์นี้สร้าง .app ของ macOS เท่านั้น');
if (!existsSync(html)) fail('ยังไม่มี Scoreboard.html — สั่ง npm run app ก่อน');


/* ── build the bundle ───────────────────────────────────── */

await rm(app, { recursive: true, force: true });
await rm(iconset, { recursive: true, force: true });
await mkdir(join(app, 'Contents', 'MacOS'), { recursive: true });
await mkdir(join(app, 'Contents', 'Resources'), { recursive: true });
await mkdir(iconset, { recursive: true });

for (const [name, size] of [
  ['icon_16x16', 16],
  ['icon_16x16@2x', 32],
  ['icon_32x32', 32],
  ['icon_32x32@2x', 64],
  ['icon_128x128', 128],
  ['icon_128x128@2x', 256],
  ['icon_256x256', 256],
  ['icon_256x256@2x', 512],
  ['icon_512x512', 512],
  ['icon_512x512@2x', 1024],
]) {
  await writeFile(join(iconset, `${name}.png`), drawIcon(size));
}

try {
  execFileSync('iconutil', [
    '-c',
    'icns',
    iconset,
    '-o',
    join(app, 'Contents', 'Resources', 'Scoreboard.icns'),
  ]);
} catch {
  fail('iconutil สร้างไอคอนไม่สำเร็จ');
}
await rm(iconset, { recursive: true, force: true });

await copyFile(html, join(app, 'Contents', 'Resources', 'Scoreboard.html'));

await writeFile(
  join(app, 'Contents', 'Info.plist'),
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Scoreboard</string>
  <key>CFBundleDisplayName</key><string>Scoreboard</string>
  <key>CFBundleIdentifier</key><string>local.scoreboard.app</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>Scoreboard</string>
  <key>CFBundleIconFile</key><string>Scoreboard</string>
  <key>LSMinimumSystemVersion</key><string>10.13</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`
);

await writeFile(join(app, 'Contents', 'PkgInfo'), 'APPL????');

const launcher = `#!/bin/sh
# Opens the board in a chrome-less browser window. Nothing but the scoreboard
# goes on camera: no tabs, no address bar, no bookmarks.
HTML="$(cd "$(dirname "$0")/../Resources" && pwd)/Scoreboard.html"

for BROWSER in \\
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \\
  "$HOME/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \\
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \\
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \\
  "/Applications/Chromium.app/Contents/MacOS/Chromium"
do
  if [ -x "$BROWSER" ]; then
    "$BROWSER" --app="file://$HTML" --window-size=1600,900 >/dev/null 2>&1 &
    exit 0
  fi
done

# No Chromium-family browser: hand it to whatever opens .html by default.
open "$HTML"
`;

const bin = join(app, 'Contents', 'MacOS', 'Scoreboard');
await writeFile(bin, launcher);
await chmod(bin, 0o755);

// Make Finder pick up the icon straight away instead of caching the generic one.
try {
  execFileSync('touch', [app]);
} catch {
  /* cosmetic only */
}

console.log('\n  ✓ Scoreboard.app · ดับเบิลคลิกเปิดได้เลย · ลากไปไว้ใน Dock ได้\n');
