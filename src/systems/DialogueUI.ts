import { safeArea } from './SafeArea';
import Phaser from 'phaser';
import { DialogueLine } from '../data/story';

/**
 * UI диалогов: окно внизу экрана, имя говорящего, эффект печатной машинки.
 * Продвижение — кнопка ДЕЙ / клавиша E / тап по окну.
 */
export class DialogueUI {
  public active = false;

  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private nameText: Phaser.GameObjects.Text;
  private bodyText: Phaser.GameObjects.Text;
  private hintText: Phaser.GameObjects.Text;
  private queue: DialogueLine[] = [];
  private onDone: (() => void) | null = null;
  private fullText = '';
  private typing = false;
  private typeEvent: Phaser.Time.TimerEvent | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const { width, height } = scene.scale;
    const edge = Math.max(20, safeArea());
    const bottom = height - edge;

    const box = scene.add.rectangle(width / 2, bottom - 55, width - edge * 2, 110, 0x0f172a, 0.92);
    box.setStrokeStyle(3, 0xfbbf24);
    this.nameText = scene.add.text(edge + 10, bottom - 102, '', {
      fontFamily: 'monospace', fontSize: '15px', color: '#fbbf24', fontStyle: 'bold',
    });
    this.bodyText = scene.add.text(edge + 10, bottom - 79, '', {
      fontFamily: 'monospace', fontSize: '16px', color: '#f1f5f9', wordWrap: { width: width - edge * 2 - 24 },
    });
    this.hintText = scene.add.text(width - edge - 12, bottom - 12, 'ДЕЙ / E ▸', {
      fontFamily: 'monospace', fontSize: '13px', color: '#94a3b8',
    }).setOrigin(1, 0.5);

    this.container = scene.add.container(0, 0, [box, this.nameText, this.bodyText, this.hintText])
      .setDepth(1000).setScrollFactor(0, 0, true).setVisible(false);

    this.container.list.forEach(child => (child as Phaser.GameObjects.Image).setScrollFactor(0));
    box.setInteractive();
    box.on('pointerdown', () => this.advance());
  }

  /** Показать очередь реплик; по окончании — onDone. */
  start(lines: DialogueLine[], onDone?: () => void): void {
    this.queue = [...lines];
    this.onDone = onDone ?? null;
    this.active = true;
    this.scene.physics.world.pause();
    this.scene.events.emit('modal-open');
    this.container.setVisible(true);
    this.next();
  }

  private next(): void {
    const line = this.queue.shift();
    if (!line) {
      this.finish();
      return;
    }
    this.nameText.setText(line.speaker);
    this.fullText = line.text;
    this.bodyText.setText('');
    this.typing = true;
    let i = 0;
    this.typeEvent?.destroy();
    this.typeEvent = this.scene.time.addEvent({
      delay: 18,
      repeat: line.text.length - 1,
      callback: () => {
        i += 1;
        this.bodyText.setText(line.text.slice(0, i));
        if (i >= line.text.length) this.typing = false;
      },
    });
  }

  /** Продвинуть диалог (или допечатать текущую реплику). */
  advance(): void {
    if (!this.active) return;
    if (this.typing) {
      this.typeEvent?.destroy();
      this.bodyText.setText(this.fullText);
      this.typing = false;
      return;
    }
    this.next();
  }

  private finish(): void {
    this.active = false;
    this.container.setVisible(false);
    const cb = this.onDone;
    this.onDone = null;
    cb?.();
  }

  destroy(): void {
    this.container.destroy();
  }
}
