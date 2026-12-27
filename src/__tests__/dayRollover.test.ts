import { applyDayRollover, liveStreak, songsLearned } from '../data/progress';
import { questsToday, claimableCount } from '../data/quests';
import { Profile } from '../data/content';

const base: Profile = {
  id: 't', name: 'Test', avatar: 'cool', bg: '#fff', color: '#58CC02',
  streak: 9, xp: 100, gems: 10, hearts: 5, levelId: 'kg', grade: 1,
  placed: true, path: 'chords', lastUnit: '', lang: 'en', progress: {},
  todayXp: 60, todayLessons: 3, todayPerfect: true, lastActiveDate: '2026-07-20',
};

describe('a new day', () => {
  it('starts at zero XP instead of showing yesterday’s', () => {
    expect(applyDayRollover(base, '2026-07-21').todayXp).toBe(0);
  });

  it('does not let yesterday’s quests be collected again', () => {
    const claimed = { ...base, questDay: '2026-07-20', questsClaimed: questsToday(base, '2026-07-20').map((q) => q.quest.id) };
    expect(claimableCount(claimed, '2026-07-20')).toBe(0);
    expect(claimableCount(applyDayRollover(claimed, '2026-07-21'), '2026-07-21')).toBe(0);
  });

  it('changes nothing on the same day, or while the clock looks tampered with', () => {
    expect(applyDayRollover(base, '2026-07-20')).toBe(base);
    expect(applyDayRollover(base, '2026-07-21', true)).toBe(base);
  });

  it('returns the same profile once cleared, so the timer does not re-render', () => {
    const cleared = applyDayRollover(base, '2026-07-21');
    expect(applyDayRollover(cleared, '2026-07-21')).toBe(cleared);
  });
});

describe('the streak on show', () => {
  it('holds today and tomorrow', () => {
    expect(liveStreak(base, false, '2026-07-20')).toBe(9);
    expect(liveStreak(base, false, '2026-07-21')).toBe(9);
  });
  it('reads zero once a day was missed', () => {
    expect(liveStreak(base, false, '2026-07-22')).toBe(0);
  });
  it('still shows while a freeze or the monthly repair can save it', () => {
    expect(liveStreak({ ...base, streakFreezes: 1 }, false, '2026-07-22')).toBe(9);
    expect(liveStreak(base, true, '2026-07-22')).toBe(9);
    expect(liveStreak({ ...base, lastRepairMonth: '2026-07' }, true, '2026-07-22')).toBe(0);
  });
  it('leaves a brand-new profile’s gifted day alone', () => {
    expect(liveStreak({ ...base, streak: 1, lastActiveDate: undefined }, false, '2026-07-22')).toBe(1);
  });
});

it('counts songs learned from imported sheet music', () => {
  expect(songsLearned({ ...base, progress: { k3: 3, 'course-song-abc': 3, k1: 3 } })).toBe(2);
});
