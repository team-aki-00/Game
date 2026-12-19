import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { MAPS, MODES } from '@/game/shared/constants';
import { rejectCrossOrigin } from '@/lib/api/backend';

const schema = z.object({
  modeId: z.number().int().min(0).max(5),
  mapId: z.number().int().min(0).max(6),
  question: z.string().trim().min(4).max(600),
  playerStats: z
    .object({
      level: z.number().int().min(1).max(999).optional(),
      rp: z.number().int().min(0).max(99999).optional(),
      tier: z.string().max(32).optional(),
      wins: z.number().int().min(0).optional(),
      bestRoundCoins: z.number().int().min(0).optional(),
    })
    .optional(),
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' },
      { status: 503 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter a strategy question (at least 4 characters).' },
      { status: 400 },
    );
  }

  const mode = MODES[parsed.data.modeId] ?? MODES[0];
  const map = MAPS[parsed.data.mapId] ?? MAPS[0];
  const statsSummary = parsed.data.playerStats
    ? `Player Level: ${parsed.data.playerStats.level ?? 1}, Tier: ${parsed.data.playerStats.tier ?? 'Bronze'} (${parsed.data.playerStats.rp ?? 0} RP), Wins: ${parsed.data.playerStats.wins ?? 0}, Best Round: ${parsed.data.playerStats.bestRoundCoins ?? 0} coins.`
    : 'Player stats unavailable.';

  try {
    // High-thinking strategy analysis using gemini-4-carbon with ThinkingLevel.HIGH and NO max_output_tokens.
    const interaction = await ai.interactions.create({
      model: 'gemini-4-carbon',
      system_instruction:
        'You are a concise, sharp competitive coach for Trailmates Online (a 2D 4800x3200 top-down coin-collection & steal game with Speed, Shield, Magnet, Double orbs, a hidden +15 coin treasure chest, 3-coin speed boost, 58px HIT range stealing half a victim\'s coins with 0.8s cooldown and 1.5s invulnerability, Team Battle red/blue scoring, and Storm shrinking safe zone with lightning). Give actionable, structured tactical advice in plain markdown under 220 words.',
      input: `Mode: ${mode.n} (${mode.d})\nMap: ${map.n} (obstacle density: ${map.k}, unlock LV ${map.lv})\n${statsSummary}\n\nQuestion: ${parsed.data.question}`,
      generation_config: {
        thinking_level: 'high',
      },
      store: false,
    });

    const thoughtSummary = (interaction.steps ?? [])
      .filter((s) => s.type === 'thought')
      .map((s) =>
        (s.summary ?? [])
          .filter((c) => c.type === 'text')
          .map((c) => c.text)
          .join(''),
      )
      .filter(Boolean)
      .join('\n\n');

    return NextResponse.json({
      advice: interaction.output_text || 'No strategy guidance returned.',
      thoughtSummary: thoughtSummary || null,
      model: 'gemini-4-carbon',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Strategy analysis failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
