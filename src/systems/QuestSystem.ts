import { QUESTS, QuestDef } from '../data/story';

export type QuestStatus = 'locked' | 'available' | 'active' | 'completed';

export interface QuestState {
  def: QuestDef;
  status: QuestStatus;
  progress: number;
}

export interface QuestReward {
  coins: number;
  potions: number;
  crystals: number;
  unlocks?: 'forest' | 'ruins';
}

/**
 * Система квестов: цепочка QUESTS, прогресс по целям, награды.
 * Чистая логика без Phaser — покрыта тестами.
 */
export class QuestSystem {
  public quests: QuestState[] = [];
  /** Открытые порталы (forest / ruins). */
  public unlocked = new Set<string>();

  constructor() {
    this.reset();
  }

  reset(): void {
    this.quests = QUESTS.map((def, i) => ({
      def,
      status: i === 0 ? 'active' : 'locked',
      progress: 0,
    }));
    this.unlocked = new Set();
  }

  /** Текущий активный квест (первый активный по порядку). */
  current(): QuestState | null {
    return this.quests.find((q) => q.status === 'active') ?? null;
  }

  get(id: string): QuestState | undefined {
    return this.quests.find((q) => q.def.id === id);
  }

  isCompleted(id: string): boolean {
    return this.get(id)?.status === 'completed';
  }

  isUnlocked(location: string): boolean {
    return this.unlocked.has(location);
  }

  /**
   * Добавить прогресс к активному квесту, если цель совпадает.
   * Возвращает награду, если квест завершён этим событием, иначе null.
   */
  addProgress(type: string, target: string, amount = 1): QuestReward | null {
    const q = this.current();
    if (!q) return null;
    if (q.def.objectiveType !== type || q.def.objectiveTarget !== target) return null;
    q.progress = Math.min(q.def.objectiveCount, q.progress + amount);
    if (q.progress >= q.def.objectiveCount) {
      return this.complete(q.def.id);
    }
    return null;
  }

  /** Завершить квест вручную (для talk/open/boss). */
  complete(id: string): QuestReward | null {
    const q = this.get(id);
    if (!q || q.status !== 'active') return null;
    q.status = 'completed';
    q.progress = q.def.objectiveCount;
    const reward: QuestReward = {
      coins: q.def.rewardCoins,
      potions: q.def.rewardPotions,
      crystals: q.def.rewardCrystals,
      unlocks: q.def.unlocks,
    };
    if (q.def.unlocks) this.unlocked.add(q.def.unlocks);
    // Следующий квест становится активным.
    const idx = this.quests.indexOf(q);
    const next = this.quests[idx + 1];
    if (next && next.status === 'locked') next.status = 'active';
    return reward;
  }

  /** Человекочитаемый прогресс текущего квеста. */
  progressText(): string {
    const q = this.current();
    if (!q) return 'Все квесты выполнены!';
    if (q.def.objectiveCount <= 1) return q.def.title;
    return `${q.def.title}: ${q.progress}/${q.def.objectiveCount}`;
  }

  /** Сериализация для сохранения. */
  serialize(): { statuses: string[]; progress: number[]; unlocked: string[] } {
    return {
      statuses: this.quests.map((q) => q.status),
      progress: this.quests.map((q) => q.progress),
      unlocked: [...this.unlocked],
    };
  }

  deserialize(data: { statuses: string[]; progress: number[]; unlocked: string[] }): void {
    data.statuses.forEach((s, i) => {
      if (this.quests[i]) this.quests[i].status = s as QuestStatus;
    });
    data.progress.forEach((p, i) => {
      if (this.quests[i]) this.quests[i].progress = p;
    });
    this.unlocked = new Set(data.unlocked);
  }
}
