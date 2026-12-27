// Cuts the recorded takes into one clip per line, and works out exactly when
// each word starts, so the piano can land on it.
//
//   node --experimental-strip-types tools/voice/cut.mjs <folder with take1.mp3, take1.json, …>
//
// takeN.json is { "words": [["Hello,", 0.32, 0.8], …] }, in seconds.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { allLines } from '../../src/lesson1/firstLesson.ts';
import { parseTalk } from '../../src/lesson1/talk.ts';
import { TAKES } from './takes.mjs';

const dir = process.argv[2];
if (!dir) throw new Error('Say which folder the takes are in.');
const OUT = 'assets/audio/voice';
const RATE = 16000;
const FRAME = 80;                     // 5 ms
const TARGET_DB = -19;                // how loud the voice sits against the piano
const BEFORE = 0.06;
const AFTER = 0.16;
/** Some takes carry a faint 50 Hz mains hum; a voice has nothing that low. */
const CLEAN = 'bandreject=f=50:width_type=h:w=8,highpass=f=65';

const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 28 });
const db = (rms) => 20 * Math.log10(Math.max(1, rms) / 32768);
const bare = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

function envelope(file) {
  const raw = ff('-i', file, '-af', CLEAN, '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-');
  const x = new Int16Array(raw.buffer, raw.byteOffset, raw.length >> 1);
  const env = [];
  for (let i = 0; i + FRAME <= x.length; i += FRAME) {
    let s = 0;
    for (let j = i; j < i + FRAME; j++) s += x[j] * x[j];
    env.push(db(Math.sqrt(s / FRAME)));
  }
  return env;
}
const at = (sec) => Math.round((sec * RATE) / FRAME);
const sec = (frame) => (frame * FRAME) / RATE;

/** The marked time is up to a tenth of a second off; find where the sound rises. */
function onset(env, start, prev) {
  const lo = Math.max(0, at(Math.max(prev + 0.08, start - 0.25)));
  const hi = at(start + 0.12);
  let quiet = lo;
  for (let i = lo; i <= hi; i++) if (env[i] <= env[quiet]) quiet = i;
  const peak = Math.max(...env.slice(quiet, quiet + 50));
  if (peak - env[quiet] < 12) return start;       // no gap before this word
  const rise = Math.max(env[quiet] + 6, peak - 22);
  let i = quiet;
  while (env[i] < rise) i++;
  return sec(i);
}

/** The longest silence between two moments: where one line ends and the next begins. */
function gap(env, from, to, silent) {
  let best = { from: at(to), to: at(to), len: 0 };
  let run = -1;
  for (let i = at(from); i <= Math.min(at(to), env.length); i++) {
    if (i < env.length && env[i] < silent) { if (run < 0) run = i; continue; }
    if (run >= 0 && i - run > best.len) best = { from: run, to: i, len: i - run };
    run = -1;
  }
  return best;
}
const level = (env, from, to) => {
  const loud = env.slice(at(from), at(to)).filter((v) => v > -40).sort((a, b) => a - b);
  return loud[Math.floor(loud.length * 0.6)];
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const lines = allLines();
const map = {};
for (const [n, ids] of Object.entries(TAKES)) {
  const mp3 = join(dir, `take${n}.mp3`);
  const env = envelope(mp3);
  const heard = JSON.parse(readFileSync(join(dir, `take${n}.json`), 'utf8')).words
    .filter(([w]) => !/^\[|\]$/.test(w));
  const silent = Math.max(-55, [...env].sort((a, b) => a - b)[Math.floor(env.length / 20)] + 6);

  // Match the words heard to the words written: they must agree, one for one.
  let k = 0;
  const cuts = ids.map((id) => {
    const { words } = parseTalk(lines[id]);
    const got = heard.slice(k, k + words.length);
    k += words.length;
    words.forEach((w, i) => {
      if (bare(w) !== bare(got[i]?.[0] ?? '')) throw new Error(`Take ${n}, ${id}: wrote "${w}", heard "${got[i]?.[0]}"`);
    });
    return { id, heard: got.map(([, t]) => t) };
  });
  if (k !== heard.length) throw new Error(`Take ${n}: ${heard.length - k} words left over`);

  // Lines are a long silence apart, which is a surer guide than any word time.
  cuts.forEach((c, i) => {
    const next = cuts[i + 1];
    const g = next && gap(env, c.heard[c.heard.length - 1], next.heard[0] + 0.3, silent);
    if (g && g.len < 80) throw new Error(`Take ${n}: no clear silence after ${c.id}`);
    let end = env.length - 1;
    while (env[end] < silent) end--;
    c.end = g ? sec(g.from) : sec(end);
    if (next) next.begin = sec(g.to);
  });
  let start = 0;
  while (env[start] < silent) start++;
  cuts[0].begin = sec(start);

  cuts.forEach((c) => {
    let prev = c.begin;
    c.starts = c.heard.map((t, i) => { prev = i ? Math.max(prev + 0.04, onset(env, t, prev)) : c.begin; return prev; });
    const from = Math.max(0, c.begin - BEFORE);
    const len = c.end + AFTER - from;
    // Every line comes out equally loud, so a soft "Beautiful" is not lost.
    const gain = Math.min(12, TARGET_DB - level(env, c.begin, c.end));
    ff('-ss', from.toFixed(3), '-t', len.toFixed(3), '-i', mp3,
      '-af', `${CLEAN},volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=false,afade=t=in:d=0.01,afade=t=out:st=${(len - 0.1).toFixed(3)}:d=0.1`,
      '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', join(OUT, `${c.id}.mp3`));
    map[c.id] = { ms: Math.round(len * 1000), words: c.starts.map((t) => Math.round((t - from) * 1000)) };
  });
  console.log(`take ${n}: ${cuts.length} lines`);
}

const key = (id) => (/^\w+$/.test(id) ? id : `'${id}'`);
const row = ([id, v]) => `  ${key(id)}: { src: require('../../${OUT}/${id}.mp3'), ms: ${v.ms}, words: [${v.words.join(', ')}] },`;
writeFileSync('src/audio/voiceMap.ts', `// Written by tools/voice/cut.mjs. Do not edit by hand.
//
// The recorded lines: the clip, how long it lasts, and when each word starts (ms).
/* eslint-disable @typescript-eslint/no-require-imports */
import type { AVPlaybackSource } from 'expo-av';

export const VOICE: Record<string, { src: AVPlaybackSource; ms: number; words: number[] }> = {
${Object.keys(lines).filter((id) => map[id]).map((id) => row([id, map[id]])).join('\n')}
};
`);
const total = Object.values(map).reduce((s, v) => s + v.ms, 0);
console.log(`${readdirSync(OUT).length} clips, ${(total / 60000).toFixed(1)} minutes`);
