import { beforeEach, describe, expect, it } from 'vitest';
import { readSave, writeSave, type SaveData } from '../src/systems/SaveSystem';
import { Inventory } from '../src/systems/Inventory';
import { QuestSystem } from '../src/systems/QuestSystem';
const data: SaveData = { version: 1, inventory: new Inventory().serialize(), quests: new QuestSystem().serialize(), opened: [], location: 'village', hp: 100, x: 640, y: 480 };
let raw: string | null;
beforeEach(() => {
  raw = null;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => raw, setItem: (_: string, v: string) => { raw = v; },
  } });
});
describe('save storage', () => {
  it('round-trips the complete state', () => {
    expect(writeSave(data)).toBe(true);
    expect(readSave()).toEqual(data);
  });
  it('ignores missing, broken and unsupported data', () => {
    expect(readSave()).toBeNull();
    for (const value of ['{', 'null', '{}', JSON.stringify({ ...data, version: 99 }), JSON.stringify({ ...data, location: 'bad' }), JSON.stringify({ ...data, inventory: {} })]) {
      raw = value;
      expect(readSave()).toBeNull();
    }
  });
  it('handles denied storage access without crashing', () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
    expect(readSave()).toBeNull();
    expect(writeSave(data)).toBe(false);
  });
});
