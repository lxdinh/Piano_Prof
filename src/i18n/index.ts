// Piano Professor — i18n. The 10-language dictionary is ported verbatim from
// the design prototype (app/i18n.jsx) via scripts/gen_i18n.mjs. A few app-only
// keys the prototype doesn't define are supplemented in English below.
import { PP_I18N, PP_ITEM_I18N } from './strings.generated';

export interface Lang { code: string; label: string; native: string; tts: string; flag: string; }

export const LANGS: Lang[] = [
  { code: 'en', label: 'English',    native: 'English',    tts: 'en-US', flag: '🇺🇸' },
  { code: 'zh', label: 'Chinese',    native: '中文',        tts: 'zh-CN', flag: '🇨🇳' },
  { code: 'es', label: 'Spanish',    native: 'Español',    tts: 'es-ES', flag: '🇪🇸' },
  { code: 'fr', label: 'French',     native: 'Français',   tts: 'fr-FR', flag: '🇫🇷' },
  { code: 'de', label: 'German',     native: 'Deutsch',    tts: 'de-DE', flag: '🇩🇪' },
  { code: 'ja', label: 'Japanese',   native: '日本語',      tts: 'ja-JP', flag: '🇯🇵' },
  { code: 'ko', label: 'Korean',     native: '한국어',      tts: 'ko-KR', flag: '🇰🇷' },
  { code: 'vi', label: 'Vietnamese', native: 'Tiếng Việt', tts: 'vi-VN', flag: '🇻🇳' },
  { code: 'pt', label: 'Portuguese', native: 'Português',  tts: 'pt-BR', flag: '🇧🇷' },
  { code: 'it', label: 'Italian',    native: 'Italiano',   tts: 'it-IT', flag: '🇮🇹' },
];

export const langByCode = (code: string): Lang => LANGS.find((l) => l.code === code) ?? LANGS[0];
export const langTTS = (code: string): string => langByCode(code).tts;

// App-only strings the prototype dictionary doesn't cover (English base).
const EXTRA: Record<string, Record<string, string>> = {
  'splash.tagline': { en: 'Real piano. Lit keys. Learn fast.' },
  'splash.tuning': { en: 'Tuning your keys…' },
  'splash.play': { en: "Let's Play" },
  'onboarding.startPlacement': { en: 'Start placement' },
  'placement.placed': { en: "You're placed in" },
  'path.title': { en: 'Choose your path' },
  'path.switch': { en: 'You can switch anytime.' },
  // Sheet-music import (Phase 1). English-only until the prototype dictionary carries them.
  'songs.mine': { en: 'My songs' },
  'songs.mineEmpty': { en: 'Scan or upload sheet music and it will appear here.' },
  'import.library': { en: 'Choose photos' },
  'import.librarySub': { en: 'Pictures of the pages you already have' },
  'import.pdf': { en: 'Choose a PDF' },
  'import.pdfSub': { en: 'Sheet music you bought or downloaded' },
  'import.pages': { en: '{n} pages' },
  'import.page': { en: 'Page {n}' },
  'import.remove': { en: 'Remove' },
  'import.read': { en: 'Read my music' },
  'import.detectedN': { en: '{n} chords found, in {key}' },
  'import.review': { en: 'Review the score' },
  'import.learn': { en: 'Learn it' },
  'import.demoNotice': { en: 'Scanning isn’t set up yet, so here is a demo song.' },
  'import.noNotes': { en: 'No notes were found. Try clearer photos with the whole staff in frame.' },
  'import.failed': { en: 'The scan did not work. Check the pages and try again.' },
  'review.title': { en: 'Review your score' },
  'review.songTitle': { en: 'Title' },
  'review.tempo': { en: 'Tempo' },
  'review.play': { en: 'Play' },
  'review.learn': { en: 'Learn it' },
  'review.save': { en: 'Save' },
  'review.saved': { en: 'Saved to My songs' },
  'review.notationUnavailable': { en: 'Notation preview needs an internet connection.' },
  'player.restart': { en: 'Restart' },
  'player.play': { en: 'Play' },
  'player.pause': { en: 'Pause' },
  'player.speed': { en: 'Speed' },
  'player.learn': { en: 'Learn it' },
  'player.metronome': { en: 'Metronome' },
  'set.developer': { en: 'Developer options' },
  'set.scanServer': { en: 'Scan server' },
  'set.devEnabled': { en: 'Developer options enabled' },
  'set.devDisabled': { en: 'Developer options hidden' },
  'import.subtitle': { en: 'Maestro reads the chords and lights your keys.' },
  'import.retry': { en: 'Try again' },
  'import.pageProgress': { en: 'Page {x} / {y}' },
  'import.summary': { en: '{bars} bars, {bpm} BPM, {pages}' },
  'import.pageOne': { en: '1 page' },
  'import.demo': { en: 'Demo' },
  'import.moveUp': { en: 'Move page {n} up' },
  'import.moveDown': { en: 'Move page {n} down' },
  'songs.openFailed': { en: 'Could not open that song.' },
  'songs.removed': { en: 'Removed from My songs' },
  'review.notFound': { en: 'Song not found' },
  'review.notFoundHint': { en: 'It isn’t saved on this device. Import the sheet music again to open it.' },
  'review.saveFailed': { en: 'Could not save this song.' },
  'player.notFound': { en: 'Song not found' },
  'player.notFoundHint': { en: 'It isn’t saved on this device. Pick another song, or import this one again.' },
  // Phase 2: file import + catalog
  'import.file': { en: 'Import a file' },
  'import.fileSub': { en: 'MusicXML or MIDI from MuseScore, Flat, Noteflight…' },
  'import.fileUnsupported': { en: 'That file isn’t MusicXML or MIDI. Export one of those from your music app, then try again.' },
  'import.fileUnreadable': { en: 'That file couldn’t be opened. It may be damaged, so try exporting it again.' },
  'import.catalogMatch': { en: 'We already have "{title}" in the catalog, note-perfect.' },
  'import.openCatalog': { en: 'Open the catalog version' },
  'songs.catalog': { en: 'Sheet music library' },
  'songs.catalogSub': { en: 'Public-domain pieces, note-perfect, ready to play with lights.' },
  'catalog.play': { en: 'Play with lights' },
  'catalog.learn': { en: 'Learn it' },
  'catalog.review': { en: 'See the score' },
};

export function t(key: string, lang = 'en', vars?: Record<string, string | number>): string {
  const entry = PP_I18N[key] ?? EXTRA[key];
  let out = entry ? (entry[lang] ?? entry.en ?? key) : key;
  if (vars) for (const k of Object.keys(vars)) out = out.replace(`{${k}}`, String(vars[k]));
  return out;
}

/** Localize a shelf item's title/sub; songs (and unlisted items) keep theirs. */
export function tItemTitle(id: string, fallback: string, lang: string): string {
  return PP_ITEM_I18N[id]?.title?.[lang] ?? PP_ITEM_I18N[id]?.title?.en ?? fallback;
}
export function tItemSub(id: string, fallback: string, lang: string): string {
  return PP_ITEM_I18N[id]?.sub?.[lang] ?? PP_ITEM_I18N[id]?.sub?.en ?? fallback;
}
