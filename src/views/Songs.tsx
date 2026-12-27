// Piano Professor — Songs / Songbook tab: featured hero + song shelves.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../theme/AppTheme';
import { useRouter } from '../nav/Router';
import { Fonts } from '../theme/tokens';
import Shell from '../nav/Shell';
import Icon from '../ui/Icon';
import PPButton from '../ui/PPButton';
import PopupCard from '../ui/PopupCard';
import { IconButton } from '../ui/Screen';
import { SONGS, Song, artColors } from '../data/content';
import { scoreForSong } from '../data/lessonCatalog';
import { useT } from '../i18n/useT';
import { useStage } from '../theme/responsive';
import { LocalSongMeta, deleteLocalSong, listLocalSongs, loadLocalSong } from '../omr/songLibrary';
import { registerImportedSong } from '../omr/importedSongs';

/** A cover's corner badge says what tapping leads to: music, or a missing score. */
function SongCover({ song, onPress, onRemove, playable }: {
  song: Song; onPress: () => void; onRemove?: () => void; playable: boolean;
}) {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  const size = isTablet ? 140 : 118;
  const [c0, c1] = artColors(song.hue);
  const sub = [song.artist, song.level].filter(Boolean).join(', ');
  return (
    <Pressable
      onPress={onPress} onLongPress={onRemove}
      accessibilityRole="button" accessibilityLabel={`${song.title}, ${sub}${playable ? '' : ', needs sheet music'}`}
      style={{ width: size, gap: 6 }}
    >
      <View>
        <LinearGradient colors={[c0, c1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ width: size, height: size, borderRadius: 18, alignItems: 'center', justifyContent: 'center', opacity: playable ? 1 : 0.5 }}>
          <Icon name="music" size={size * 0.32} color="#ffffff" />
        </LinearGradient>
        {playable && (
          <View style={{ position: 'absolute', bottom: 8, right: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="play" size={17} color={c1} />
          </View>
        )}
        {onRemove && (
          <IconButton icon="trash" label={`Remove ${song.title}`} onPress={onRemove} size={17} color="#fff"
            style={{ position: 'absolute', top: 4, right: 4, width: 36, height: 36, backgroundColor: '#00000055' }} />
        )}
      </View>
      <View>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.family.black, fontSize: 15, color: playable ? colors.ink : colors.inkSoft }}>{song.title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.family.bold, fontSize: 12, color: colors.inkFaint }}>{sub}</Text>
      </View>
    </Pressable>
  );
}

function ShelfTitle({ children }: { children: string }) {
  const { colors } = useAppTheme();
  return (
    <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink, marginTop: 22, marginBottom: 10 }}>{children}</Text>
  );
}

/** Runs out to the screen's edge, so covers slide off it. */
function ShelfScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 20 }}>
      {children}
    </ScrollView>
  );
}

function ShelfRow({ title, songs }: { title: string; songs: Song[] }) {
  const { go } = useRouter();
  // Songs that can be played now come first.
  const sorted = [...songs].sort((a, b) => Number(!!scoreForSong(b.id)) - Number(!!scoreForSong(a.id)));
  return (
    <View>
      <ShelfTitle>{title}</ShelfTitle>
      <ShelfScroll>
        {sorted.map((s) => <SongCover key={s.id} song={s} playable={!!scoreForSong(s.id)} onPress={() => go('songPreview', { song: s })} />)}
      </ShelfScroll>
    </View>
  );
}

/** Stable 0..359 hue from an id, so an imported song keeps its cover colour across launches. */
function hueOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 360;
}

/**
 * Songs the learner scanned in themselves (src/omr/songLibrary.ts). Read on
 * mount; the router remounts this tab on every visit, so a fresh import shows
 * up on the way back.
 */
