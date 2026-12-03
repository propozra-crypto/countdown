import { describe, it, expect } from 'vitest';
import { QuestSystem } from '../src/systems/QuestSystem';

describe('QuestSystem', () => {
  it('начинается с активного q1', () => {
    const q = new QuestSystem();
    expect(q.current()?.def.id).toBe('q1');
    expect(q.progressText()).toContain('Встреча');
  });

  it('проходит всю цепочку из 6 квестов', () => {
    const q = new QuestSystem();
    expect(q.addProgress('talk', 'elder')).not.toBeNull();
    expect(q.current()?.def.id).toBe('q2');
    expect(q.addProgress('talk', 'merchant')).not.toBeNull();
    expect(q.current()?.def.id).toBe('q3');
    q.addProgress('collect', 'crystal');
    q.addProgress('collect', 'crystal');
    const r = q.addProgress('collect', 'crystal');
    expect(r?.unlocks).toBe('forest');
    expect(q.isUnlocked('forest')).toBe(true);
    expect(q.current()?.def.id).toBe('q4');
    for (let i = 0; i < 8; i++) q.addProgress('kill', 'forest');
    expect(q.current()?.def.id).toBe('q5');
    expect(q.addProgress('open', 'forest-chest')?.unlocks).toBe('ruins');
    expect(q.isUnlocked('ruins')).toBe(true);
    expect(q.current()?.def.id).toBe('q6');
    expect(q.addProgress('boss', 'boss')).not.toBeNull();
    expect(q.current()).toBeNull();
    expect(q.progressText()).toBe('Все квесты выполнены!');
  });

  it('игнорирует чужие цели и неактивные квесты', () => {
    const q = new QuestSystem();
    expect(q.addProgress('kill', 'forest')).toBeNull();
    expect(q.addProgress('talk', 'merchant')).toBeNull();
    expect(q.current()?.def.id).toBe('q1');
    expect(q.current()?.progress).toBe(0);
  });

  it('сериализация/десериализация сохраняет состояние', () => {
    const q = new QuestSystem();
    q.addProgress('talk', 'elder');
    q.addProgress('talk', 'merchant');
    q.addProgress('collect', 'crystal');
    const data = q.serialize();
    const q2 = new QuestSystem();
    q2.deserialize(data);
    expect(q2.current()?.def.id).toBe('q3');
    expect(q2.current()?.progress).toBe(1);
  });
});
