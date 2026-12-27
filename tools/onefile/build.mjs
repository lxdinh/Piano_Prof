// Packs the browser version of the app into ONE web page, sounds and pictures
// included, that opens with a double-click. It starts on the first lesson.
//
//   node tools/onefile/build.mjs <output.html>
//
// Why one file: a lesson on a computer can talk to the light strip directly (see
// src/lesson1/webPiano.ts), but only from a page opened on that same computer.
// This way there is nothing to install and no server to run.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');
const target = process.argv[2];
if (!target) { console.error('Usage: node tools/onefile/build.mjs <output.html>'); process.exit(1); }

const dir = mkdtempSync(join(tmpdir(), 'pp-onefile-'));
try {
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', dir], {
    cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, EXPO_PUBLIC_TRY_LESSON: '1' },
  });
  const jsDir = join(dir, '_expo/static/js/web');
  let js = readFileSync(join(jsDir, readdirSync(jsDir).find((f) => f.endsWith('.js'))), 'utf8');

  // The font packages list every weight; the app loads four of them.
  const fonts = /useFonts\(\{([^}]*)\}/.exec(readFileSync(join(root, 'App.tsx'), 'utf8'))[1].split(',').map((s) => s.trim()).filter(Boolean);
  const MIME = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.ttf': 'font/ttf', '.webp': 'image/webp' };

  /** Pictures shrink to a quarter as WebP, which every browser with Bluetooth can show. */
  const load = (path) => {
    if (extname(path) !== '.png') return { type: MIME[extname(path)], data: readFileSync(path) };
    const out = join(dir, 'picture.webp');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path, '-c:v', 'libwebp', '-quality', '90', out]);
    return { type: MIME['.webp'], data: readFileSync(out) };
  };

  const files = {};
  js = js.replace(/"(\/assets\/[^"]+)"/g, (whole, url) => {
    const name = basename(url).split('.')[0];
    if (extname(url) === '.ttf' && !fonts.includes(name)) return whole;
    if (!files[url]) { const f = load(join(dir, decodeURIComponent(url))); files[url] = [f.type, f.data.toString('base64')]; }
    return `__file(${JSON.stringify(url)})`;
  });

  // Unpack a file the first time the app asks for it.
  const unpack = `window.__file=(function(f){var u={};return function(p){if(!u[p]){var e=f[p],b=atob(e[1]),a=new Uint8Array(b.length);`
    + `for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);u[p]=URL.createObjectURL(new Blob([a],{type:e[0]}));f[p]=null}return u[p]}})(${JSON.stringify(files)});`;
  const safe = (code) => code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
    .replace(/\s*<script src="[^"]*" defer><\/script>/, () => `\n<script>${safe(unpack)}</script>\n<script>${safe(js)}</script>`);
  if (!html.includes('__file(')) throw new Error('The app code did not end up in the page');
  writeFileSync(target, html);
  console.log(`${target}: ${(html.length / 1e6).toFixed(1)} MB, ${Object.keys(files).length} files inside`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
