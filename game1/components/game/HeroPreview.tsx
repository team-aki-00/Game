'use client';

import React, { useEffect, useRef } from 'react';
import { drawHero, getSkinById } from '@/game/rendering/drawHero';

export function HeroPreview({
  skinId,
  size = 64,
  className = '',
}: {
  skinId: number;
  size?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = canvas.width / 64;
    ctx.save();
    ctx.scale(scale, scale);
    drawHero(ctx, 32, 40, 18, getSkinById(skinId), 1, 0);
    ctx.restore();
  }, [skinId]);

  return (
    <canvas
      ref={canvasRef}
      width={Math.round(size * 1.5)}
      height={Math.round(size * 1.5)}
      style={{ width: size, height: size }}
      className={className}
      aria-hidden="true"
    />
  );
}
