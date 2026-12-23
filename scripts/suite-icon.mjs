/**
 * The tile RGF Production Suite draws for the Scoreboard row.
 *
 * The Suite's list puts the picture straight onto white and adds its own
 * corners, so this is the full-bleed opaque cut of the same mark the macOS
 * app uses: 1024 square, RGB with no alpha channel, art to all four edges.
 *
 *   node scripts/suite-icon.mjs [out.png]
 */
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawIcon } from './icon.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'suite-icon.png'));

const buf = drawIcon(1024, { bleed: true });
await writeFile(out, buf);

console.log(`\n  ${out}`);
console.log(`  sha256  ${createHash('sha256').update(buf).digest('hex')}`);
console.log(`  ${buf.length.toLocaleString()} bytes\n`);
