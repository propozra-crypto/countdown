import { audio } from '../systems/AudioSystem';
import { readSave } from '../systems/SaveSystem';
import Phaser from 'phaser';

/** Главное меню: Новая игра / Продолжить / Как играть. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const { width, height } = this.scale;
    this.input.on('pointerdown', () => audio.unlock());
    audio.setTheme('village');
    this.cameras.main.setBackgroundColor('#0b1020');

    this.add.text(width / 2, 90, 'COUNTDOWN RPG', {
      fontFamily: 'monospace', fontSize: '42px', color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(width / 2, 130, 'Сюжетная Action-RPG • 3 главы • Android', {
      fontFamily: 'monospace', fontSize: '14px', color: '#94a3b8',
    }).setOrigin(0.5);

    const mkBtn = (y: number, label: string, cb: () => void) => {
      const t = this.add.text(width / 2, y, label, {
        fontFamily: 'monospace', fontSize: '22px', color: '#ffffff',
        backgroundColor: '#1e293b', padding: { x: 24, y: 12 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor('#fbbf24'));
      t.on('pointerout', () => t.setColor('#ffffff'));
      t.on('pointerdown', cb);
    };

    mkBtn(220, '▶ Новая игра', () => this.scene.start('Game', { newGame: true }));
    mkBtn(290, readSave() ? '▶ Продолжить' : 'Нет сохранения', () => {
      if (readSave()) this.scene.start('Game', { newGame: false });
    });
    mkBtn(530, 'Звук: вкл / выкл', () => { audio.toggle(); });
    let help: Phaser.GameObjects.Text | undefined;
    mkBtn(360, '❓ Как играть', () => {
      help?.destroy();
      help = this.add.text(width / 2, 430,
        'Джойстик слева • Атака/Рывок справа\nWASD + J/K/E/Q на клавиатуре\nЦель: пройди 3 главы и победи босса!',
        { fontFamily: 'monospace', fontSize: '14px', color: '#cbd5e1', align: 'center' }
      ).setOrigin(0.5);
    });

    this.add.text(width / 2, height - 30, 'v1.0 • Phaser 3 + Capacitor', {
      fontFamily: 'monospace', fontSize: '12px', color: '#64748b',
    }).setOrigin(0.5);
  }
}
