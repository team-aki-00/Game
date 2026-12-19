'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Brain, Coins, Loader2, RefreshCw, Shield, Star, Trophy } from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';
import { StrategyAdvisorModal } from '@/components/game/StrategyAdvisorModal';
import { useApp } from '@/components/providers/AppProviders';
import { TIERS } from '@/game/shared/constants';
import { computeTierIndex } from '@/game/shared/rules';
import { clientApiFetch } from '@/lib/api/client';
import type { LeaderboardCategory, LeaderboardEntry } from '@/game/shared/types';

const TABS: Array<{ key: LeaderboardCategory; label: string }> = [
  { key: 'rp', label: 'Ranked RP' },
  { key: 'wins', label: 'Wins' },
  { key: 'level', label: 'Level' },
  { key: 'coins', label: 'Total Coins' },
];

function LeaderboardContent() {
  const { user, presenceUpdates } = useApp();
  const [category, setCategory] = useState<LeaderboardCategory>('rp');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);

  const loadBoard = useCallback(async (cat: LeaderboardCategory) => {
    setLoading(true);
    setError(null);
    const res = await clientApiFetch<{ entries?: LeaderboardEntry[]; error?: string }>(
      `/api/proxy/leaderboard?category=${cat}`,
    );
    setLoading(false);
    if (res.ok) setEntries(res.data.entries ?? []);
    else setError(res.data?.error || 'Could not load leaderboard.');
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const res = await clientApiFetch<{ entries?: LeaderboardEntry[]; error?: string }>(
        `/api/proxy/leaderboard?category=${category}`,
      );
      if (cancelled) return;
      setLoading(false);
      if (res.ok) {
        setEntries(res.data.entries ?? []);
        setError(null);
      } else {
        setError(res.data?.error || 'Could not load leaderboard.');
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [category]);

  return (
    <AppShell>
      <div className="space-y-6 pb-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl tm-logo inline-block leading-none">
              Leaderboard
            </h1>
            <p className="text-sm font-bold text-[#d9defa] mt-1">
              Global rankings calculated directly from verified online matches.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCoachOpen(true)}
              className="tm-btn tm-btn-sky px-4 py-2 text-sm"
            >
              <Brain className="w-4 h-4" />
              Climb Tips
            </button>
            <button
              type="button"
              onClick={() => loadBoard(category)}
              className="tm-btn tm-btn-cream px-4 py-2 text-sm"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setCategory(t.key)}
              className={`tm-btn px-4 py-2 text-sm ${
                category === t.key ? 'tm-btn-sun' : 'tm-btn-cream'
              }`}
            >
              {t.key === 'rp' && <Shield className="w-4 h-4" />}
              {t.key === 'wins' && <Trophy className="w-4 h-4" />}
              {t.key === 'level' && <Star className="w-4 h-4" />}
              {t.key === 'coins' && <Coins className="w-4 h-4" />}
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <p className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-[3px] border-[#b42318] rounded-2xl px-4 py-3">
            {error}
          </p>
        )}

        <section className="tm-card overflow-hidden">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 font-display text-xl">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading rankings...
            </div>
          ) : entries.length === 0 ? (
            <p className="py-12 text-center text-sm font-bold opacity-75">
              No ranked records yet. Finish an online match to claim the top spot!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-[3px] border-[#1d2340] bg-[#181c42] text-[#fff6df] text-xs font-extrabold uppercase tracking-wider">
                    <th className="py-3 px-4 w-16">Rank</th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-4">Tier</th>
                    <th className="py-3 px-4 text-right">
                      {category === 'rp'
                        ? 'RP'
                        : category === 'wins'
                          ? 'Wins'
                          : category === 'level'
                            ? 'Level'
                            : 'Total Coins'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-[#1d2340]/15">
                  {entries.map((entry) => {
                    const tier = TIERS[computeTierIndex(entry.rp)];
                    const isMe = user?.id === entry.userId;
                    const presence = presenceUpdates[entry.userId] ?? entry.presence;
                    const statVal =
                      category === 'rp'
                        ? entry.rp
                        : category === 'wins'
                          ? entry.wins
                          : category === 'level'
                            ? entry.level
                            : entry.totalCoinsCollected;
                    return (
                      <tr
                        key={entry.userId}
                        className={isMe ? 'bg-[#ffc928]/25' : 'hover:bg-black/5'}
                      >
                        <td className="py-3 px-4 font-display text-xl tabular-nums">
                          #{entry.rank}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <HeroPreview skinId={entry.equippedSkin} size={40} />
                            <div>
                              <div className="font-display text-base leading-tight">
                                {entry.username}
                                {isMe && (
                                  <span className="ml-2 text-[11px] font-extrabold opacity-75">
                                    (You)
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] font-extrabold opacity-70 capitalize">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    presence !== 'offline' ? 'bg-[#3ddc97]' : 'bg-[#94a3b8]'
                                  }`}
                                />
                                {presence.replace('_', ' ')}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className="inline-block text-xs font-extrabold px-2.5 py-0.5 rounded-lg border-2 border-[#1d2340] text-[#1d2340]"
                            style={{ backgroundColor: tier.c }}
                          >
                            {tier.n}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-display text-xl tabular-nums">
                          {statVal.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <StrategyAdvisorModal open={coachOpen} onClose={() => setCoachOpen(false)} initialModeId={3} />
    </AppShell>
  );
}

export default function LeaderboardPage() {
  return (
    <AuthGuard title="Sign in to view global rankings">
      <LeaderboardContent />
    </AuthGuard>
  );
}
