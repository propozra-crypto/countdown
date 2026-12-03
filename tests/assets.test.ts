import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ASSETS = join(process.cwd(), 'public', 'assets');

function pngSize(path: string): { w: number; h: number } {
  const d = readFileSync(path);
  expect(d.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { w: d.readUInt32BE(16), h: d.readUInt32BE(20) };
}

describe('PNG-текстуры', () => {
  it('все обязательные текстуры существуют и валидны', () => {
    const required = [
      'tile-grass', 'tile-wall', 'tile-water-0', 'tile-water-1', 'tile-darkgrass',
      'hero-down-0', 'hero-up-0', 'hero-left-0', 'hero-right-0',
      'npc-elder-0', 'npc-merchant-0',
      'monster-slime-0', 'monster-goblin-0', 'monster-skeleton-0',
      'monster-bat-0', 'monster-spider-0', 'boss-0',
      'chest-closed', 'item-potion', 'item-crystal',
    ];
    for (const name of required) {
      const p = join(ASSETS, `${name}.png`);
      expect(existsSync(p), name).toBe(true);
      const { w, h } = pngSize(p);
      expect(w).toBeGreaterThan(0);
      expect(h).toBeGreaterThan(0);
    }
  });

  it('босс 32x32, герой 16x16', () => {
    expect(pngSize(join(ASSETS, 'boss-0.png'))).toEqual({ w: 32, h: 32 });
    expect(pngSize(join(ASSETS, 'hero-down-0.png'))).toEqual({ w: 16, h: 16 });
  });

  it('всего не менее 50 PNG', () => {
    const files = readdirSync(ASSETS).filter((f) => f.endsWith('.png'));
    expect(files.length).toBeGreaterThanOrEqual(50);
  });
});
