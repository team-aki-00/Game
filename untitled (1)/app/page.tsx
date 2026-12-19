'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Brain,
  Check,
  Coins,
  Globe,
  Loader2,
  Lock,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useApp } from '@/components/providers/AppProviders';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';
import { StrategyAdvisorModal } from '@/components/game/StrategyAdvisorModal';
import {
  MAPS,
  MODE_DISPLAY_ORDER,
  MODES,
  SKINS,
  TIERS,
  type ModeId,
} from '@/game/shared/constants';
import { computeLevel, computeTierIndex } from '@/game/shared/rules';
import { clientApiFetch } from '@/lib/api/client';
import type { UserProfile } from '@/game/shared/types';

const SHOWCASE_SKINS = [0, 1, 3, 4, 9, 18];

export default function HomePage() {
  const router = useRouter();
  const { user, setUser, authLoading, health, connectionState, onlineCount, showToast } = useApp();
  const [selectedMode, setSelectedMode] = useState<ModeId>(3);
  const [selectedMap, setSelectedMap] = useState<number>(0);
  const [shopBusyId, setShopBusyId] = useState<number | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);

  const levelInfo = useMemo(() => computeLevel(user?.xp ?? 0), [user?.xp]);
  const tierInfo = useMemo(() => TIERS[computeTierIndex(user?.rp ?? 0)], [user?.rp]);

  const handleSkinAction = async (skinId: number) => {
    if (!user) return;
    setShopError(null);
    setShopBusyId(skinId);
    const res = await clientApiFetch<{ user?: UserProfile; error?: string }>(
      '/api/proxy/shop/purchase',
      {
        method: 'POST',
        body: JSON.stringify({ category: 'skin', itemId: skinId }),
      },
    );
    setShopBusyId(null);
    if (!res.ok || !res.data.user) {
      setShopError(res.data?.error || 'Could not update character.');
      return;
    }
    setUser(res.data.user);
    const skin = SKINS.find((s) => s.id === skinId);
    showToast(skin ? `${skin.n} equipped!` : 'Character updated!');
  };

  if (authLoading) {
    return (
      <AppShell mapId={selectedMap}>
        <div className="min-h-[65vh] flex items-center justify-center">
          <div className="tm-card px-8 py-6 flex items-center gap-3 font-display text-xl">
            <Loader2 className="w-6 h-6 animate-spin" />
            Connecting to Trailmates Online...
          </div>
        </div>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell mapId={selectedMap}>
        <div className="space-y-8 pb-10">
          {/* Hero Section */}
          <section className="tm-card-dark p-6 sm:p-10 text-center space-y-6">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
              {SHOWCASE_SKINS.map((skinId) => (
                <HeroPreview key={skinId} skinId={skinId} size={68} />
              ))}
            </div>

            <div className="space-y-3 max-w-2xl mx-auto">
              <h1 className="font-display text-5xl sm:text-6xl tm-logo tracking-wide leading-tight inline-block">
                Trailmates
              </h1>
              <p className="text-lg sm:text-xl font-extrabold text-[#fff6df]">
                Real-time online coin battles, treasure chests, storm zones, and custom rooms.
              </p>
              <p className="text-sm font-bold text-[#d9defa] max-w-xl mx-auto">
                Play exclusively online against real players across 7 handcrafted worlds, 6 game
                modes, and 19 collectible heroes. Accounts, rankings, friends, and rewards are
                verified by the live multiplayer server.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/register" className="tm-btn tm-btn-mint px-7 py-3.5 text-xl">
                <Play className="w-5 h-5" />
                Create Account
              </Link>
              <Link href="/login" className="tm-btn tm-btn-sun px-7 py-3.5 text-xl">
                Sign In
              </Link>
              <button
                type="button"
                onClick={() => setCoachOpen(true)}
                className="tm-btn tm-btn-sky px-5 py-3.5 text-lg"
              >
                <Brain className="w-5 h-5" />
                Strategy Coach
              </button>
            </div>

            {/* Honest live server check */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-4 text-xs font-extrabold text-[#d9defa]">
              <span className="inline-flex items-center gap-1.5">
                {health.checked ? (
                  health.reachable ? (
                    <>
                      <Wifi className="w-4 h-4 text-[#3ddc97]" />
                      <span>
                        Server reachable
                        {typeof health.onlinePlayers === 'number'
                          ? ` · ${health.onlinePlayers} online`
                          : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-4 h-4 text-[#ff6b57]" />
                      <span>Multiplayer server currently unreachable</span>
                    </>
                  )
                ) : (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Checking server status...</span>
                  </>
                )}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#ffc928]" />
                <span>No bots · No offline matches</span>
              </span>
            </div>
          </section>

          {/* Modes overview */}
          <section className="space-y-3">
            <h2 className="font-display text-2xl sm:text-3xl text-[#fff6df] flex items-center gap-2">
              <Swords className="w-6 h-6 text-[#ffc928]" />
              6 Online Game Modes
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {MODE_DISPLAY_ORDER.map((modeId) => {
                const mode = MODES[modeId];
                return (
                  <div key={mode.id} className="tm-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-xl">{mode.n}</h3>
                      {mode.isRanked && (
                        <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-[#ffc928] text-[#1d2340] border-2 border-[#1d2340]">
                          RP
                        </span>
                      )}
                      {mode.isTeam && (
                        <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-[#4cc9f0] text-[#1d2340] border-2 border-[#1d2340]">
                          Team
                        </span>
                      )}
                      {mode.isStorm && (
                        <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-[#7b5cff] text-[#fff6df] border-2 border-[#1d2340]">
                          Storm
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold opacity-80">{mode.d}</p>
                    <p className="text-xs font-extrabold opacity-65 tabular-nums">
                      {mode.minPlayers}–{mode.maxPlayers} real players
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Maps showcase */}
          <section className="space-y-3">
            <h2 className="font-display text-2xl sm:text-3xl text-[#fff6df] flex items-center gap-2">
              <Globe className="w-6 h-6 text-[#3ddc97]" />
              7 Unlockable Worlds
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {MAPS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMap(m.id)}
                  className={`tm-card p-2.5 text-left transition-transform ${
                    selectedMap === m.id ? 'ring-4 ring-[#ffc928] -translate-y-0.5' : ''
                  }`}
                >
                  <div
                    className="h-14 rounded-xl border-2 border-[#1d2340] mb-2"
                    style={{
                      background: `linear-gradient(135deg, ${m.gr[0]} 0%, ${m.gr[1]} 55%, ${m.w[0]} 100%)`,
                    }}
                  />
                  <div className="font-display text-sm leading-tight truncate">{m.n}</div>
                  <div className="text-[11px] font-extrabold opacity-70 tabular-nums">
                    LV {m.lv}
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        <StrategyAdvisorModal
          open={coachOpen}
          onClose={() => setCoachOpen(false)}
          initialModeId={selectedMode}
          initialMapId={selectedMap}
        />
      </AppShell>
    );
  }

  const activeMode = MODES[selectedMode];

  return (
    <AppShell mapId={selectedMap}>
      <div className="space-y-6 pb-10">
        {/* Top Player Strip */}
        <section className="tm-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl border-[3px] border-[#1d2340] bg-[#1d2340]/10 flex items-center justify-center shrink-0">
              <HeroPreview skinId={user.equippedSkin} size={58} />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl sm:text-3xl leading-none truncate">
                  {user.username}
                </h1>
                <span
                  className="text-xs font-extrabold px-2 py-0.5 rounded-lg border-2 border-[#1d2340] text-[#1d2340]"
                  style={{ backgroundColor: tierInfo.c }}
                >
                  {tierInfo.n} · {user.rp} RP
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-extrabold opacity-80">
                <span className="tabular-nums">LV {levelInfo.level}</span>
                <div className="w-28 sm:w-36 h-2.5 rounded-full border-2 border-[#1d2340] bg-black/15 overflow-hidden">
                  <div
                    className="h-full bg-[#3ddc97]"
                    style={{ width: `${levelInfo.progressPct}%` }}
                  />
                </div>
                <span className="tabular-nums">
                  {levelInfo.currentXp}/{levelInfo.neededXp} XP
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-4 px-4 py-2 rounded-2xl border-[3px] border-[#1d2340] bg-[#181c42] text-[#fff6df] font-extrabold text-sm tabular-nums">
              <span className="inline-flex items-center gap-1.5" title="Bank coins">
                <span className="tm-coin-dot" />
                {user.bankCoins}
              </span>
              <span className="inline-flex items-center gap-1.5" title="Gems">
                <span className="tm-gem" />
                {user.gems}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#3ddc97]" title="Live players">
                <Users className="w-4 h-4" />
                {connectionState === 'connected' ? onlineCount : '—'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setCoachOpen(true)}
              className="tm-btn tm-btn-sky px-4 py-2.5 text-sm"
            >
              <Brain className="w-4 h-4" />
              Coach
            </button>
          </div>
        </section>

        {/* Primary Play Actions + Mode Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl text-[#fff6df] flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#ffc928]" />
                Select Mode
              </h2>
              <span className="text-xs font-extrabold text-[#d9defa] tabular-nums">
                {activeMode.minPlayers}–{activeMode.maxPlayers} players
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MODE_DISPLAY_ORDER.map((modeId) => {
                const mode = MODES[modeId];
                const active = selectedMode === modeId;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setSelectedMode(modeId)}
                    className={`tm-card p-4 text-left transition-all ${
                      active
                        ? 'ring-4 ring-[#ffc928] bg-[#fff0be] text-[#1d2340] -translate-y-0.5'
                        : 'hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-display text-xl">{mode.n}</span>
                      {active && (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#3ddc97] border-2 border-[#1d2340] text-[#1d2340]">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold opacity-80">{mode.d}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="tm-card-dark p-5 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#ffc928]">
                Ready to play
              </div>
              <h2 className="font-display text-3xl leading-tight">{activeMode.n}</h2>
              <p className="text-sm font-bold text-[#d9defa]">{activeMode.d}</p>
              <div className="pt-2 border-t border-white/15 space-y-1.5 text-xs font-extrabold text-[#d9defa]">
                <div>Map: {MAPS[selectedMap]?.n}</div>
                <div>
                  Wins: <span className="tabular-nums text-[#fff6df]">{user.wins}</span> · Matches:{' '}
                  <span className="tabular-nums text-[#fff6df]">{user.matchesPlayed}</span>
                </div>
                <div>
                  Best round:{' '}
                  <span className="tabular-nums text-[#ffc928]">{user.bestRoundCoins} coins</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => router.push(`/lobby?mode=${selectedMode}&map=${selectedMap}`)}
                className="tm-btn tm-btn-mint w-full py-3.5 text-xl"
              >
                <Play className="w-5 h-5" />
                Find Online Match
              </button>
              <button
                type="button"
                onClick={() =>
                  router.push(`/lobby?mode=${selectedMode}&map=${selectedMap}&tab=rooms`)
                }
                className="tm-btn tm-btn-sun w-full py-3 text-base"
              >
                <Users className="w-4 h-4" />
                Create / Join Room
              </button>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link href="/friends" className="tm-btn tm-btn-cream py-2 text-sm">
                  Friends
                </Link>
                <Link href="/leaderboard" className="tm-btn tm-btn-cream py-2 text-sm">
                  <Trophy className="w-4 h-4" />
                  Ranks
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* Map Selector */}
        <section className="space-y-3">
          <h2 className="font-display text-2xl text-[#fff6df] flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#3ddc97]" />
            Choose Map
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {MAPS.map((m) => {
              const unlocked = user.level >= m.lv;
              const active = selectedMap === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => setSelectedMap(m.id)}
                  className={`tm-card p-2.5 text-left transition-transform ${
                    active ? 'ring-4 ring-[#ffc928] -translate-y-0.5' : ''
                  } ${!unlocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <div
                    className="h-14 rounded-xl border-2 border-[#1d2340] mb-2 relative flex items-center justify-center"
                    style={{
                      background: `linear-gradient(135deg, ${m.gr[0]} 0%, ${m.gr[1]} 55%, ${m.w[0]} 100%)`,
                    }}
                  >
                    {!unlocked && <Lock className="w-5 h-5 text-[#1d2340] bg-white/80 rounded-full p-0.5" />}
                  </div>
                  <div className="font-display text-sm leading-tight truncate">{m.n}</div>
                  <div className="text-[11px] font-extrabold opacity-75 tabular-nums">
                    {unlocked ? 'Unlocked' : `Unlocks LV ${m.lv}`}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Character Carousel (All 19 Skins, Server-Validated) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl text-[#fff6df] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#ffc928]" />
              Heroes ({user.ownedSkins.length}/{SKINS.length})
            </h2>
            <Link href="/profile" className="text-sm font-extrabold text-[#ffc928] hover:underline">
              Customize ID, Pets &amp; Rewards →
            </Link>
          </div>
          {shopError && (
            <p className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-2 border-[#b42318] rounded-xl px-3 py-2">
              {shopError}
            </p>
          )}
          <div className="flex gap-3 overflow-x-auto pb-2 tm-scroll-row">
            {SKINS.map((skin) => {
              const owned = user.ownedSkins.includes(skin.id);
              const equipped = user.equippedSkin === skin.id;
              const busy = shopBusyId === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSkinAction(skin.id)}
                  className={`tm-card w-28 shrink-0 p-2.5 flex flex-col items-center gap-1.5 transition-transform ${
                    equipped ? 'ring-4 ring-[#3ddc97] -translate-y-0.5' : 'hover:-translate-y-0.5'
                  }`}
                >
                  <HeroPreview skinId={skin.id} size={56} />
                  <span className="font-display text-sm leading-tight truncate w-full text-center">
                    {skin.n}
                  </span>
                  <span className="text-[11px] font-extrabold inline-flex items-center gap-1 tabular-nums">
                    {busy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : equipped ? (
                      <>
                        <Check className="w-3 h-3 text-[#2fae7c]" />
                        Equipped
                      </>
                    ) : owned ? (
                      'Equip'
                    ) : skin.g ? (
                      <>
                        <span className="tm-gem w-2.5 h-2.5" />
                        {skin.cost}
                      </>
                    ) : (
                      <>
                        <Coins className="w-3 h-3 text-[#c78a0b]" />
                        {skin.cost}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <StrategyAdvisorModal
        open={coachOpen}
        onClose={() => setCoachOpen(false)}
        initialModeId={selectedMode}
        initialMapId={selectedMap}
      />
    </AppShell>
  );
}
