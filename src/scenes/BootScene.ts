import Phaser from 'phaser';

/**
 * BootScene: генерация базовых текстур (заглушки до пункта 2,
 * когда появятся PNG из public/assets/) + анимации + переход в меню.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.makeTextures();
    this.makeAnims();
    this.scene.start('Menu');
  }

  private makeTextures(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const tex = (key: string, w: number, h: number, draw: () => void) => {
      g.clear();
      draw();
      g.generateTexture(key, w, h);
    };

    // Тайлы 32x32
    tex('tile-grass', 32, 32, () => {
      g.fillStyle(0x3f9e4d, 1); g.fillRect(0, 0, 32, 32);
      g.fillStyle(0x357f3f, 1);
      g.fillRect(4, 6, 3, 3); g.fillRect(20, 14, 3, 3); g.fillRect(10, 24, 3, 3);
    });
    tex('tile-dirt', 32, 32, () => {
      g.fillStyle(0x8a5a2b, 1); g.fillRect(0, 0, 32, 32);
      g.fillStyle(0x6e451f, 1);
      g.fillRect(6, 8, 4, 3); g.fillRect(20, 20, 4, 3);
    });
    tex('tile-stone', 32, 32, () => {
      g.fillStyle(0x6b7280, 1); g.fillRect(0, 0, 32, 32);
      g.lineStyle(2, 0x4b5563, 1);
      g.strokeRect(1, 1, 30, 30);
      g.lineBetween(0, 16, 32, 16);
    });
    tex('tile-water', 32, 32, () => {
      g.fillStyle(0x1d4ed8, 1); g.fillRect(0, 0, 32, 32);
      g.fillStyle(0x60a5fa, 1);
      g.fillRect(4, 10, 10, 3); g.fillRect(18, 20, 10, 3);
    });
    tex('tile-wood', 32, 32, () => {
      g.fillStyle(0xa16207, 1); g.fillRect(0, 0, 32, 32);
      g.lineStyle(2, 0x713f12, 1);
      g.lineBetween(0, 10, 32, 10); g.lineBetween(0, 21, 32, 21);
    });
    tex('tile-wall', 32, 32, () => {
      g.fillStyle(0x9ca3af, 1); g.fillRect(0, 0, 32, 32);
      g.fillStyle(0x6b7280, 1);
      g.fillRect(0, 0, 32, 8);
      g.lineStyle(2, 0x4b5563, 1);
      g.strokeRect(1, 1, 30, 30);
    });

    // Герой 24x28 (2 кадра ходьбы + 4 направления упрощённо)
    for (let f = 0; f < 2; f++) {
      tex(`hero-${f}`, 24, 28, () => {
        g.fillStyle(0x1e3a8a, 1); g.fillRect(6, 12, 12, 10); // тело
        g.fillStyle(0xfcd9b8, 1); g.fillRect(7, 2, 10, 10); // голова
        g.fillStyle(0x111827, 1);
        g.fillRect(9, 6, 2, 2); g.fillRect(14, 6, 2, 2); // глаза
        g.fillStyle(0x374151, 1);
        g.fillRect(5 + f * 2, 22, 5, 6); g.fillRect(14 - f * 2, 22, 5, 6); // ноги
      });
    }
    tex('npc-elder', 24, 28, () => {
      g.fillStyle(0x6d28d9, 1); g.fillRect(6, 12, 12, 10);
      g.fillStyle(0xfcd9b8, 1); g.fillRect(7, 2, 10, 10);
      g.fillStyle(0xffffff, 1); g.fillRect(7, 2, 10, 4); // борода/волосы
      g.fillStyle(0x111827, 1); g.fillRect(9, 7, 2, 2); g.fillRect(14, 7, 2, 2);
    });
    tex('monster-slime', 24, 20, () => {
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(12, 12, 10);
      g.fillStyle(0x111827, 1);
      g.fillRect(8, 10, 2, 3); g.fillRect(14, 10, 2, 3);
    });
    tex('chest', 28, 24, () => {
      g.fillStyle(0x92400e, 1); g.fillRect(2, 8, 24, 14);
      g.fillStyle(0xb45309, 1); g.fillRect(2, 2, 24, 8);
      g.fillStyle(0xfbbf24, 1); g.fillRect(12, 8, 4, 6);
    });
    tex('slash', 40, 40, () => {
      g.lineStyle(4, 0xffffff, 1);
      g.beginPath(); g.arc(20, 20, 14, 0.3, 2.2); g.strokePath();
    });
    tex('particle', 6, 6, () => {
      g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 6, 6);
    });
    g.destroy();
  }

  private makeAnims(): void {
    this.anims.create({
      key: 'hero-walk',
      frames: [{ key: 'hero-0' }, { key: 'hero-1' }],
      frameRate: 8,
      repeat: -1,
    });
  }
}
