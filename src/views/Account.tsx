// Piano Professor — Account. Nobody needs one to play; it exists to carry
// progress between devices. That only works once the cloud is connected
// (src/account/firebaseConfig.ts), and until then this screen says so rather
// than promising a backup that isn't there.
import React from 'react';
import { View, Text } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useAccount } from '../account/AccountProvider';
import { backendName } from '../account/backend';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { Moment, ScreenHeader } from '../ui/Screen';

export default function Account() {
  const { colors } = useAppTheme();
  const { account, syncedAt, pendingSync, signOut } = useAccount();
  const { go, back, toast } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const cloud = backendName() === 'firebase';
  const header = <ScreenHeader title={tr('settings.account')} />;
  const size = isTablet ? 210 : 160;

  if (account && !account.isAnonymous) {
    const sync = !cloud ? 'Saved on this device only'
      : pendingSync ? 'Waiting for an internet connection'
        : syncedAt ? 'Backed up' : 'Backing up…';
    return (
      <Moment
        header={header} title={account.displayName ?? 'Your account'}
        art={<Maestro mood="cool" size={size} bg={colors.selGreen} ring={5} ringColor={colors.green} float />}
        actions={<PPButton label="Sign out" size="md" variant="white" onPress={async () => { await signOut(); toast('Signed out. Your progress stays on this device.'); back(); }} />}
      >
        <View style={{ width: '100%', maxWidth: 420, gap: 8 }}>
          {[['Email', account.email ?? 'None'], ['Progress', sync]].map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 14, paddingVertical: 9, borderBottomWidth: 1.5, borderBottomColor: colors.line }}>
              <Text style={{ fontFamily: Fonts.family.bold, fontSize: 15.5, color: colors.inkSoft }}>{k}</Text>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: Fonts.family.black, fontSize: 15.5, color: colors.ink }}>{v}</Text>
            </View>
          ))}
        </View>
      </Moment>
    );
  }

  return (
    <Moment
      header={header}
      title={cloud ? 'Keep your progress safe' : 'Your progress is saved on this device'}
      art={<Maestro mood="wow" size={size} bg={colors.selSky} ring={5} ringColor={colors.sky} float />}
      body={cloud
        ? 'A free account backs up the whole family’s streaks and XP, so you can carry on from any device.'
        : 'You can make an account now. Backing up to the cloud isn’t switched on yet, so it won’t move to another device.'}
      actions={<>
        <PPButton label="Create account" size="md" variant="green" onPress={() => go('signIn', { mode: 'signup' })} />
        <PPButton label="Sign in" size="md" variant="white" onPress={() => go('signIn', { mode: 'signin' })} />
      </>}
    />
  );
}
