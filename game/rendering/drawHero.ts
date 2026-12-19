import { DECO, SKINS, type SkinDef } from '@/game/shared/constants';

/**
 * Preserves the exact original Trailmates hero artwork from ggggggggg.html
 * for all 19 characters, hats, patterns, and accessories.
 */
export function drawHero(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  k: SkinDef,
  f: number,
  t: number,
): void {
  c.save();
  c.lineJoin = 'round';
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(0,0,0,.35)';

  const clip = () => {
    c.save();
    c.beginPath();
    c.arc(x, y, r - 1, 0, Math.PI * 2);
    c.clip();
  };

  if (k.acc === 'cape') {
    c.fillStyle = k.c2 || k.h;
    c.beginPath();
    c.moveTo(x - r * 0.8, y - r * 0.2);
    c.lineTo(x + r * 0.8, y - r * 0.2);
    c.lineTo(x + r * 1.1 + Math.sin(t * 5) * 2, y + r * 1.5);
    c.lineTo(x - r * 1.1 + Math.sin(t * 5) * 2, y + r * 1.5);
    c.closePath();
    c.fill();
    c.stroke();
  }

  if (k.acc === 'wings') {
    c.fillStyle = k.c2 || '#dbe9ff';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + s * r * 1.1, y - r * 0.2, r * 0.55, r * 0.95, s * (0.5 + Math.sin(t * 8) * 0.12), 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  }

  c.fillStyle = k.c;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  if (k.pat) {
    clip();
    c.fillStyle = k.c2 || k.h;
    if (k.pat === 'stripe') {
      for (let i = -2; i < 3; i += 1) {
        c.fillRect(x - r, y + i * r * 0.4, r * 2, r * 0.16);
      }
    } else {
      for (const [a, b] of [
        [-0.5, 0.1],
        [0.4, -0.2],
        [0.1, 0.55],
        [-0.4, 0.6],
        [0.5, 0.4],
        [-0.1, -0.5],
      ]) {
        c.beginPath();
        c.arc(x + a * r, y + b * r, r * 0.12, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  const H = k.hat;
  const h = k.h;
  c.fillStyle = h;

  if (H === 'cap') {
    c.beginPath();
    c.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.9);
    c.closePath();
    c.fill();
  } else if (H === 'beanie') {
    c.beginPath();
    c.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.95);
    c.closePath();
    c.fill();
    c.beginPath();
    c.arc(x, y - r * 1.08, r * 0.22, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  } else if (H === 'crown') {
    c.beginPath();
    c.moveTo(x - r * 0.7, y - r * 0.7);
    c.lineTo(x - r * 0.7, y - r * 1.4);
    c.lineTo(x - r * 0.35, y - r * 1.05);
    c.lineTo(x, y - r * 1.5);
    c.lineTo(x + r * 0.35, y - r * 1.05);
    c.lineTo(x + r * 0.7, y - r * 1.4);
    c.lineTo(x + r * 0.7, y - r * 0.7);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (H === 'wiz') {
    c.beginPath();
    c.ellipse(x, y - r * 0.7, r * 1.05, r * 0.22, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(x - r * 0.6, y - r * 0.75);
    c.lineTo(x + r * 0.15, y - r * 1.95);
    c.lineTo(x + r * 0.6, y - r * 0.75);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (H === 'horn') {
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + s * r * 0.35, y - r * 0.85);
      c.lineTo(x + s * r * 0.8, y - r * 1.55);
      c.lineTo(x + s * r * 0.85, y - r * 0.55);
      c.closePath();
      c.fill();
      c.stroke();
    }
  } else if (H === 'ears') {
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + s * r * 0.45, y - r * 1.35, r * 0.2, r * 0.6, s * 0.15, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  } else if (H === 'cat') {
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + s * r * 0.2, y - r * 0.95);
      c.lineTo(x + s * r * 0.7, y - r * 1.5);
      c.lineTo(x + s * r * 0.95, y - r * 0.55);
      c.closePath();
      c.fill();
      c.stroke();
    }
  } else if (H === 'halo') {
    c.strokeStyle = h;
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(x, y - r * 1.25, r * 0.55, r * 0.2, 0, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 2;
  } else if (H === 'ant') {
    c.strokeStyle = 'rgba(0,0,0,.45)';
    c.beginPath();
    c.moveTo(x, y - r);
    c.lineTo(x + r * 0.2, y - r * 1.55);
    c.stroke();
    c.beginPath();
    c.arc(x + r * 0.2, y - r * 1.6, r * 0.2, 0, Math.PI * 2);
    c.fill();
  } else if (H === 'band') {
    clip();
    c.fillRect(x - r, y - r * 0.62, r * 2, r * 0.28);
    c.restore();
    c.beginPath();
    c.moveTo(x - r, y - r * 0.5);
    c.lineTo(x - r * 1.5, y - r * 0.2 + Math.sin(t * 9) * 3);
    c.lineTo(x - r * 1.4, y - r * 0.7);
    c.closePath();
    c.fill();
  } else if (H === 'pirate') {
    c.beginPath();
    c.moveTo(x - r * 1.1, y - r * 0.55);
    c.lineTo(x, y - r * 1.5);
    c.lineTo(x + r * 1.1, y - r * 0.55);
    c.quadraticCurveTo(x, y - r * 0.35, x - r * 1.1, y - r * 0.55);
    c.fill();
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(x, y - r * 0.95, r * 0.13, 0, Math.PI * 2);
    c.fill();
  } else if (H === 'stem') {
    c.fillRect(x - r * 0.1, y - r * 1.3, r * 0.2, r * 0.35);
    c.beginPath();
    c.ellipse(x + r * 0.3, y - r * 1.15, r * 0.28, r * 0.14, -0.5, 0, Math.PI * 2);
    c.fill();
  } else if (H === 'eyes') {
    for (const s of [-1, 1]) {
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(x + s * r * 0.45, y - r * 0.95, r * 0.3, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#1c2a2e';
      c.beginPath();
      c.arc(x + s * r * 0.45, y - r * 0.95, r * 0.13, 0, Math.PI * 2);
      c.fill();
    }
  } else if (H === 'pharaoh') {
    c.beginPath();
    c.moveTo(x - r * 1.05, y - r * 0.1);
    c.lineTo(x - r * 0.8, y - r * 1.25);
    c.lineTo(x + r * 0.8, y - r * 1.25);
    c.lineTo(x + r * 1.05, y - r * 0.1);
    c.lineTo(x + r * 0.7, y - r * 0.1);
    c.lineTo(x + r * 0.6, y - r * 0.75);
    c.lineTo(x - r * 0.6, y - r * 0.75);
    c.lineTo(x - r * 0.7, y - r * 0.1);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#2b6cb0';
    for (let i = 0; i < 3; i += 1) {
      c.fillRect(x - r * 0.75, y - r * 1.15 + i * r * 0.17, r * 1.5, r * 0.07);
    }
  } else if (H === 'uni') {
    c.beginPath();
    c.moveTo(x - r * 0.18, y - r * 0.9);
    c.lineTo(x, y - r * 1.9);
    c.lineTo(x + r * 0.18, y - r * 0.9);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (H === 'spike') {
    for (let i = -2; i <= 2; i += 1) {
      const a = Math.abs(i);
      c.beginPath();
      c.moveTo(x + i * r * 0.36 - r * 0.16, y - r * 0.9 + a * r * 0.1);
      c.lineTo(x + i * r * 0.36, y - r * 1.45 + a * r * 0.18);
      c.lineTo(x + i * r * 0.36 + r * 0.16, y - r * 0.9 + a * r * 0.1);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }

  if (k.acc === 'scarf') {
    clip();
    c.fillStyle = h;
    c.fillRect(x - r, y + r * 0.45, r * 2, r * 0.3);
    c.restore();
  }

  if (k.acc === 'shades' || k.acc === 'visor') {
    c.fillStyle = k.acc === 'visor' ? '#4cc9f0' : '#14182e';
    c.beginPath();
    c.roundRect(x + f * 2 - r * 0.6, y - r * 0.12, r * 1.2, r * 0.36, 3);
    c.fill();
  } else {
    if (k.acc === 'mask') {
      clip();
      c.fillStyle = h;
      c.fillRect(x - r, y - r * 0.14, r * 2, r * 0.42);
      c.restore();
    }
    c.fillStyle = k.acc === 'mask' ? '#fff' : '#1c2a2e';
    c.beginPath();
    c.arc(x + f * 2 - r * 0.28, y + r * 0.14, r * 0.15, 0, Math.PI * 2);
    c.arc(x + f * 2 + r * 0.28, y + r * 0.14, r * 0.15, 0, Math.PI * 2);
    c.fill();
    if (k.acc === 'patch') {
      c.fillStyle = '#1c2a2e';
      c.beginPath();
      c.arc(x + f * 2 + r * 0.28, y + r * 0.14, r * 0.22, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#1c2a2e';
      c.beginPath();
      c.moveTo(x - r, y - r * 0.35);
      c.lineTo(x + f * 2 + r * 0.28, y + r * 0.14);
      c.stroke();
    }
  }

  c.restore();
}

export function drawPet(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  petId: number,
  t: number,
): void {
  const p = DECO.p[petId];
  if (!p || !p.c) return;
  const b = Math.sin(t * 8) * 2;
  c.save();
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(0,0,0,.35)';
  c.fillStyle = 'rgba(0,0,0,.18)';
  c.beginPath();
  c.ellipse(x, y + 9, 8, 3, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = p.c;

  if (petId === 5) {
    c.beginPath();
    c.ellipse(x - 9, y - 2 + b, 5, 3, -0.6, 0, Math.PI * 2);
    c.ellipse(x + 9, y - 2 + b, 5, 3, 0.6, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  if (petId === 6) {
    c.fillStyle = 'rgba(255,255,255,.85)';
    c.beginPath();
    c.ellipse(x - 6, y - 9 + b, 5, 3, -0.5, 0, Math.PI * 2);
    c.ellipse(x + 6, y - 9 + b, 5, 3, 0.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = p.c;
  }
  if (petId === 7) {
    c.fillStyle = '#2a2a38';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(x + s * 6, y - 6 + b, 3.2, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = p.c;
  }

  c.beginPath();
  if (petId === 1) c.ellipse(x, y + b, 9, 7 + Math.sin(t * 6), 0, 0, Math.PI * 2);
  else c.arc(x, y + b, 8, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  if (petId === 3 || petId === 5) {
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + s * 3, y - 6 + b);
      c.lineTo(x + s * 7, y - 13 + b);
      c.lineTo(x + s * 8, y - 4 + b);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }
  if (petId === 2) {
    c.fillStyle = '#ff9a4a';
    c.beginPath();
    c.moveTo(x + 7, y - 1 + b);
    c.lineTo(x + 13, y + 1 + b);
    c.lineTo(x + 7, y + 3 + b);
    c.fill();
  }
  if (petId === 4) {
    c.fillStyle = p.c;
    c.beginPath();
    c.moveTo(x - 8, y + b);
    c.lineTo(x - 8, y + 9 + b);
    c.lineTo(x - 4, y + 6 + b);
    c.lineTo(x, y + 9 + b);
    c.lineTo(x + 4, y + 6 + b);
    c.lineTo(x + 8, y + 9 + b);
    c.lineTo(x + 8, y + b);
    c.fill();
  }
  if (petId === 6) {
    c.fillStyle = '#2a2a38';
    c.fillRect(x - 6, y - 3 + b, 12, 2.5);
  }
  if (petId === 7) {
    c.fillStyle = '#2a2a38';
    c.beginPath();
    c.arc(x - 3, y - 1 + b, 2.6, 0, Math.PI * 2);
    c.arc(x + 3, y - 1 + b, 2.6, 0, Math.PI * 2);
    c.fill();
  }

  c.fillStyle = petId === 7 ? '#fff' : '#1c2a2e';
  c.beginPath();
  c.arc(x - 3, y - 1 + b, 1.6, 0, Math.PI * 2);
  c.arc(x + 3, y - 1 + b, 1.6, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export function getSkinById(skinId: number): SkinDef {
  return SKINS[skinId] ?? SKINS[0];
}
