# The teacher's voice

The first lesson is spoken by a recorded voice, not by the phone. The words live in
`src/lesson1/firstLesson.ts`; the recordings are in `assets/audio/voice`, one short
clip per line. The app also needs to know when each word starts, so the piano can
land on it. That list is `src/audio/voiceMap.ts`, and `cut.mjs` writes it.

The voice is ElevenLabs "Chris - Warm & Calm" (`op1SmctrthoXFtxUlVpA`), model `eleven_v4`.

## After changing the words of a line

1. Print the recording script, seven takes of a few lines each:

   ```bash
   node --experimental-strip-types tools/voice/takes.mjs
   ```

2. Record the take that holds the line, with the voice above. Start it with
   `[warmly] [slowly]` (take 7, the short reactions, with `[warmly]` only).
3. Save each take in one folder as `take1.mp3` to `take7.mp3`. Next to each, save its
   word times as `take1.json`: `{ "words": [["Hello,", 0.32, 0.8], ...] }`, in seconds.
   ElevenLabs gives these with the recording, or from a transcription of it.
4. Cut the takes and write the word times (needs `ffmpeg`):

   ```bash
   node --experimental-strip-types tools/voice/cut.mjs path/to/folder
   ```

The cutter stops if a recording does not say exactly what is written. A line with no
recording still works in the app: the device's own voice reads it.

Changing only the marks in a line (`{C4}` and so on) needs no new recording.