function MySongsShelf({ mine, refresh, onRemove }: {
  mine: LocalSongMeta[]; refresh: () => void; onRemove: (m: LocalSongMeta) => void;
}) {
  const { colors } = useAppTheme();
  const { go, toast } = useRouter();
  const tr = useT();

  const opening = useRef(false);
  const open = async (id: string) => {
    if (opening.current) return;
    opening.current = true;
    const song = await loadLocalSong(id).catch(() => null);
    opening.current = false;
    if (!song) {
      toast(tr('songs.openFailed'));
      refresh();
      return;
    }
    registerImportedSong(song);
    go('reviewScore', { songId: song.id });
  };

  return (
    <View>
      <ShelfTitle>{tr('songs.mine')}</ShelfTitle>
      {mine.length === 0 ? (
        <Pressable
          onPress={() => go('import')} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.line }}
        >
          <Icon name="camera" size={24} color={colors.skyInk} />
          <Text style={{ flex: 1, fontFamily: Fonts.family.bold, fontSize: 14, color: colors.inkSoft }}>{tr('songs.mineEmpty')}</Text>
          <Icon name="chevronRight" size={22} color={colors.inkFaint} />
        </Pressable>
      ) : (
        <ShelfScroll>
          {mine.map((m) => (
            <SongCover
              key={m.id} playable
              song={{ id: m.id, title: m.title, hue: hueOf(m.id), level: '', artist: `${m.pageCount} ${m.pageCount === 1 ? 'page' : 'pages'}` }}
              onPress={() => { void open(m.id); }}
              onRemove={() => onRemove(m)}
            />
          ))}
        </ShelfScroll>
      )}
    </View>
  );
}

export default function Songs() {
  const { colors } = useAppTheme();
  const { go, toast } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const f = SONGS.featured;
  const [c0, c1] = artColors(f.hue);

  const [mine, setMine] = useState<LocalSongMeta[]>([]);
  const refresh = useCallback(() => {
    listLocalSongs().then(setMine).catch(() => setMine([]));
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  // Removing asks first: a long press used to delete a scan on the spot.
  const [removing, setRemoving] = useState<LocalSongMeta | null>(null);
  const remove = async () => {
    if (!removing) return;
    const { id } = removing;
    setRemoving(null);
    const ok = await deleteLocalSong(id).then(() => true, () => false);
    toast(ok ? tr('songs.removed') : 'That song could not be removed. Try again.');
    refresh();
  };

  const art = isTablet ? 124 : 100;
  return (
    <View style={{ flex: 1 }}>
      <Shell active="songs">
        <LinearGradient colors={[c1, c0]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }}
          style={{ borderRadius: 22, padding: isTablet ? 22 : 16, flexDirection: 'row', alignItems: 'center', gap: 20 }}>
          <View style={{ width: art, height: art, borderRadius: 18, backgroundColor: '#ffffff38', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="music" size={art * 0.46} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 32 : 26, lineHeight: isTablet ? 37 : 30, color: '#fff' }}>{f.title}</Text>
            <Text numberOfLines={1} style={{ fontFamily: Fonts.family.heavy, fontSize: 15, color: '#fff' }}>{f.artist}, {f.level}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
              <PPButton label={tr('song.play')} size="sm" variant="white" textColor="#1C6B45" icon={<Icon name="play" size={15} color="#1C6B45" />} onPress={() => go('songPreview', { song: f })} />
              <PPButton label="Import sheet music" size="sm" variant="ghost" textColor="#fff" icon={<Icon name="camera" size={16} color="#fff" />} onPress={() => go('import')} />
            </View>
          </View>
        </LinearGradient>

        <ShelfRow title={tr('songs.learn')} songs={SONGS.learn} />
        <MySongsShelf mine={mine} refresh={refresh} onRemove={setRemoving} />
        <ShelfRow title={tr('songs.trending')} songs={SONGS.trending} />
      </Shell>

      {removing && (
        <PopupCard width={420} onDismiss={() => setRemoving(null)}>
          <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 22, color: colors.ink, textAlign: 'center' }}>Remove {removing.title}?</Text>
          <Text style={{ fontFamily: Fonts.family.bold, fontSize: 15, color: colors.inkSoft, textAlign: 'center' }}>
            It is deleted from this device. To get it back you would import the sheet music again.
          </Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
            <PPButton label="Keep it" size="md" variant="white" onPress={() => setRemoving(null)} />
            <PPButton label="Remove" size="md" variant="danger" onPress={() => { void remove(); }} />
          </View>
        </PopupCard>
      )}
    </View>
  );
}
