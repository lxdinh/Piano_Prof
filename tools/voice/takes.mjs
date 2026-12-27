// Prints the recording script: lines grouped into takes, one paragraph per line.
// Several lines share a take so the voice keeps the same mood from line to line.
import { allLines } from '../../src/lesson1/firstLesson.ts';
const strip = (s) => s.replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim()
  // Note names said in a row need air between them, or no beginner could follow.
  .replace(/\b([A-G])[,.] (?=(?:and )?[A-G]\b)/g, '$1... ');
const TAKES = {
  1: ['welcome', 'twos', 'middleC', 'allC', 'findF'],
  2: ['threeUp', 'fiveUp', 'fiveDown', 'upAndDown'],
  3: ['tuck', 'topHalf', 'scaleUp', 'scaleDown'],
  4: ['odeOne', 'odeTwo', 'odeThree', 'odeAll', 'finish'],
  5: ['twos-again', 'middleC-again', 'allC-again', 'findF-again', 'threeUp-again', 'fiveUp-again', 'fiveDown-again', 'upAndDown-again'],
  6: ['tuck-again', 'topHalf-again', 'scaleUp-again', 'scaleDown-again', 'odeOne-again', 'odeTwo-again', 'odeThree-again', 'odeAll-again'],
  7: Object.keys(allLines()).filter((k) => /-\d$/.test(k)),
};
export { TAKES, strip };
const lines = allLines();
const covered = Object.values(TAKES).flat();
const missing = Object.keys(lines).filter((k) => !covered.includes(k));
if (missing.length) throw new Error(`No take records: ${missing.join(', ')}`);
if (process.argv[1].endsWith('takes.mjs')) {
  let total = 0;
  for (const [n, ids] of Object.entries(TAKES)) {
    const t = ids.map((id) => strip(lines[id])).join('\n\n[long pause]\n\n');
    total += t.length;
    console.log(`=== take ${n} (${t.length} characters)\n${t}\n`);
  }
  console.log('total', total);
}
