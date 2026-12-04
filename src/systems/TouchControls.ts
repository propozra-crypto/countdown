import { safeArea } from './SafeArea';
import Phaser from 'phaser';

/**
 * Сенсорное управление: виртуальный джойстик (слева) + кнопки
 * Атака / Рывок / Действие / Зелье (справа).
 * Поддерживает мультитач: джойстик и кнопки можно нажимать одновременно.
 */
export class TouchControls {
  /** Нормализованный вектор движения от джойстика (-1..1). */
  public vector = new Phaser.Math.Vector2(0, 0);
  /** Edge-триггеры: true в кадре нажатия, сцена сбрасывает через consume*. */
  public attackPressed = false;
  public dashPressed = false;
  public actionPressed = false;
  public potionPressed = false;
  /** Джойстик активен (палец на нём). */
  public active = false;

  private scene: Phaser.Scene;
  private joyBase!: Phaser.GameObjects.Image;
  private joyKnob!: Phaser.GameObjects.Image;
  private joyPointerId = -1;
  private joyCenter = new Phaser.Math.Vector2(0, 0);
  private joyRadius = 72;
  private container!: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    // Мультитач: нужно минимум 3 указателя (джойстик + 2 кнопки сразу).
    if (scene.input.manager.pointers.length < 4) scene.input.addPointer(3);
    this.build();
  }

  private build(): void {
    const scene = this.scene;
    const w = scene.scale.width - Math.max(0, safeArea() - 16);
    const h = scene.scale.height;

    this.container = scene.add.container(0, 0).setDepth(900).setScrollFactor(0);

    // --- Джойстик ---
    const joyX = safeArea() + 84;
    const joyY = h - safeArea() - 84;
    this.joyCenter.set(joyX, joyY);

    const base = scene.make.graphics({ x: 0, y: 0 }, false);
    base.fillStyle(0x000000, 0.35);
    base.fillCircle(80, 80, this.joyRadius + 8);
    base.lineStyle(3, 0xffffff, 0.5);
    base.strokeCircle(80, 80, this.joyRadius + 8);
    if (scene.textures.exists('joy-base')) scene.textures.remove('joy-base');
    base.generateTexture('joy-base', (this.joyRadius + 8) * 2, (this.joyRadius + 8) * 2);
    base.destroy();
    this.joyBase = scene.add.image(joyX, joyY, 'joy-base').setAlpha(0.85);
    this.joyBase.setInteractive({ useHandCursor: false });
    this.joyBase.on('pointerdown', (p: Phaser.Input.Pointer) => this.joyDown(p));
    // Track the owning pointer globally: dragging outside the drawn ring stays active.
    const move = (p: Phaser.Input.Pointer) => this.joyMove(p);
    const up = (p: Phaser.Input.Pointer) => { if (p.id === this.joyPointerId) this.joyUp(); };
    const down = (p: Phaser.Input.Pointer) => {
      if (this.container.visible && !this.active && p.x < Math.min(260, w * 0.38) && p.y > h * 0.45) this.joyDown(p);
    };
    const reset = () => this.joyUp();
    scene.input.on('pointermove', move);
    scene.input.on('pointerup', up);
    scene.input.on('pointerupoutside', up);
    scene.input.on('pointerdown', down);
    scene.game.events.on('blur', reset);
    scene.events.once('shutdown', () => {
      scene.input.off('pointermove', move); scene.input.off('pointerup', up);
      scene.input.off('pointerupoutside', up); scene.input.off('pointerdown', down);
      scene.game.events.off('blur', reset);
    });

    const knob = scene.make.graphics({ x: 0, y: 0 }, false);
    knob.fillStyle(0xffffff, 0.85);
    knob.fillCircle(26, 26, 24);
    knob.lineStyle(2, 0x334155, 0.9);
    knob.strokeCircle(26, 26, 24);
    if (scene.textures.exists('joy-knob')) scene.textures.remove('joy-knob');
    knob.generateTexture('joy-knob', 52, 52);
    knob.destroy();
    this.joyKnob = scene.add.image(joyX, joyY, 'joy-knob').setAlpha(0.9);

    // --- Кнопки ---
    const mkBtn = (x: number, y: number, r: number, label: string, color: number, onPress: () => void) => {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(color, 0.38);
      g.fillCircle(r, r, r);
      g.lineStyle(3, 0xffffff, 0.7);
      g.strokeCircle(r, r, r);
      const key = `btn-${label}`;
      if (scene.textures.exists(key)) scene.textures.remove(key);
      g.generateTexture(key, r * 2, r * 2);
      g.destroy();
      const img = scene.add.image(x, y, key).setAlpha(0.9);
      img.setInteractive({ useHandCursor: true });
      const txt = scene.add.text(x, y, label, {
        fontFamily: 'monospace', fontSize: '15px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5);
      img.on('pointerdown', () => {
        img.setScale(0.9);
        onPress();
      });
      img.on('pointerup', () => img.setScale(1));
      img.on('pointerout', () => img.setScale(1));
      this.container.add([img, txt]);
      return img;
    };

    mkBtn(w - 70, h - 80, 44, 'АТК', 0xdc2626, () => { this.attackPressed = true; });
    mkBtn(w - 180, h - 70, 38, 'РЫВ', 0x2563eb, () => { this.dashPressed = true; });
    mkBtn(w - 70, h - 180, 36, 'ДЕЙ', 0x16a34a, () => { this.actionPressed = true; });
    mkBtn(w - 180, h - 175, 32, 'ЗЕЛ', 0x9333ea, () => { this.potionPressed = true; });

    this.container.add([this.joyBase, this.joyKnob]);
    this.container.list.forEach(child => (child as Phaser.GameObjects.Image).setScrollFactor(0));
  }

  private joyDown(p: Phaser.Input.Pointer): void {
    if (!this.container.visible || this.active) return;
    this.joyPointerId = p.id;
    this.active = true;
    this.joyMove(p);
  }

  private joyMove(p: Phaser.Input.Pointer): void {
    if (!this.active || p.id !== this.joyPointerId) return;
    const dx = p.x - this.joyCenter.x;
    const dy = p.y - this.joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const max = this.joyRadius;
    const clamped = Math.min(dist, max);
    const nx = dist > 0 ? dx / dist : 0;
    const ny = dist > 0 ? dy / dist : 0;
    this.joyKnob.setPosition(this.joyCenter.x + nx * clamped, this.joyCenter.y + ny * clamped);
    const dead = 6;
    if (dist < dead) {
      this.vector.set(0, 0);
    } else {
      this.vector.set(nx * Math.min(1, dist / max), ny * Math.min(1, dist / max));
    }
  }

  private joyUp(): void {
    this.active = false;
    this.joyPointerId = -1;
    this.vector.set(0, 0);
    this.joyKnob.setPosition(this.joyCenter.x, this.joyCenter.y);
  }

  /** Сброс edge-триггеров после чтения сценой. */
  public consume(): void {
    this.attackPressed = false;
    this.dashPressed = false;
    this.actionPressed = false;
    this.potionPressed = false;
  }

  public setVisible(v: boolean): void {
    if (!v) { this.joyUp(); this.consume(); }
    this.container.setVisible(v);
  }

  public destroy(): void {
    this.container.destroy();
  }
}
