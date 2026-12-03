/**
 * Инвентарь и характеристики героя. Чистая логика без Phaser — покрыта тестами.
 */
export class Inventory {
  public coins = 0;
  public potions = 1;
  public crystals = 0;
  public hasAmulet = false;
  public swordDamage = 25;
  public maxHp = 100;
  public level = 1;
  public xp = 0;
  public kills = 0;

  reset(): void {
    this.coins = 0;
    this.potions = 1;
    this.crystals = 0;
    this.hasAmulet = false;
    this.swordDamage = 25;
    this.maxHp = 100;
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
  }

  addCoins(n: number): void {
    this.coins = Math.max(0, this.coins + n);
  }

  addPotions(n: number): void {
    this.potions = Math.max(0, this.potions + n);
  }

  addCrystals(n: number): void {
    this.crystals = Math.max(0, this.crystals + n);
  }

  /** Выпить зелье: возвращает true, если зелье было и HP можно восстановить. */
  usePotion(currentHp: number): number | null {
    if (this.potions <= 0 || currentHp >= this.maxHp) return null;
    this.potions -= 1;
    return Math.min(this.maxHp, currentHp + 40);
  }

  /** Добавить опыт. Возвращает true, если был уровень вверх. */
  addXp(n: number): boolean {
    this.xp += n;
    const need = this.level * 50;
    if (this.xp >= need) {
      this.xp -= need;
      this.level += 1;
      this.maxHp += 10;
      return true;
    }
    return false;
  }

  /** Улучшить меч (сундук в руинах). */
  upgradeSword(): void {
    this.swordDamage += 15;
  }

  serialize(): Record<string, unknown> {
    return {
      coins: this.coins, potions: this.potions, crystals: this.crystals,
      hasAmulet: this.hasAmulet, swordDamage: this.swordDamage,
      maxHp: this.maxHp, level: this.level, xp: this.xp, kills: this.kills,
    };
  }

  deserialize(d: Record<string, unknown>): void {
    this.coins = Number(d.coins ?? 0);
    this.potions = Number(d.potions ?? 1);
    this.crystals = Number(d.crystals ?? 0);
    this.hasAmulet = Boolean(d.hasAmulet);
    this.swordDamage = Number(d.swordDamage ?? 25);
    this.maxHp = Number(d.maxHp ?? 100);
    this.level = Number(d.level ?? 1);
    this.xp = Number(d.xp ?? 0);
    this.kills = Number(d.kills ?? 0);
  }
}
