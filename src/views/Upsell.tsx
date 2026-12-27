// Piano Professor — out of hearts, or something is Premium.
//
// Three ways on, free ones included: someone who just ran out of hearts still
// wants to play, and "pay or leave" is how you lose them.
import React, { useEffect, useState } from 'react';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { HEART_REFILL_MS } from '../data/progress';
import { shopItem, canBuy } from '../data/shop';
import * as trustedTime from '../services/trustedTime';
import GlyphIcon from '../ui/GlyphIcon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { Moment, ScreenHeader } from '../ui/Screen';

export default function Upsell() {
  const { colors } = useAppTheme();
  const { activeProfile: p, premium, buyShopItem } = useApp();
  const { params, go, back, replace, toast } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const hearts = (params.reason ?? 'hearts') === 'hearts';
  const refill = shopItem('hearts');

  // Tick while waiting, so the minutes shown are always the real ones.
  const [now, setNow] = useState(() => trustedTime.now());
  useEffect(() => {
    if (!hearts) return;
    const id = setInterval(() => setNow(trustedTime.now()), 5000);
    return () => clearInterval(id);
  }, [hearts]);

  const refilled = hearts && !!p && (p.hearts > 0 || premium);
  const waitMin = p?.heartsAt ? Math.max(1, Math.ceil((p.heartsAt + HEART_REFILL_MS - now) / 60_000)) : 30;

  if (refilled) {
    return (
      <Moment
        header={<ScreenHeader close />} title="You have hearts again"
        art={<Maestro mood="cheer" size={isTablet ? 220 : 170} bg={colors.selGreen} float />}
        body="Pick up the lesson where you left off."
        actions={<PPButton label={tr('common.gotIt')} size="lg" variant="green" onPress={back} />}
      />
    );
  }

  return (
    <Moment
      header={<ScreenHeader close />}
      art={<Maestro mood={hearts ? 'sad' : 'confused'} size={isTablet ? 220 : 170} bg={hearts ? colors.surface2 : colors.selGold} float />}
      title={hearts ? tr('up.heartsTitle') : 'That one is Premium'}
      body={hearts
        ? `${tr('up.nextHeart')} ${waitMin} min. Until then, free play and the chord library are always open.`
        : 'Premium lessons come with unlimited hearts and double XP, for you or the whole family.'}
      actions={<>
        {hearts && p && canBuy(p, 'hearts') && (
          <PPButton
            label={`Refill for ${refill.cost}`} size="md" variant="sky" icon={<GlyphIcon name="gems" size={19} color="#fff" />}
            onPress={() => { if (buyShopItem('hearts')) { toast('Hearts refilled'); back(); } }}
          />
        )}
        <PPButton label={tr('up.goPremium')} size="md" variant="gold" onPress={() => go('paywall')} />
        <PPButton label={tr('up.practiceFree')} size="md" variant="ghost" onPress={() => replace('practice')} />
      </>}
    />
  );
}
