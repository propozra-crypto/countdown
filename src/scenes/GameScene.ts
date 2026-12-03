import Phaser from 'phaser';
import { TouchControls } from '../systems/TouchControls';

/**
 * GameScene (пункт 1 — каркас): игрок, движение (клавиатура + джойстик),
 * атака/рывок, камера, простой мир. Полная кампания — в пунктах 3–5.
 */
export class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private touch!: TouchControls;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyJ!: Phaser.Input.Keyboard.Key;
  private keyK!: Phaser.Input.Keyboard.Key;
  private hp = 100;
  private dashCd = 0;
  private attackCd = 0;
  private hud!: Phaser.GameObjects.Text;

  constructor() {
    super('Game');
  }

  init(data: { newGame?: boolean }): void {
    this.hp = 100;
    this.dashCd = 0;
    this.attackCd = 0;
    void data;
  }

  create(): void {
    // Мир: земля + стены по периметру
    const W = 1280;
    const H = 960;
    for (let x = 0; x < W; x += 32) {
      for (let y = 0; y < H; y += 32) {
        this.add.image(x + 16, y + 16, 'tile-grass').setScale(2);
      }
    }
    const walls = this.physics.add.staticGroup();
    for (let x = 0; x < W; x += 32) {
      walls.create(x + 16, 16, 'tile-wall').setScale(2);
      walls.create(x + 16, H - 16, 'tile-wall').setScale(2);
    }
    for (let y = 0; y < H; y += 32) {
      walls.create(16, y + 16, 'tile-wall').setScale(2);
      walls.create(W - 16, y + 16, 'tile-wall').setScale(2);
    }

    this.player = this.physics.add.sprite(W / 2, H / 2, 'hero-down-0');
    this.player.setCollideWorldBounds(true);
    this.player.setScale(2);
    this.physics.add.collider(this.player, walls);

    this.cameras.main.setBounds(0, 0, W, H);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.physics.world.setBounds(0, 0, W, H);

    this.touch = new TouchControls(this);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keyJ = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.J);
    this.keyK = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.K);

    this.hud = this.add.text(12, 12, `HP: ${this.hp}`, {
      fontFamily: 'monospace', fontSize: '16px', color: '#ffffff',
      backgroundColor: '#00000088', padding: { x: 8, y: 4 },
    }).setScrollFactor(0).setDepth(950);

    this.add.text(W / 2, 60, 'Пункт 1: движение + сенсорное управление', {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(950);
  }

  update(_time: number, delta: number): void {
    const speed = 220;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    let vx = 0;
    let vy = 0;

    if (this.cursors.left.isDown || this.input.keyboard!.addKey('A').isDown) vx -= 1;
    if (this.cursors.right.isDown || this.input.keyboard!.addKey('D').isDown) vx += 1;
    if (this.cursors.up.isDown || this.input.keyboard!.addKey('W').isDown) vy -= 1;
    if (this.cursors.down.isDown || this.input.keyboard!.addKey('S').isDown) vy += 1;

    if (this.touch.vector.lengthSq() > 0.01) {
      vx = this.touch.vector.x;
      vy = this.touch.vector.y;
    }

    const len = Math.hypot(vx, vy);
    if (len > 0) {
      body.setVelocity((vx / len) * speed, (vy / len) * speed);
      this.player.play('hero-down', true);
      this.player.setFlipX(vx < 0);
    } else {
      body.setVelocity(0, 0);
      this.player.stop();
    }

    this.dashCd = Math.max(0, this.dashCd - delta);
    this.attackCd = Math.max(0, this.attackCd - delta);

    const wantAttack = this.touch.attackPressed || Phaser.Input.Keyboard.JustDown(this.keyJ);
    const wantDash = this.touch.dashPressed || Phaser.Input.Keyboard.JustDown(this.keyK);
    if (wantAttack && this.attackCd <= 0) {
      this.attackCd = 350;
      const s = this.add.image(this.player.x + (this.player.flipX ? -28 : 28), this.player.y, 'slash')
        .setDepth(50).setScale(2.5).setFlipX(this.player.flipX);
      this.tweens.add({ targets: s, alpha: 0, angle: this.player.flipX ? -60 : 60, duration: 150, onComplete: () => s.destroy() });
    }
    if (wantDash && this.dashCd <= 0) {
      this.dashCd = 900;
      const dir = len > 0 ? new Phaser.Math.Vector2(vx / len, vy / len) : new Phaser.Math.Vector2(this.player.flipX ? -1 : 1, 0);
      body.setVelocity(dir.x * 520, dir.y * 520);
      this.time.delayedCall(140, () => body.setVelocity(0, 0));
    }
    this.touch.consume();
    this.hud.setText(`HP: ${this.hp}  •  Атака: J/АТК  Рывок: K/РЫВ`);
  }
}
