'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  LogOut,
  MessageCircle,
  Pause,
  Play,
  RefreshCw,
  Smile,
  Swords,
  Trophy,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useApp } from '@/components/providers/AppProviders';
import { HeroPreview } from '@/components/game/HeroPreview';
import {
  BOOST_COST,
  EMOTE_KEYS,
  MODES,
  POWER_UPS,
  QUICK_CHAT_MESSAGES,
  type EmoteKey,
  type PowerUpKey,
} from '@/game/shared/constants';
import { buildMapObstacles, formatTimer } from '@/game/shared/rules';
import {
  renderGameWorld,
  renderMinimap,
  type RenderPlayerEntry,
} from '@/game/rendering/worldRenderer';
import { playBeep } from '@/game/rendering/audio';
import type { GameSnapshot } from '@/game/shared/types';

interface LerpPos {
  x: number;
  y: number;
  petX: number;
  petY: number;
}

export function MultiplayerCanvas() {
  const router = useRouter();
  const {
    user,
    socket,
    connectionState,
    reconnectSocket,
    room,
    setRoom,
    snapshot,
    lastMatchResult,
    clearMatchResult,
    showToast,
  } = useApp();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef<GameSnapshot | null>(snapshot);
  const userIdRef = useRef<string>(user?.id ?? '');
  const lerpRef = useRef<Map<string, LerpPos>>(new Map());
  const keysRef = useRef<Set<string>>(new Set());
  const stickRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const seqRef = useRef(1);
  const lastCoinsRef = useRef<number | null>(null);
  const shakeRef = useRef(0);

  const [paused, setPaused] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);

  const mapId = snapshot?.mapId ?? room?.mapId ?? 0;
  const modeId = snapshot?.modeId ?? room?.modeId ?? 0;
  const obstacles = useMemo(() => buildMapObstacles(mapId), [mapId]);
  const soundEnabled = user?.soundEnabled ?? true;

  useEffect(() => {
    snapshotRef.current = snapshot;
    if (snapshot && user) {
      const me = snapshot.players.find((p) => p.id === user.id);
      if (me) {
        if (lastCoinsRef.current !== null && me.coins > lastCoinsRef.current) {
          playBeep(soundEnabled, me.coins - lastCoinsRef.current >= 5 ? 780 : 620, 0.08, 'sine', 0.05);
        } else if (lastCoinsRef.current !== null && me.coins < lastCoinsRef.current) {
          shakeRef.current = 0.7;
          playBeep(soundEnabled, 180, 0.14, 'sawtooth', 0.05);
        }
        lastCoinsRef.current = me.coins;
      }
    }
  }, [snapshot, user, soundEnabled]);

  useEffect(() => {
    userIdRef.current = user?.id ?? '';
  }, [user?.id]);

  const sendAction = useCallback(
    (action: 'hit' | 'boost') => {
      if (!socket || connectionState !== 'connected' || paused) return;
      socket.emit('player:action', { action }, (ack?: { ok?: boolean; error?: string }) => {
        if (ack?.ok) {
          playBeep(
            soundEnabled,
            action === 'hit' ? 280 : 520,
            action === 'hit' ? 0.09 : 0.12,
            action === 'hit' ? 'square' : 'triangle',
            0.05,
          );
        } else if (ack?.error) {
          showToast(ack.error);
        }
      });
    },
    [socket, connectionState, paused, soundEnabled, showToast],
  );

  const sendQuickChat = (message: string) => {
    if (!socket) return;
    socket.emit('chat:quick', { message });
    setChatOpen(false);
  };

  const sendEmote = (emote: EmoteKey) => {
    if (!socket) return;
    socket.emit('emote:play', { emote });
    setEmoteOpen(false);
  };

  const handleLeaveMatch = () => {
    if (socket) {
      socket.emit('room:leave', {}, () => {
        setRoom(null);
        clearMatchResult();
        router.push('/lobby');
      });
    } else {
      router.push('/lobby');
    }
  };

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (k === 'escape' || k === 'p') {
        setPaused((prev) => !prev);
        return;
      }
      if (k === ' ' || k === 'j') {
        if (!e.repeat) sendAction('hit');
        return;
      }
      if (k === 'b') {
        if (!e.repeat) sendAction('boost');
        return;
      }
      keysRef.current.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [sendAction]);

  // Send player movement inputs at 25Hz (only normalized direction + sequence number)
  useEffect(() => {
    if (!socket || connectionState !== 'connected') return;
    const timer = setInterval(() => {
      if (paused || !snapshotRef.current) return;
      let ix = 0;
      let iy = 0;
      if (stickRef.current.active) {
        ix = stickRef.current.x;
        iy = stickRef.current.y;
      } else {
        const keys = keysRef.current;
        if (keys.has('w') || keys.has('arrowup')) iy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) iy += 1;
        if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
        if (keys.has('d') || keys.has('arrowright')) ix += 1;
      }
      const mag = Math.hypot(ix, iy);
      if (mag > 1) {
        ix /= mag;
        iy /= mag;
      }
      socket.emit('player:input', {
        seq: seqRef.current++,
        ix: Number(ix.toFixed(3)),
        iy: Number(iy.toFixed(3)),
      });
    }, 40);
    return () => clearInterval(timer);
  }, [socket, connectionState, paused]);

  // 60fps Canvas2D render loop decoupled from React state
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    const startTime = performance.now();
    let prevNow = startTime;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const elapsed = (now - startTime) / 1000;
      const snap = snapshotRef.current;
      const zoom = width < 640 ? 0.9 : 1.05;

      if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt * 3);

      if (snap) {
        const lerpMap = lerpRef.current;
        const alpha = 1 - Math.exp(-16 * dt);
        const entries: RenderPlayerEntry[] = snap.players.map((p) => {
          let st = lerpMap.get(p.id);
          if (!st) {
            st = { x: p.x, y: p.y, petX: p.x - p.f * 28, petY: p.y + 6 };
            lerpMap.set(p.id, st);
          } else {
            st.x += (p.x - st.x) * alpha;
            st.y += (p.y - st.y) * alpha;
            const targetPetX = st.x - p.f * 28;
            const targetPetY = st.y + 6;
            st.petX += (targetPetX - st.petX) * (1 - Math.exp(-7 * dt));
            st.petY += (targetPetY - st.petY) * (1 - Math.exp(-7 * dt));
          }
          return { player: p, drawX: st.x, drawY: st.y, petX: st.petX, petY: st.petY };
        });

        renderGameWorld({
          ctx,
          width,
          height,
          dpr,
          zoom,
          time: elapsed,
          mapId: snap.mapId,
          obstacles,
          snapshot: snap,
          myUserId: userIdRef.current,
          interpolatedPlayers: entries,
          shake: shakeRef.current,
        });

        if (minimapRef.current) {
          renderMinimap({
            canvas: minimapRef.current,
            mapId: snap.mapId,
            obstacles,
            snapshot: snap,
            myUserId: userIdRef.current,
            viewW: width,
            viewH: height,
            zoom,
            time: elapsed,
          });
        }
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [obstacles]);

  // Virtual joystick touch handlers
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const handleStickPointer = (e: React.PointerEvent<HTMLDivElement>, active: boolean) => {
    if (!active) {
      stickRef.current = { x: 0, y: 0, active: false };
      setKnobOffset({ x: 0, y: 0 });
      return;
    }
    const rect = stickBaseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const maxR = 34;
    const dist = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(maxR, dist);
    const nx = (dx / dist) * clamped;
    const ny = (dy / dist) * clamped;
    setKnobOffset({ x: nx, y: ny });
    stickRef.current = { x: nx / maxR, y: ny / maxR, active: true };
  };

  const me = snapshot?.players.find((p) => p.id === user?.id);
  const sortedPlayers = [...(snapshot?.players ?? [])].sort((a, b) => b.coins - a.coins);
  const modeDef = MODES[modeId];

  // If no snapshot and no finished match result, tell user honestly and let them return to Lobby
  if (!snapshot && !lastMatchResult) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 tm-backdrop">
        <div className="tm-card max-w-md w-full p-7 text-center space-y-4">
          <h1 className="font-display text-3xl">No active match</h1>
          <p className="text-sm font-bold opacity-80">
            Trailmates Online only runs live server-hosted matches. Join a queue or room from the
            lobby to play against real players.
          </p>
          <button
            type="button"
            onClick={() => router.push('/lobby')}
            className="tm-btn tm-btn-mint px-7 py-3 text-lg"
          >
            Go to Online Lobby
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-[#181c42]">
      <canvas ref={canvasRef} className="block w-full h-full touch-none" />

      {/* HUD Top Row (NO backdrop-filter over Canvas2D) */}
      {snapshot && (
        <div className="fixed top-3 left-3 right-3 z-20 flex items-start justify-between gap-3 pointer-events-none">
          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
            <div className="px-3.5 py-1.5 rounded-2xl border-[3px] border-[#1d2340] bg-[#fff6df] text-[#1d2340] font-display text-xl flex items-center gap-2 shadow-[0_3px_0_#1d2340] tabular-nums">
              <span className="tm-coin-dot" />
              {me?.coins ?? 0}
            </div>
            {modeDef?.durationSec !== null && (
              <div className="px-3.5 py-1.5 rounded-2xl border-[3px] border-[#1d2340] bg-[#181c42]/92 text-[#fff6df] font-display text-xl shadow-[0_3px_0_#1d2340] tabular-nums">
                {formatTimer(snapshot.timeRemaining)}
              </div>
            )}
            {snapshot.teamScores && (
              <div className="px-3.5 py-1.5 rounded-2xl border-[3px] border-[#1d2340] bg-[#181c42]/92 text-[#fff6df] font-display text-base flex items-center gap-3 shadow-[0_3px_0_#1d2340] tabular-nums">
                <span className="text-[#ff8a78]">Red {snapshot.teamScores[0]}</span>
                <span className="text-[#7fd8ff]">Blue {snapshot.teamScores[1]}</span>
              </div>
            )}
            {me &&
              (Object.keys(me.pw) as PowerUpKey[]).map((key) =>
                me.pw[key] ? (
                  <div
                    key={key}
                    className="px-2.5 py-1 rounded-xl border-2 border-[#1d2340] text-[#1d2340] text-xs font-extrabold tabular-nums"
                    style={{ backgroundColor: POWER_UPS[key].color }}
                  >
                    {POWER_UPS[key].name} {Math.ceil(me.pw[key] ?? 0)}s
                  </div>
                ) : null,
              )}
          </div>

          <div className="flex flex-col items-end gap-2 pointer-events-auto">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaused(true)}
                aria-label="Pause menu"
                className="tm-btn tm-btn-cream w-10 h-10 p-0"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
            <div className="hidden sm:block rounded-2xl border-[3px] border-[#1d2340] bg-[#181c42]/88 text-[#fff6df] p-2.5 min-w-[148px] shadow-[0_3px_0_#1d2340]">
              <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-70 mb-1">
                Standings
              </div>
              <div className="space-y-0.5 text-xs font-extrabold">
                {sortedPlayers.slice(0, 5).map((p, idx) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 ${
                      p.id === user?.id ? 'text-[#ffc928]' : ''
                    }`}
                  >
                    <span className="truncate">
                      {idx + 1}. {p.n}
                    </span>
                    <span className="tabular-nums">{p.coins}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Minimap (Bottom-left above joystick on desktop) */}
      {snapshot && (
        <div className="hidden sm:block fixed top-20 left-3 z-20 rounded-2xl border-[3px] border-[#1d2340] overflow-hidden shadow-[0_3px_0_#1d2340]">
          <canvas ref={minimapRef} width={150} height={100} className="block" />
        </div>
      )}

      {/* Bottom Left: Virtual Joystick */}
      {snapshot && (
        <div
          ref={stickBaseRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handleStickPointer(e, true);
          }}
          onPointerMove={(e) => {
            if (stickRef.current.active) handleStickPointer(e, true);
          }}
          onPointerUp={(e) => handleStickPointer(e, false)}
          onPointerCancel={(e) => handleStickPointer(e, false)}
          className="fixed bottom-5 left-5 z-20 w-24 h-24 rounded-full border-[3px] border-[#1d2340] bg-[#181c42]/55 flex items-center justify-center touch-none"
          aria-label="Movement joystick"
        >
          <div
            className="w-11 h-11 rounded-full border-[3px] border-[#1d2340] bg-[#fff6df] shadow-[0_2px_0_#1d2340]"
            style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
          />
        </div>
      )}

      {/* Bottom Right: Action buttons + Quick Chat + Emotes */}
      {snapshot && (
        <div className="fixed bottom-5 right-5 z-20 flex flex-col items-end gap-2.5">
          {chatOpen && (
            <div className="flex flex-wrap justify-end gap-1.5 max-w-[240px]">
              {QUICK_CHAT_MESSAGES.map((msg) => (
                <button
                  key={msg}
                  type="button"
                  onClick={() => sendQuickChat(msg)}
                  className="tm-btn tm-btn-cream px-3 py-1 text-xs"
                >
                  {msg}
                </button>
              ))}
            </div>
          )}
          {emoteOpen && (
            <div className="flex flex-wrap justify-end gap-1.5 max-w-[240px]">
              {EMOTE_KEYS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => sendEmote(em)}
                  className="tm-btn tm-btn-sky px-3 py-1 text-xs capitalize"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setChatOpen((v) => !v);
                setEmoteOpen(false);
              }}
              aria-label="Quick chat"
              className="tm-btn tm-btn-cream w-11 h-11 p-0"
            >
              <MessageCircle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setEmoteOpen((v) => !v);
                setChatOpen(false);
              }}
              aria-label="Emotes"
              className="tm-btn tm-btn-cream w-11 h-11 p-0"
            >
              <Smile className="w-5 h-5" />
            </button>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={(me?.coins ?? 0) < BOOST_COST}
              onClick={() => sendAction('boost')}
              className="tm-btn tm-btn-sun px-4 py-3 text-sm"
            >
              <Zap className="w-4 h-4" />
              Boost ({BOOST_COST})
            </button>
            <button
              type="button"
              onClick={() => sendAction('hit')}
              className="tm-btn tm-btn-coral px-5 py-3 text-base"
            >
              <Swords className="w-5 h-5" />
              Hit
            </button>
          </div>
        </div>
      )}

      {/* Reconnection Overlay (Honest, NEVER falls back to offline/bots) */}
      {(connectionState === 'reconnecting' || connectionState === 'error') && !lastMatchResult && (
        <div
          role="alert"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0e1230]/85"
        >
          <div className="tm-card max-w-md w-full p-6 text-center space-y-4">
            <WifiOff className="w-10 h-10 text-[#b42318] mx-auto" />
            <h2 className="font-display text-3xl">Connection Lost</h2>
            <p className="text-sm font-bold opacity-80">
              {connectionState === 'reconnecting'
                ? 'Attempting to reconnect to the live multiplayer server...'
                : 'Could not reach the multiplayer server. Online play cannot continue offline.'}
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => reconnectSocket()}
                className="tm-btn tm-btn-mint px-5 py-2.5"
              >
                <RefreshCw className="w-4 h-4" />
                Reconnect
              </button>
              <button
                type="button"
                onClick={() => router.push('/lobby')}
                className="tm-btn tm-btn-cream px-5 py-2.5"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && !lastMatchResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match paused"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0e1230]/75"
        >
          <div className="tm-card max-w-sm w-full p-6 text-center space-y-4">
            <h2 className="font-display text-3xl">Match Menu</h2>
            <p className="text-xs font-bold opacity-75">
              Note: the live online match continues for other players while this menu is open.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="tm-btn tm-btn-mint w-full py-3 text-lg"
              >
                <Play className="w-5 h-5" />
                Resume
              </button>
              <button
                type="button"
                onClick={handleLeaveMatch}
                className="tm-btn tm-btn-coral w-full py-3 text-base"
              >
                <LogOut className="w-4 h-4" />
                Leave Match
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match Results Overlay */}
      {lastMatchResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match results"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0e1230]/85"
        >
          <div className="tm-card max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="text-center space-y-1">
              <Trophy className="w-10 h-10 text-[#d99a12] mx-auto" />
              <h2 className="font-display text-3xl">Match Complete</h2>
              <p className="text-xs font-extrabold opacity-75">
                {MODES[lastMatchResult.modeId]?.n}
                {lastMatchResult.teamScores &&
                  ` · Red ${lastMatchResult.teamScores[0]} vs Blue ${lastMatchResult.teamScores[1]}`}
              </p>
            </div>

            <div className="space-y-2">
              {lastMatchResult.rankings.map((r) => (
                <div
                  key={r.userId}
                  className={`flex items-center justify-between gap-3 p-3 rounded-2xl border-2 border-[#1d2340] ${
                    r.userId === user?.id ? 'bg-[#ffc928]/35' : 'bg-black/5'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-display text-xl w-7 tabular-nums">#{r.position}</span>
                    <HeroPreview skinId={r.skin} size={38} />
                    <div className="min-w-0">
                      <div className="font-display text-base truncate">{r.username}</div>
                      <div className="text-[11px] font-extrabold opacity-75 tabular-nums">
                        +{r.xpGained} XP
                        {r.rpDelta !== 0 ? ` · ${r.rpDelta > 0 ? '+' : ''}${r.rpDelta} RP` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-extrabold text-xs tabular-nums shrink-0">
                    <div className="font-display text-lg">{r.coins} coins</div>
                    <div className="opacity-75">
                      +{r.coinsAwarded}c {r.gemsAwarded > 0 ? `· +${r.gemsAwarded}g` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                clearMatchResult();
                router.push('/lobby');
              }}
              className="tm-btn tm-btn-mint w-full py-3.5 text-xl"
            >
              Return to Lobby
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
