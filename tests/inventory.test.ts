import { describe, it, expect } from 'vitest';
import { Inventory } from '../src/systems/Inventory';

describe('Inventory', () => {
  it('зелье лечит на 40 и расходуется', () => {
    const inv = new Inventory();
    expect(inv.usePotion(50)).toBe(90);
    expect(inv.potions).toBe(0);
    expect(inv.usePotion(50)).toBeNull();
  });

  it('зелье не работает при полном HP', () => {
    const inv = new Inventory();
    expect(inv.usePotion(100)).toBeNull();
    expect(inv.potions).toBe(1);
  });

  it('опыт повышает уровень и max HP', () => {
    const inv = new Inventory();
    expect(inv.addXp(49)).toBe(false);
    expect(inv.addXp(1)).toBe(true);
    expect(inv.level).toBe(2);
    expect(inv.maxHp).toBe(110);
  });

  it('улучшение меча и сериализация', () => {
    const inv = new Inventory();
    inv.upgradeSword();
    expect(inv.swordDamage).toBe(40);
    inv.addCoins(99);
    inv.hasAmulet = true;
    const inv2 = new Inventory();
    inv2.deserialize(inv.serialize());
    expect(inv2.coins).toBe(99);
    expect(inv2.hasAmulet).toBe(true);
    expect(inv2.swordDamage).toBe(40);
  });
});
