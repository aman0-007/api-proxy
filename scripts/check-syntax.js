// Syntax-checks every JavaScript file in the project with `node --check` (no dependencies needed).
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const dirs = ['src', 'public/js', 'scripts', 'test'];

const walk = (dir) => readdirSync(dir).flatMap(name => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : (full.endsWith('.js') ? [full] : []);
});

const files = dirs.map(d => join(root, d)).filter(d => { try { return statSync(d).isDirectory(); } catch { return false; } }).flatMap(walk);
let failed = 0;
for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (result.status !== 0) {
        failed++;
        console.error(`✗ ${relative(root, file)}\n${result.stderr}`);
    }
}
console.log(failed ? `${failed} of ${files.length} files have syntax errors` : `✓ ${files.length} files OK`);
process.exit(failed ? 1 : 0);
