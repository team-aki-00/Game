'use client';

import React, { useMemo, useState } from 'react';
import {
  Award,
  Brain,
  Calendar,
  Check,
  Coins,
  Flag,
  Heart,
  Loader2,
  Lock,
  Magnet,
  MessageCircle,
  Compass,
  Clock,
  Shield,
  Sparkles,
  Star,
  Users,
  Zap,
  Plus,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';
import { StrategyAdvisorModal } from '@/components/game/StrategyAdvisorModal';
import { useApp } from '@/components/providers/AppProviders';
import {
  ACHIEVEMENTS,
  DECO,
  TIERS,
  type CosmeticSlot,
} from '@/game/shared/constants';
import { computeLevel, computeTierIndex, getDailyReward } from '@/game/shared/rules';
import { clientApiFetch } from '@/lib/api/client';
import type { UserProfile } from '@/game/shared/types';

const SHOP_TABS: Array<{ slot: CosmeticSlot; label: string }> = [
  { slot: 'f', label: 'Frames' },
  { slot: 't', label: 'Titles' },
  { slot: 'c', label: 'Name Colors' },
  { slot: 'b', label: 'Badges' },
  { slot: 'p', label: 'Pets' },
];

function BadgeIcon({ kind, className = 'w-4 h-4' }: { kind?: string; className?: string }) {
  switch (kind) {
    case 's':
      return <Zap className={className} />;
    case 'h':
      return <Shield className={className} />;
    case 't':
      return <Star className={className} />;
    case 'l':
      return <Heart className={className} />;
    case 'o':
      return <Compass className={className} />;
    case 'f':
      return <Flag className={className} />;
    case 'c':
      return <Clock className={className} />;
    case 'b':
      return <MessageCircle className={className} />;
    case 'u':
      return <Users className={className} />;
    case 'm':
      return <Magnet className={className} />;
    case 'd':
      return <Plus className={className} />;
    default:
      return null;
  }
}

function isAchievementEligible(id: string, user: UserProfile): boolean {
  switch (id) {
    case 'a1':
      return user.matchesPlayed >= 1;
    case 'a2':
      return user.wins >= 1;
    case 'a3':
      return user.totalCoinsCollected >= 300;
    case 'a4':
      return user.bestRoundCoins >= 40;
    case 'a5':
      return user.level >= 5;
    case 'a6':
      return user.stormWins >= 1;
    default:
      return false;
  }
}

function ProfileContent() {
  const { user, setUser, showToast } = useApp();
  const [slot, setSlot] = useState<CosmeticSlot>('f');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);

  const levelInfo = useMemo(() => computeLevel(user?.xp ?? 0), [user?.xp]);
  const tierInfo = useMemo(() => TIERS[computeTierIndex(user?.rp ?? 0)], [user?.rp]);

  if (!user) return null;

  const frameDef = DECO.f.find((i) => i.id === user.equippedCosmetics.f) ?? DECO.f[0];
  const titleDef = DECO.t.find((i) => i.id === user.equippedCosmetics.t) ?? DECO.t[0];
  const colorDef = DECO.c.find((i) => i.id === user.equippedCosmetics.c) ?? DECO.c[0];
  const badgeDef = DECO.b.find((i) => i.id === user.equippedCosmetics.b) ?? DECO.b[0];
  const petDef = DECO.p.find((i) => i.id === user.equippedCosmetics.p) ?? DECO.p[0];

  const isGradientName = Boolean(colorDef.css?.includes('gradient'));

  const handleBuyOrEquip = async (category: CosmeticSlot, itemId: number) => {
    setError(null);
    const key = `${category}-${itemId}`;
    setBusyKey(key);
    const res = await clientApiFetch<{ user?: UserProfile; error?: string }>(
      '/api/proxy/shop/purchase',
      {
        method: 'POST',
        body: JSON.stringify({ category, itemId }),
      },
    );
    setBusyKey(null);
    if (!res.ok || !res.data.user) {
      setError(res.data?.error || 'Could not update cosmetic item.');
      return;
    }
    setUser(res.data.user);
    showToast('Updated your Trailmates ID!');
  };

  const handleClaimDaily = async () => {
    setError(null);
    setBusyKey('daily');
    const res = await clientApiFetch<{
      user?: UserProfile;
      reward?: { coins: number; gems: number };
      error?: string;
    }>('/api/proxy/daily/claim', { method: 'POST' });
    setBusyKey(null);
    if (!res.ok || !res.data.user) {
      setError(res.data?.error || 'Could not claim daily reward.');
      return;
    }
    setUser(res.data.user);
    const r = res.data.reward;
    showToast(
      r
        ? `Claimed +${r.coins} coins${r.gems ? ` & +${r.gems} gems` : ''}!`
        : 'Daily reward claimed!',
    );
  };

  const handleClaimAchievement = async (achievementId: string) => {
    setError(null);
    setBusyKey(`ach-${achievementId}`);
    const res = await clientApiFetch<{ user?: UserProfile; error?: string }>(
      '/api/proxy/achievements/claim',
      {
        method: 'POST',
        body: JSON.stringify({ achievementId }),
      },
    );
    setBusyKey(null);
    if (!res.ok || !res.data.user) {
      setError(res.data?.error || 'Could not claim achievement.');
      return;
    }
    setUser(res.data.user);
    showToast('Achievement reward claimed!');
  };

  const activeItems = DECO[slot];
  const ownedIds = user.ownedCosmetics[slot] ?? [0];
  const equippedId = user.equippedCosmetics[slot] ?? 0;

  return (
    <AppShell>
      <div className="space-y-6 pb-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl tm-logo inline-block leading-none">
              My Profile
            </h1>
            <p className="text-sm font-bold text-[#d9defa] mt-1">
              Customize your Trailmates ID, claim daily streaks, and unlock achievements.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCoachOpen(true)}
            className="tm-btn tm-btn-sky px-4 py-2 text-sm"
          >
            <Brain className="w-4 h-4" />
            Strategy Coach
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-[3px] border-[#b42318] rounded-2xl px-4 py-3"
          >
            {error}
          </p>
        )}

        {/* Signature My ID Card + Stats */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div
            className="lg:col-span-2 p-1.5 rounded-[24px] border-[3px] border-[#1d2340] shadow-[0_5px_0_#1d2340]"
            style={{ background: frameDef.css || '#c9cfe8' }}
          >
            <div className="rounded-[18px] bg-[#181c42] text-[#fff6df] p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5">
              <div className="w-24 h-24 rounded-2xl border-[3px] border-[#1d2340] bg-[#2a3366] flex items-center justify-center shrink-0">
                <HeroPreview skinId={user.equippedSkin} size={82} />
              </div>
              <div className="flex-1 text-center sm:text-left space-y-2 min-w-0 w-full">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span
                    className={`font-display text-3xl leading-none ${
                      isGradientName ? 'bg-clip-text text-transparent' : ''
                    }`}
                    style={
                      isGradientName
                        ? { backgroundImage: colorDef.css }
                        : { color: colorDef.css || '#fff6df' }
                    }
                  >
                    {user.username}
                  </span>
                  {badgeDef.k && (
                    <span
                      className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#ffc928] text-[#1d2340] border-2 border-[#1d2340]"
                      title={badgeDef.n}
                    >
                      <BadgeIcon kind={badgeDef.k} />
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs font-extrabold">
                  <span className="px-2.5 py-0.5 rounded-lg bg-white/15">{titleDef.n}</span>
                  <span
                    className="px-2.5 py-0.5 rounded-lg text-[#1d2340]"
                    style={{ backgroundColor: tierInfo.c }}
                  >
                    {tierInfo.n} · {user.rp} RP
                  </span>
                  {petDef.id > 0 && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#3ddc97]/25 text-[#3ddc97]">
                      Pet: {petDef.n}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs font-extrabold pt-1 justify-center sm:justify-start">
                  <span className="tabular-nums">LV {levelInfo.level}</span>
                  <div className="w-40 h-2.5 rounded-full bg-white/15 overflow-hidden border border-white/25">
                    <div
                      className="h-full bg-[#3ddc97]"
                      style={{ width: `${levelInfo.progressPct}%` }}
                    />
                  </div>
                  <span className="tabular-nums opacity-80">
                    {levelInfo.currentXp}/{levelInfo.neededXp} XP
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="tm-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between text-base font-extrabold tabular-nums">
              <span className="inline-flex items-center gap-2">
                <span className="tm-coin-dot" />
                {user.bankCoins} coins
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="tm-gem" />
                {user.gems} gems
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-2.5 rounded-xl bg-black/5">
                <div className="font-display text-2xl tabular-nums">{user.wins}</div>
                <div className="text-[11px] font-extrabold opacity-70">Wins</div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/5">
                <div className="font-display text-2xl tabular-nums">{user.matchesPlayed}</div>
                <div className="text-[11px] font-extrabold opacity-70">Matches</div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/5">
                <div className="font-display text-2xl tabular-nums">{user.bestRoundCoins}</div>
                <div className="text-[11px] font-extrabold opacity-70">Best Round</div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/5">
                <div className="font-display text-2xl tabular-nums">{user.totalCoinsCollected}</div>
                <div className="text-[11px] font-extrabold opacity-70">Total Coins</div>
              </div>
            </div>
          </div>
        </section>

        {/* Daily Reward 7-day Streak */}
        <section className="tm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              <h2 className="font-display text-2xl">Daily Login Streak</h2>
              <span className="text-xs font-extrabold opacity-70 tabular-nums">
                Current streak: {user.dailyStreak} {user.dailyStreak === 1 ? 'day' : 'days'}
              </span>
            </div>
            <button
              type="button"
              disabled={user.dailyClaimedToday || busyKey === 'daily'}
              onClick={handleClaimDaily}
              className="tm-btn tm-btn-mint px-5 py-2 text-sm"
            >
              {busyKey === 'daily' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : user.dailyClaimedToday ? (
                <>
                  <Check className="w-4 h-4" />
                  Claimed Today
                </>
              ) : (
                'Claim Today’s Reward'
              )}
            </button>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {[1, 2, 3, 4, 5, 6, 7].map((day) => {
              const r = getDailyReward(day);
              const activeDay = ((user.dailyStreak - (user.dailyClaimedToday ? 0 : 0)) % 7) || 0;
              const completed = user.dailyClaimedToday
                ? day <= (activeDay === 0 && user.dailyStreak > 0 ? 7 : activeDay)
                : day <= activeDay;
              return (
                <div
                  key={day}
                  className={`p-2 rounded-xl border-2 border-[#1d2340] text-center ${
                    completed ? 'bg-[#3ddc97]/30' : 'bg-black/5'
                  }`}
                >
                  <div className="text-[11px] font-extrabold opacity-75">D{day}</div>
                  <div className="font-display text-sm tabular-nums">{r.coins}c</div>
                  {r.gems > 0 && (
                    <div className="text-[10px] font-extrabold text-[#1f8f88] tabular-nums">
                      +{r.gems}g
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Cosmetic Shop */}
        <section className="tm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl flex items-center gap-2">
              <Sparkles className="w-5 h-5" />
              Customize ID &amp; Pets
            </h2>
            <div className="flex flex-wrap gap-2">
              {SHOP_TABS.map((t) => (
                <button
                  key={t.slot}
                  type="button"
                  onClick={() => setSlot(t.slot)}
                  className={`tm-btn px-3.5 py-1.5 text-xs ${
                    slot === t.slot ? 'tm-btn-sun' : 'tm-btn-cream'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {activeItems.map((item) => {
              const owned = ownedIds.includes(item.id) || item.id === 0;
              const equipped = equippedId === item.id;
              const levelLocked = Boolean(item.lv && user.level < item.lv && !owned);
              const busy = busyKey === `${slot}-${item.id}`;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={busy || levelLocked}
                  onClick={() => handleBuyOrEquip(slot, item.id)}
                  className={`p-3 rounded-2xl border-[3px] border-[#1d2340] flex flex-col items-center gap-2 transition-transform ${
                    equipped ? 'ring-4 ring-[#3ddc97] bg-[#3ddc97]/15' : 'bg-white/60 dark:bg-[#1d2340]/40'
                  } ${levelLocked ? 'opacity-60 cursor-not-allowed' : 'hover:-translate-y-0.5'}`}
                >
                  {slot === 'f' && (
                    <div
                      className="w-16 h-10 rounded-xl border-2 border-[#1d2340]"
                      style={{ background: item.css || '#c9cfe8' }}
                    />
                  )}
                  {slot === 'c' && (
                    <div
                      className="font-display text-lg bg-[#181c42] px-3 py-1 rounded-xl border-2 border-[#1d2340]"
                      style={
                        item.css?.includes('gradient')
                          ? {
                              backgroundImage: item.css,
                              WebkitBackgroundClip: 'text',
                              color: 'transparent',
                            }
                          : { color: item.css || '#fff6df' }
                      }
                    >
                      Aa
                    </div>
                  )}
                  {slot === 'b' && (
                    <div className="w-10 h-10 rounded-xl bg-[#ffc928] text-[#1d2340] border-2 border-[#1d2340] flex items-center justify-center">
                      {item.k ? <BadgeIcon kind={item.k} className="w-5 h-5" /> : '—'}
                    </div>
                  )}
                  {slot === 'p' && (
                    <div
                      className="w-10 h-10 rounded-full border-2 border-[#1d2340]"
                      style={{ backgroundColor: item.c || '#c9cfe8' }}
                    />
                  )}
                  <span className="font-display text-sm text-center leading-tight">{item.n}</span>
                  <span className="text-[11px] font-extrabold inline-flex items-center gap-1 tabular-nums">
                    {busy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : equipped ? (
                      <>
                        <Check className="w-3 h-3 text-[#2fae7c]" /> Equipped
                      </>
                    ) : owned ? (
                      'Equip'
                    ) : levelLocked ? (
                      <>
                        <Lock className="w-3 h-3" /> LV {item.lv}
                      </>
                    ) : item.g ? (
                      <>
                        <span className="tm-gem w-2.5 h-2.5" /> {item.cost}
                      </>
                    ) : (
                      <>
                        <Coins className="w-3 h-3 text-[#c78a0b]" /> {item.cost ?? 0}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Achievements */}
        <section className="tm-card p-5 space-y-4">
          <h2 className="font-display text-2xl flex items-center gap-2">
            <Award className="w-5 h-5" />
            Achievements
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ACHIEVEMENTS.map((ach) => {
              const claimed = user.claimedAchievements.includes(ach.id);
              const eligible = isAchievementEligible(ach.id, user);
              return (
                <div
                  key={ach.id}
                  className="p-3.5 rounded-2xl border-2 border-[#1d2340] bg-white/60 dark:bg-[#1d2340]/40 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-display text-base">{ach.n}</div>
                    <div className="text-xs font-bold opacity-75">{ach.d}</div>
                    <div className="text-[11px] font-extrabold opacity-80 mt-0.5 tabular-nums">
                      Reward: {ach.coins} coins{ach.gems ? ` + ${ach.gems} gems` : ''}
                    </div>
                  </div>
                  {claimed ? (
                    <span className="text-xs font-extrabold text-[#2fae7c] inline-flex items-center gap-1 shrink-0">
                      <Check className="w-4 h-4" /> Claimed
                    </span>
                  ) : eligible ? (
                    <button
                      type="button"
                      disabled={busyKey === `ach-${ach.id}`}
                      onClick={() => handleClaimAchievement(ach.id)}
                      className="tm-btn tm-btn-mint px-3.5 py-1.5 text-xs"
                    >
                      Claim
                    </button>
                  ) : (
                    <span className="text-xs font-extrabold opacity-55 shrink-0">In progress</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <StrategyAdvisorModal open={coachOpen} onClose={() => setCoachOpen(false)} />
    </AppShell>
  );
}

export default function ProfilePage() {
  return (
    <AuthGuard title="Sign in to view your profile">
      <ProfileContent />
    </AuthGuard>
  );
}
