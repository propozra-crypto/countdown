import type { QuestSystem } from './QuestSystem';
export interface SaveData {
  version: 1;
  inventory: Record<string, unknown>;
  quests: ReturnType<QuestSystem['serialize']>;
  opened: string[];
  location: 'village' | 'forest' | 'ruins';
  hp: number;
  x: number;
  y: number;
}
const KEY = 'countdown-rpg-save-v1';
export function writeSave(data: SaveData): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}
export function readSave(): SaveData | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!d || d.version !== 1 || !['village', 'forest', 'ruins'].includes(d.location)) return null;
    if (!['hp', 'x', 'y'].every(k => typeof d[k] === 'number' && Number.isFinite(d[k]))) return null;
    if (d.hp <= 0 || d.x < 32 || d.x > 1248 || d.y < 32 || d.y > 928) return null;
    if (!d.inventory || typeof d.inventory !== 'object') return null;
    const numeric = ['coins', 'potions', 'crystals', 'swordDamage', 'maxHp', 'level', 'xp', 'kills'];
    if (!numeric.every(k => Number.isFinite(d.inventory[k]) && d.inventory[k] >= 0)) return null;
    if (d.inventory.maxHp < 1 || d.inventory.level < 1) return null;
    if (!Array.isArray(d.opened) || !d.opened.every((s: unknown) => typeof s === 'string')) return null;
    const q = d.quests;
    if (!q || !Array.isArray(q.statuses) || q.statuses.length !== 6 || !q.statuses.every((s: unknown) => ['locked', 'active', 'completed'].includes(String(s)))) return null;
    if (!Array.isArray(q.progress) || q.progress.length !== 6 || !q.progress.every((n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
    if (!Array.isArray(q.unlocked) || !q.unlocked.every((s: unknown) => s === 'forest' || s === 'ruins')) return null;
    return d as SaveData;
  } catch { return null; }
}
