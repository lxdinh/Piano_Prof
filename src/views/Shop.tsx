// Piano Professor — Gem shop. Spend gems on heart refills and streak freezes.
import React from 'react';
import { View, Text } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import { SHOP_ITEMS, ShopItem, buyBlockedReason, MAX_FREEZES } from '../data/shop';
import * as haptics from '../feedback/haptics';
import GlyphIcon from '../ui/GlyphIcon';
import Icon, { IconName } from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Screen from '../ui/Screen';
import { StatChip } from '../ui/atoms';

const ITEM_ICON: Record<ShopItem['id'], { icon: IconName; color: string }> = {
  hearts: { icon: 'heart', color: '#FF5C77' },
  freeze: { icon: 'shield', color: '#4FC3F7' },
};

function ShopRow({ item }: { item: ShopItem }) {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  const { activeProfile: p, premium, buyShopItem } = useApp();
  const { toast } = useRouter();
  // Premium never runs out of hearts, so a refill would be gems for nothing.
  const pointless = item.id === 'hearts' && premium;
  const blocked = !p ? null : pointless ? 'Premium hearts never run out' : buyBlockedReason(p, item.id);
  const { icon, color } = ITEM_ICON[item.id];

  const buy = () => {
    if (!buyShopItem(item.id)) return;
    haptics.success();
    toast(item.id === 'hearts' ? 'Hearts refilled' : 'Streak freeze ready');
  };

  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: isTablet ? 22 : 15, paddingHorizontal: 18, borderRadius: 22,
      backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.line, borderBottomWidth: 6,
    }}>
      <Icon name={icon} size={isTablet ? 54 : 42} color={color} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 22 : 18, color: colors.ink }}>{item.title}</Text>
        <Text style={{ fontFamily: Fonts.family.bold, fontSize: isTablet ? 17 : 14, color: colors.inkSoft }}>{item.desc}</Text>
        <Text style={{ fontFamily: Fonts.family.heavy, fontSize: 13.5, color: colors.skyInk }}>
          {blocked ?? (item.id === 'freeze' ? `You have ${p?.streakFreezes ?? 0} of ${MAX_FREEZES}` : `You have ${p?.hearts ?? 0} of 5`)}
        </Text>
      </View>
      <PPButton
        label={`${item.cost}`} size={isTablet ? 'md' : 'sm'} variant="sky" disabled={!p || !!blocked} onPress={buy}
        icon={<GlyphIcon name="gems" size={18} color="#fff" />}
      />
    </View>
  );
}

export default function Shop() {
  const { colors } = useAppTheme();
  const { activeProfile, premium } = useApp();
  const { go } = useRouter();
  const { isTablet } = useStage();

  return (
    <Screen
      title="Gem shop" sub="Earn gems from lessons and daily quests"
      right={<View style={{ paddingRight: 12 }}><StatChip kind="gems" value={activeProfile?.gems ?? 0} big /></View>}
      contentStyle={{ justifyContent: 'center' }}
    >
      <View style={{ flexDirection: 'row', gap: isTablet ? 50 : 26, alignItems: 'center', width: '100%', maxWidth: 1000, alignSelf: 'center' }}>
        <Maestro mood="magician" size={isTablet ? 240 : 150} bg={colors.selSky} float />
        <View style={{ flex: 1, gap: 12 }}>
          {SHOP_ITEMS.map((item) => <ShopRow key={item.id} item={item} />)}
          {!premium && (
            <PPButton label="Unlimited hearts with Premium" size="sm" variant="gold" icon={<Icon name="crown" size={18} color="#5a3d00" />} onPress={() => go('paywall')} style={{ alignSelf: 'flex-start' }} />
          )}
        </View>
      </View>
    </Screen>
  );
}
