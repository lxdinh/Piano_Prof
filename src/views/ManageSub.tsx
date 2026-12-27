// Piano Professor — the subscription: what you have, and who it covers.
import React from 'react';
import { View, Text, Pressable } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Screen, { Moment, ScreenHeader } from '../ui/Screen';
import { Card } from '../ui/atoms';
import { PLANS } from '../data/content';
import { useBilling } from '../billing/BillingProvider';
import { daysRemaining } from '../billing/entitlement';
import * as trustedTime from '../services/trustedTime';

function Row({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderTopWidth: 1.5, borderTopColor: colors.line }}>
      <Text style={{ fontFamily: Fonts.family.bold, fontSize: 15, color: colors.inkSoft }}>{label}</Text>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: Fonts.family.black, fontSize: 15, color: colors.ink }}>{value}</Text>
    </View>
  );
}

export default function ManageSub() {
  const { colors } = useAppTheme();
  const { profiles, seatHolders } = useApp();
  const { entitlement, status, seats, live, restore, assignSeats } = useBilling();
  const { go, toast } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();

  // Everything shown here comes from the store: this screen's whole job is to
  // tell someone the truth about what they are paying.
  const days = daysRemaining(entitlement, trustedTime.now());
  const plan = entitlement ? PLANS.find((p) => p.id === entitlement.planId) : null;
  const date = entitlement?.expiresAt != null
    ? new Date(entitlement.expiresAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : 'No end date';
  const statusLabel: Record<typeof status, string> = {
    none: 'None',
    trial: days != null ? `Free trial, ${days} ${days === 1 ? 'day' : 'days'} left` : 'Free trial',
    active: 'Active',
    cancelling: 'Cancelled',
    expired: 'Ended',
  };

  const onRestore = async () => {
    const res = await restore();
    if (!res.ok) { toast(res.message); return; }
    toast(res.entitlement ? 'Subscription restored' : 'No earlier purchase was found');
  };

  if (!entitlement || seats === 0) {
    return (
      <Moment
        header={<ScreenHeader title={tr('settings.subscription')} />}
        art={<Maestro mood="cool" size={isTablet ? 210 : 160} bg={colors.selGold} float />}
        title={status === 'expired' ? 'Your Premium has ended' : 'You’re on the free plan'}
        body="Hearts come back one at a time, every 30 minutes. Premium gives you unlimited hearts and double XP."
        actions={<>
          <PPButton label={tr('ms.seePlans')} size="md" variant="gold" onPress={() => go('paywall')} />
          <PPButton label="Restore purchases" size="md" variant="ghost" onPress={onRestore} />
        </>}
      />
    );
  }

  // Fewer seats than players: someone has to choose. Tapping a player gives
  // them a seat, taking it from whoever has held theirs longest.
  const choosing = profiles.length > seats;
  const give = (id: string) => {
    if (seatHolders.includes(id)) return;
    assignSeats([...seatHolders, id].slice(-seats));
  };

  return (
    <Screen title={tr('settings.subscription')}>
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 14 }}>
          <Card pad={16}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <Icon name="crown" size={24} color={colors.gold} />
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 21, color: colors.ink }}>
                {plan?.name ?? 'Premium'}, {entitlement.period === 'annual' ? 'yearly' : 'monthly'}
              </Text>
            </View>
            <Row label="Status" value={statusLabel[status]} />
            <Row label={entitlement.willRenew ? 'Renews' : 'Access until'} value={date} />
          </Card>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <PPButton label={tr('ms.changePlan')} size="sm" variant="sky" onPress={() => go('paywall')} />
            <PPButton label="Restore purchases" size="sm" variant="ghost" onPress={onRestore} />
          </View>
          {/* Cancelling must happen in the store — an in-app "Cancel" button
              cannot end a real subscription, and pretending otherwise leaves
              someone still being charged while the app says they are not. */}
          <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13.5, lineHeight: 19, color: colors.inkSoft }}>
            {live
              ? 'To cancel or change how you pay, open your subscriptions in the App Store or Google Play.'
              : 'Test mode. Payments aren’t switched on, so nothing is charged.'}
          </Text>
        </View>

        <Card pad={16} style={{ flex: 1, gap: 6 }}>
          <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink }}>{tr('ms.profilesUsing')}</Text>
          <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13.5, color: colors.inkSoft }}>
            {choosing
              ? `Your plan covers ${seats === 1 ? 'one player' : `${seats} players`}. Tap to choose who.`
              : `Everyone is covered (${seatHolders.length} of ${seats}).`}
          </Text>
          {profiles.map((p) => {
            const on = seatHolders.includes(p.id);
            return (
              <Pressable
                key={p.id} disabled={!choosing} onPress={() => give(p.id)}
                accessibilityRole={choosing ? 'radio' : 'text'} accessibilityState={{ checked: on }}
                accessibilityLabel={`${p.name}, ${on ? 'Premium' : tr('ms.free')}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 7, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.gold : colors.line, backgroundColor: on ? colors.selGold : 'transparent' }}
              >
                <Maestro mood={p.avatar} size={36} bg={p.bg} fit="head" />
                <Text style={{ flex: 1, fontFamily: Fonts.family.black, fontSize: 16, color: colors.ink }}>{p.name}</Text>
                <Text style={{ fontFamily: Fonts.family.black, fontSize: 14, color: on ? colors.goldInk : colors.inkSoft, marginRight: 6 }}>{on ? 'Premium' : tr('ms.free')}</Text>
              </Pressable>
            );
          })}
        </Card>
      </View>
    </Screen>
  );
}
