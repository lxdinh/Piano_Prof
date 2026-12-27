// Piano Professor — keeps the sound engines in step with the saved settings.
//
// The Settings screen used to switch the engines itself, which only worked
// until the app restarted: the saved choice was never applied at launch.
import { useEffect } from 'react';

import { useApp } from '../state/AppState';
import { Speech } from '../lesson1/engine';
import * as ambient from './ambient';
import * as pianoEngine from './pianoEngine';

export default function SoundSettings() {
  const { ready, muted, ambient: music, voice } = useApp();
  useEffect(() => {
    // Before the saved settings load, stay quiet rather than play a few notes
    // at someone who had turned the sound off.
    pianoEngine.setPianoEnabled(ready && !muted);
    ambient.setMuted(!ready || muted);
    ambient.setEnabled(music);
    Speech.setMuted(!voice);
  }, [ready, muted, music, voice]);
  return null;
}
