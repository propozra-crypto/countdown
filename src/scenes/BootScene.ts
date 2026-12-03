import Phaser from 'phaser';

/** Список PNG-текстур из public/assets/ (генерируются scripts/generate-assets.mjs). */
const TEXTURES = [
  'tile-grass', 'tile-grass-2', 'tile-darkgrass', 'tile-dirt', 'tile-path',
  'tile-sand', 'tile-stone', 'tile-ruins', 'tile-wall', 'tile-wood',
  'tile-water-0', 'tile-water-1', 'tile-lava',
  'hero-down-0', 'hero-down-1', 'hero-up-0', 'hero-up-1',
  'hero-left-0', 'hero-left-1', 'hero-right-0', 'hero-right-1',
  'npc-elder-0', 'npc-elder-1', 'npc-merchant-0', 'npc-merchant-1',
  'npc-villager-0', 'npc-villager-1', 'npc-smith-0', 'npc-smith-1',
  'monster-slime-0', 'monster-slime-1', 'monster-goblin-0', 'monster-goblin-1',
  'monster-skeleton-0', 'monster-skeleton-1', 'monster-bat-0', 'monster-bat-1',
  'monster-spider-0', 'monster-spider-1',
  'boss-0', 'boss-1',
  'chest-closed', 'chest-open',
  'item-potion', 'item-heart', 'item-coin', 'item-crystal', 'item-sword', 'item-amulet',
  'prop-pot', 'prop-tree', 'prop-torch', 'prop-portal', 'prop-sign', 'prop-house',
  'fx-slash', 'fx-particle',
];

/**
 * BootScene: загрузка PNG из public/assets/ + анимации.
 * Если PNG отсутствуют (например, assets не сгенерированы) — рисует
 * процедурные заглушки, чтобы игра всё равно запустилась.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    for (const key of TEXTURES) {
      this.load.image(key, `assets/${key}.png`);
    }
  }

  create(): void {
    if (!this.textures.exists('hero-down-0')) {
      this.makeFallbackTextures();
    }
    this.makeAnims();
    this.scene.start('Menu');
  }

  private makeAnims(): void {
    const walk = (key: string, a: string, b: string, rate = 8) => {
      if (!this.anims.exists(key)) {
        this.anims.create({
          key,
          frames: [{ key: a }, { key: b }],
          frameRate: rate,
          repeat: -1,
        });
      }
    };
    walk('hero-down', 'hero-down-0', 'hero-down-1');
    walk('hero-up', 'hero-up-0', 'hero-up-1');
    walk('hero-left', 'hero-left-0', 'hero-left-1');
    walk('hero-right', 'hero-right-0', 'hero-right-1');
    walk('npc-elder-walk', 'npc-elder-0', 'npc-elder-1', 4);
    walk('npc-merchant-walk', 'npc-merchant-0', 'npc-merchant-1', 4);
    walk('npc-villager-walk', 'npc-villager-0', 'npc-villager-1', 4);
    walk('npc-smith-walk', 'npc-smith-0', 'npc-smith-1', 4);
    walk('slime-idle', 'monster-slime-0', 'monster-slime-1', 4);
    walk('goblin-walk', 'monster-goblin-0', 'monster-goblin-1', 8);
    walk('skeleton-walk', 'monster-skeleton-0', 'monster-skeleton-1', 6);
    walk('bat-fly', 'monster-bat-0', 'monster-bat-1', 10);
    walk('spider-walk', 'monster-spider-0', 'monster-spider-1', 8);
    walk('boss-idle', 'boss-0', 'boss-1', 3);
    walk('water-anim', 'tile-water-0', 'tile-water-1', 2);
  }

  /** Заглушки на случай отсутствия PNG (см. scripts/generate-assets.mjs). */
  private makeFallbackTextures(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const tex = (key: string, w: number, h: number, draw: () => void) => {
      if (this.textures.exists(key)) return;
      g.clear();
      draw();
      g.generateTexture(key, w, h);
    };
    const tile = (key: string, color: number) =>
      tex(key, 16, 16, () => {
        g.fillStyle(color, 1);
        g.fillRect(0, 0, 16, 16);
      });
    tile('tile-grass', 0x3f9e4d);
    tile('tile-wall', 0x9ca3af);
    tile('tile-water-0', 0x1d4ed8);
    tile('tile-water-1', 0x1d4ed8);
    tex('hero-down-0', 16, 16, () => {
      g.fillStyle(0x1e3a8a, 1);
      g.fillRect(3, 7, 10, 7);
      g.fillStyle(0xfcd9b8, 1);
      g.fillRect(4, 1, 8, 7);
    });
    g.destroy();
  }
}
