// Piano Professor — flash the LED module's firmware over Bluetooth.
//
// Reached automatically when pairing finds a board in RECOVERY mode (running
// the factory image, advertising only the OTA service), and manually from
// Settings. The transfer itself lives in src/ble/ota.ts; this screen is the
// picker, the progress and the plain-language failure messages.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Device } from 'react-native-ble-plx';
import { useAppTheme } from '../theme/AppTheme';
import { useHardwareBack, useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { Moment, ScreenHeader } from '../ui/Screen';
import { ProgressBar } from '../ui/atoms';
import { base64ToBytes } from '../ble/base64';
import { OtaSession, OtaProgress, OTA_PHASE_LABEL, OtaError } from '../ble/ota';
import { useHardware } from '../state/HardwareProvider';

const fmtKb = (n: number) => `${Math.round(n / 1024)} KB`;

export default function FirmwareUpdate() {
  const { colors } = useAppTheme();
  const { params, go, toast } = useRouter();
  const { isTablet } = useStage();
  // Prefer the provider's live handle. A Device passed through route params is
  // only as good as whoever owned it — which is exactly how this screen used to
  // receive an already-cancelled connection.
  const { bleDevice } = useHardware();
  const device = bleDevice ?? (params.device as Device | undefined) ?? undefined;

  const [image, setImage] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [progress, setProgress] = useState<OtaProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<OtaSession | null>(null);
  const busy = progress != null
    && !['done', 'failed', 'idle'].includes(progress.phase);

  // Never leave a half-finished transfer running behind the user's back.
  useEffect(() => () => { sessionRef.current?.cancel(); }, []);

  const pick = useCallback(async () => {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*', copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      const b64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      setImage(base64ToBytes(b64));
      setFileName(asset.name ?? 'firmware.bin');
    } catch {
      setError("That file couldn't be opened. Save it to your phone first, then choose it again.");
    }
  }, []);

  const flash = useCallback(async () => {
    if (!device || !image) return;
    setError(null);
    const session = new OtaSession(device);
    sessionRef.current = session;
    try {
      // `run` resolves false when the user cancelled — congratulating them on an
      // update they just stopped is worse than saying nothing.
      if (await session.run(image, setProgress)) toast('Light strip updated');
    } catch (e) {
      setError(e instanceof OtaError ? e.message : 'The update stopped before it finished. Keep your phone close to the strip and try again.');
    }
  }, [device, image, toast]);

  // The transfer hides every other way off this screen, so this is the only
  // escape from a module that has stopped acking. Without it a stalled update
  // meant force-quitting the app.
  const cancel = useCallback(() => { sessionRef.current?.cancel(); }, []);

  // Android's back button would leave mid-transfer and abort it. While data is
  // on its way, the Cancel button is the only way out.
  useHardwareBack(() => busy);

  const art = isTablet ? 160 : 128;

  // ── no board handed in ──
  if (!device) {
    return (
      <Moment
        header={<ScreenHeader close />} title="Connect your light strip first"
        art={<Maestro mood="teach" size={art} bg={colors.surface2} />}
        body="The update is sent over Bluetooth, so the strip has to be connected."
        actions={<PPButton label="Connect" size="md" variant="sky" onPress={() => go('pair')} />}
      />
    );
  }

  const done = progress?.phase === 'done';
  const pct = progress && progress.totalBytes
    ? Math.round((progress.bytesSent / progress.totalBytes) * 100) : 0;

  return (
    <Moment
      header={busy ? undefined : <ScreenHeader close />}
      title={done ? 'Light strip updated' : busy ? 'Updating your light strip' : 'Update your light strip'}
      art={<Maestro mood={done ? 'trophy' : error ? 'confused' : 'teach'} size={art} bg={colors.surface2} float={!busy} />}
      body={done ? 'It restarts by itself. Connect it again to carry on.'
        : busy ? 'Keep your phone close and leave the strip switched on.'
          : 'Choose the update file (firmware.bin) you were sent for your strip.'}
      actions={done ? (
        <PPButton label="Connect" size="md" variant="green" onPress={() => go('pair')} />
      ) : busy ? (
        <PPButton label="Cancel update" size="sm" variant="ghost" onPress={cancel} />
      ) : (
        <>
          {image && <PPButton label="Install update" size="md" variant="green" onPress={flash} />}
          <PPButton
            label={image ? 'Choose another' : 'Choose file'}
            size="md" variant={image ? 'ghost' : 'sky'} onPress={pick}
          />
        </>
      )}
    >
      {image && !done && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="check" size={18} color={colors.greenInk} />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: Fonts.family.bold, fontSize: 14, color: colors.ink }}>
            {fileName}, {fmtKb(image.length)}
          </Text>
        </View>
      )}

      {progress && !done && (
        <View style={{ width: '100%', maxWidth: 460, gap: 6 }} accessibilityLiveRegion="polite">
          <ProgressBar value={pct} height={12} color={colors.sky} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>{OTA_PHASE_LABEL[progress.phase]}</Text>
            {progress.phase === 'transferring' && (
              <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>
                {pct}%{progress.etaSeconds != null ? `, about ${progress.etaSeconds}s left` : ''}
              </Text>
            )}
          </View>
        </View>
      )}

      {error && (
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: Fonts.family.bold, fontSize: 14, color: colors.errorInk }}>{error}</Text>
      )}
    </Moment>
  );
}
