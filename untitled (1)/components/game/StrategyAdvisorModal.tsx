'use client';

import React, { useState } from 'react';
import { Brain, X, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { MAPS, MODES } from '@/game/shared/constants';
import { clientApiFetch } from '@/lib/api/client';
import { useApp } from '@/components/providers/AppProviders';

export function StrategyAdvisorModal({
  open,
  onClose,
  initialModeId = 3,
  initialMapId = 0,
}: {
  open: boolean;
  onClose: () => void;
  initialModeId?: number;
  initialMapId?: number;
}) {
  const { user } = useApp();
  const [modeId, setModeId] = useState(initialModeId);
  const [mapId, setMapId] = useState(initialMapId);
  const [question, setQuestion] = useState(
    'How should I rotate early to control the treasure chest and steal coins safely?',
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [advice, setAdvice] = useState<string | null>(null);
  const [thoughtSummary, setThoughtSummary] = useState<string | null>(null);
  const [showThoughts, setShowThoughts] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (question.trim().length < 4) {
      setError('Enter a question of at least 4 characters.');
      return;
    }
    setLoading(true);
    const res = await clientApiFetch<{
      advice?: string;
      thoughtSummary?: string | null;
      error?: string;
    }>('/api/strategy/analyze', {
      method: 'POST',
      body: JSON.stringify({
        modeId,
        mapId,
        question: question.trim(),
        playerStats: user
          ? {
              level: user.level,
              rp: user.rp,
              tier: user.tier,
              wins: user.wins,
              bestRoundCoins: user.bestRoundCoins,
            }
          : undefined,
      }),
    });
    setLoading(false);
    if (!res.ok) {
      setError(res.data?.error || 'Could not generate strategy analysis.');
      return;
    }
    setAdvice(res.data.advice || 'No strategy returned.');
    setThoughtSummary(res.data.thoughtSummary || null);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0e1230]/80"
      role="dialog"
      aria-modal="true"
      aria-label="Strategy Coach"
    >
      <div className="tm-card w-full max-w-xl p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#7b5cff] text-[#fff6df] border-2 border-[#1d2340]">
              <Brain className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-xl leading-tight">Deep Strategy Coach</h2>
              <p className="text-xs font-bold opacity-75">High-thinking tactical analysis</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close strategy coach"
            className="tm-btn tm-btn-cream w-9 h-9 p-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-extrabold">
              <span className="block mb-1">Mode</span>
              <select
                value={modeId}
                onChange={(e) => setModeId(Number(e.target.value))}
                className="tm-input py-2 text-sm"
              >
                {MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.n}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-extrabold">
              <span className="block mb-1">Map</span>
              <select
                value={mapId}
                onChange={(e) => setMapId(Number(e.target.value))}
                className="tm-input py-2 text-sm"
              >
                {MAPS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.n}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-extrabold">
            <span className="block mb-1">Tactical question</span>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={3}
              maxLength={600}
              className="tm-input text-sm resize-none"
              placeholder="Ask about opening routes, storm survival, boost timing, or team coordination..."
            />
          </label>

          {error && (
            <p className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-2 border-[#b42318] rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="tm-btn tm-btn-mint w-full py-2.5 text-lg"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Analyzing match tactics...
              </>
            ) : (
              'Analyze Strategy'
            )}
          </button>
        </form>

        {advice && (
          <div className="mt-4 pt-4 border-t-2 border-dashed border-[#5d6385]/40 space-y-3">
            <div className="text-sm font-bold leading-relaxed whitespace-pre-wrap">{advice}</div>
            {thoughtSummary && (
              <div className="border-2 border-[#1d2340]/20 rounded-xl p-3 bg-black/5">
                <button
                  type="button"
                  onClick={() => setShowThoughts((v) => !v)}
                  className="flex items-center justify-between w-full text-xs font-extrabold"
                >
                  <span>Reasoning Summary</span>
                  {showThoughts ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {showThoughts && (
                  <p className="mt-2 text-xs leading-relaxed opacity-80 whitespace-pre-wrap">
                    {thoughtSummary}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
