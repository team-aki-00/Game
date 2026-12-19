'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { buildMapObstacles } from '@/game/shared/rules';
import { renderBackdropWorld } from '@/game/rendering/worldRenderer';

export function WorldBackdrop({ mapId = 0 }: { mapId?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const obstacles = useMemo(() => buildMapObstacles(mapId), [mapId]);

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

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startTime = performance.now();
    const frame = (now: number) => {
      const elapsed = prefersReduced ? 0 : (now - startTime) / 1000;
      renderBackdropWorld(ctx, width, height, dpr, elapsed, mapId, obstacles);
      if (!prefersReduced) {
        rafId = requestAnimationFrame(frame);
      }
    };
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [mapId, obstacles]);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="absolute inset-0 bg-[#181c42]/52" />
    </div>
  );
}
