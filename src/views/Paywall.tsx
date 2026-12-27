// Piano Professor — Paywall: what Premium does, and which plan.
//
// Every line in BENEFITS is something the app does today. Add to it when a perk
// ships, not before: people pay on the strength of this list.
import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { IconButton } from '../ui/Screen';
import { Segmented } from '../ui/atoms';
import { PLANS } from '../data/content';
import { useBilling } from '../billing/BillingProvider';
import { BillingPeriod, PlanId } from '../billing/types';

const BROWN = '#4A3200';
const BENEFITS = [
  'Unlimited hearts, so a mistake never ends a lesson',
  'Double XP for every lesson',
  'One missed day a month won’t break your streak',
  'Premium lessons, as each one comes out',
];
/** Used only until the store answers: monthly costs 1.6 times as much. */
const MONTHLY_MARKUP = 1.6;

export default function Paywall() {
  const { colors } = useAppTheme();
  const { activeId } = useApp();
  const { back, replace, toast } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const [cycle, setCycle] = useState<BillingPeriod>('annual');
  const [planId, setPlanId] = useState<PlanId>('family');
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { products, purchase, restore, live, assigned, assignSeats } = useBilling();

  /** Store-priced product for a plan at the selected cycle, if the store has it. */
  const productFor = (id: string, period = cycle) => products.find((p) => p.planId === id && p.period === period);

  // The store knows the buyer's currency and tax; our own sums do not. These
  // figures only stand in while it has not answered. PLANS holds a price per
  // month, so a year is twelve of them.
  const priceOf = (id: string, monthly: number) => productFor(id)?.priceLabel
    ?? `$${(cycle === 'annual' ? monthly * 12 : monthly * MONTHLY_MARKUP).toFixed(2)}`;
  const per = cycle === 'annual' ? 'a year' : 'a month';

  const yearly = productFor(planId, 'annual');
  const monthlyP = productFor(planId, 'monthly');
  const saving = yearly && monthlyP && monthlyP.priceMicros > 0
    ? Math.round((1 - yearly.priceMicros / (monthlyP.priceMicros * 12)) * 100)
    : Math.round((1 - 1 / MONTHLY_MARKUP) * 100);

  const selected = productFor(planId);
  const plan = PLANS.find((p) => p.id === planId) ?? PLANS[0];
  const trialDays = selected?.trialDays ?? null;

  const buy = async () => {
    if (!selected) {
      setError('The store didn’t answer. Check your internet connection and try again.');
      return;
    }
    setError(null);
    setBusy('buy');
    const res = await purchase(selected.productId);
    setBusy(null);
    if (res.ok) {
      // Seats fill in the order profiles were made. Without this, a parent who
      // bought the one-person plan on their own profile gave it to their eldest.
      if (activeId) assignSeats([activeId, ...assigned.filter((id) => id !== activeId)]);
      replace('premiumWelcome');
      return;
    }
    if (res.cancelled) return; // backing out is not an error
    setError(res.message);
  };

  // Both stores require a visible restore path, and it is the only way someone
  // who already pays gets their subscription back on a new device.
  const restorePurchases = async () => {
    setError(null);
    setBusy('restore');
    const res = await restore();
    setBusy(null);
    if (!res.ok) { setError(res.message); return; }
    if (res.entitlement) { toast('Subscription restored'); back(); }
    else setError('No earlier purchase was found on this store account.');
  };

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {/* what you get */}
      <View style={{ width: isTablet ? '40%' : '38%', paddingLeft: isTablet ? 30 : 12, paddingRight: isTablet ? 34 : 20, justifyContent: 'center', gap: isTablet ? 18 : 10 }}>
        <LinearGradient pointerEvents="none" colors={['#FFCB2E', '#F5A623']} style={{ position: 'absolute', top: 0, bottom: 0, left: -160, right: 0 }} />
        <View style={{ flexDirection: isTablet ? 'column' : 'row', alignItems: isTablet ? 'flex-start' : 'center', gap: 12, marginTop: isTablet ? 0 : 30 }}>
          <Maestro mood="trophy" size={isTablet ? 170 : 76} bg="#ffffff66" ring={4} ringColor="#ffffff99" float />
          <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 42 : 29, lineHeight: isTablet ? 50 : 36, color: BROWN }}>Premium</Text>
        </View>
        {BENEFITS.map((b) => (
          <View key={b} style={{ flexDirection: 'row', gap: 9 }}>
            <Icon name="check" size={isTablet ? 22 : 18} color={BROWN} />
            <Text style={{ flex: 1, fontFamily: Fonts.family.heavy, fontSize: isTablet ? 18 : 14, lineHeight: isTablet ? 25 : 19, color: BROWN }}>{b}</Text>
          </View>
        ))}
        <IconButton icon="close" label="Close" onPress={back} color={BROWN} style={{ position: 'absolute', top: 8, left: 4 }} />
      </View>

      {/* which plan */}
      <View style={{ flex: 1, paddingLeft: isTablet ? 44 : 20, paddingRight: isTablet ? 40 : 12, paddingVertical: isTablet ? 40 : 10, justifyContent: 'center' }}>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: isTablet ? 14 : 8, paddingBottom: isTablet ? 22 : 10 }}>
          <Segmented
            value={cycle} onChange={(v) => setCycle(v as BillingPeriod)}
            options={[{ value: 'annual', label: `Yearly, save ${saving}%` }, { value: 'monthly', label: tr('pw.monthly') }]}
          />
          {PLANS.map((p) => {
            const on = planId === p.id;
            const price = priceOf(p.id, p.monthly);
            const who = p.profiles === 1 ? 'For one player' : p.profiles === 2 ? 'For two players' : `For up to ${p.profiles} players`;
            return (
              <Pressable key={p.id} onPress={() => setPlanId(p.id as PlanId)}
                accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${p.name}. ${who}. ${price} ${per}`}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: isTablet ? 18 : 7, paddingHorizontal: isTablet ? 20 : 14, borderRadius: 18,
                  backgroundColor: on ? colors.selGold : colors.surface,
                  borderWidth: 2.5, borderColor: on ? colors.gold : colors.line, borderBottomWidth: isTablet ? 6 : 5,
                }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2.5, borderColor: on ? colors.goldInk : colors.inkFaint, alignItems: 'center', justifyContent: 'center' }}>
                  {on && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.goldInk }} />}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 22 : 18, color: colors.ink }}>{p.name}</Text>
                    {p.best && (
                      <View style={{ backgroundColor: colors.greenInk, borderRadius: 999, paddingVertical: 2, paddingHorizontal: 9 }}>
                        <Text style={{ fontFamily: Fonts.family.black, fontSize: 12, color: colors.surface }}>{tr('pw.best')}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontFamily: Fonts.family.bold, fontSize: isTablet ? 15 : 13, color: colors.inkSoft }}>{who}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 24 : 19, color: colors.ink }}>{price}</Text>
                  <Text style={{ fontFamily: Fonts.family.bold, fontSize: 12.5, color: colors.inkSoft }}>{per}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ gap: isTablet ? 12 : 6 }}>
          {error && (
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: Fonts.family.bold, fontSize: 13.5, color: colors.errorInk }}>{error}</Text>
          )}
          <PPButton
            // Only promise a trial the store actually offers on this product.
            label={busy === 'buy' ? 'One moment…' : trialDays ? `Start ${trialDays}-day free trial` : 'Subscribe'}
            size={isTablet ? 'lg' : 'md'} variant="green" full onPress={buy} disabled={busy != null}
            icon={busy === 'buy' ? <ActivityIndicator color="#fff" /> : undefined}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Text style={{ flex: 1, fontFamily: Fonts.family.bold, fontSize: 12.5, lineHeight: 17, color: colors.inkSoft }}>
              {!live
                // Never let a tester believe a real sale happened.
                ? 'Test mode. Payments aren’t switched on, so nothing is charged.'
                : trialDays
                  ? `Then ${priceOf(plan.id, plan.monthly)} ${per}. Cancel before the trial ends and you pay nothing.`
                  : `${priceOf(plan.id, plan.monthly)} ${per}. Cancel any time in your store account.`}
            </Text>
            <Pressable onPress={restorePurchases} disabled={busy != null} accessibilityRole="button" hitSlop={10} style={{ paddingVertical: 6 }}>
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 13.5, color: colors.skyInk }}>{busy === 'restore' ? 'Checking…' : 'Restore purchases'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
