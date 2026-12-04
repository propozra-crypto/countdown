import { decorate } from '../systems/Environment';
import { safeArea } from '../systems/SafeArea';
import { audio } from '../systems/AudioSystem';
import { readSave, writeSave, type SaveData } from '../systems/SaveSystem';
import Phaser from 'phaser';
import { TouchControls } from '../systems/TouchControls';
import { DialogueUI } from '../systems/DialogueUI';
import { QuestSystem, QuestReward } from '../systems/QuestSystem';
import { Inventory } from '../systems/Inventory';
import {
  INTRO_CUTSCENE, NPC_DIALOGUES, BOSS_INTRO, VICTORY_LINES,
  PORTAL_LOCKED, CHAPTERS,
} from '../data/story';

type LocationId = 'village' | 'forest' | 'ruins';
type EnemyType = 'slime' | 'goblin' | 'skeleton' | 'bat' | 'spider';

interface Enemy {
  sprite: Phaser.Physics.Arcade.Sprite;
  type: EnemyType | 'boss';
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  xp: number;
  attackCd: number;
  wanderDir: number;
  wanderTimer: number;
  dead: boolean;
  // Босс
  chargeCd?: number;
  charging?: boolean;
  chargeTime?: number;
  windupTime?: number;
  summoned?: boolean;
}

interface Npc { sprite: Phaser.Physics.Arcade.Sprite; id: string; name: string; }
interface Chest { sprite: Phaser.GameObjects.Image; id: string; opened: boolean; }
interface Portal { sprite: Phaser.GameObjects.Image; target: LocationId; lockKey: string; }

const ENEMY_STATS: Record<EnemyType, { hp: number; dmg: number; speed: number; xp: number; anim: string; tex: string }> = {
  slime: { hp: 30, dmg: 8, speed: 60, xp: 10, anim: 'slime-idle', tex: 'monster-slime-0' },
  goblin: { hp: 50, dmg: 12, speed: 95, xp: 18, anim: 'goblin-walk', tex: 'monster-goblin-0' },
  skeleton: { hp: 60, dmg: 15, speed: 80, xp: 25, anim: 'skeleton-walk', tex: 'monster-skeleton-0' },
  bat: { hp: 25, dmg: 6, speed: 140, xp: 12, anim: 'bat-fly', tex: 'monster-bat-0' },
  spider: { hp: 45, dmg: 10, speed: 110, xp: 20, anim: 'spider-walk', tex: 'monster-spider-0' },
};

const WORLD_W = 1280;
const WORLD_H = 960;
const TILE = 32;

/** Детерминированный ГПСЧ для раскладки локаций. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private touch!: TouchControls;
  private dialogue!: DialogueUI;
  private quests = new QuestSystem();
  private inv = new Inventory();

  private loadedSave: SaveData | null = null;
  private openedChests = new Set<string>();
  private location: LocationId = 'village';
  private hp = 100;
  private facing = new Phaser.Math.Vector2(0, 1);
  private facingKey = 'down';
  private attackCd = 0;
  private dashCd = 0;
  private dashTime = 0;
  private hurtCd = 0;
  private startTime = 0;
  private lastChapter = 0;
  private bossActive = false;
  private bossIntroDone = false;
  private victoryShown = false;

  private worldObjects: Phaser.GameObjects.GameObject[] = [];
  private enemies: Enemy[] = [];
  private npcs: Npc[] = [];
  private chests: Chest[] = [];
  private portals: Portal[] = [];
  private enemyGroup!: Phaser.Physics.Arcade.Group;
  private pickupGroup!: Phaser.Physics.Arcade.Group;
  private walls!: Phaser.Physics.Arcade.StaticGroup;

  private hpFill!: Phaser.GameObjects.Rectangle;
  private xpFill!: Phaser.GameObjects.Rectangle;
  private invText!: Phaser.GameObjects.Text;
  private questText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;
  private bossBar!: Phaser.GameObjects.Container;
  private bossFill!: Phaser.GameObjects.Rectangle;
  private paused = false;
  private pauseContainer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Game');
  }

  init(data: { newGame?: boolean }): void {
    this.openedChests.clear();
    this.attackCd = this.dashCd = this.dashTime = this.hurtCd = 0;
    this.quests.reset();
    this.inv.reset();
    this.hp = this.inv.maxHp;
    this.location = 'village';
    this.lastChapter = 0;
    this.bossActive = false;
    this.bossIntroDone = false;
    this.victoryShown = false;
    this.paused = false;
    this.loadedSave = data.newGame ? null : readSave();
    if (this.loadedSave) {
      this.inv.deserialize(this.loadedSave.inventory);
      this.quests.deserialize(this.loadedSave.quests);
      this.hp = Math.min(this.inv.maxHp, this.loadedSave.hp);
      this.location = this.loadedSave.location;
      this.openedChests = new Set(this.loadedSave.opened);
    }
  }

  create(): void {
    this.startTime = this.time.now;
    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);

    this.enemyGroup = this.physics.add.group();
    this.pickupGroup = this.physics.add.group();

    this.player = this.physics.add.sprite(WORLD_W / 2, WORLD_H / 2, 'hero-down-0');
    this.player.setScale(3).setCollideWorldBounds(true).setDepth(10);

    this.touch = new TouchControls(this);
    this.dialogue = new DialogueUI(this);
    this.events.on('modal-open', () => { this.player.setVelocity(0, 0); this.touch.setVisible(false); });
    this.buildHud();
    this.buildLocation(this.location, this.loadedSave?.x ?? WORLD_W / 2, this.loadedSave?.y ?? WORLD_H / 2);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.bindKeys();
    this.refreshHud();

    // Вступительная заставка: карточка главы + диалоги.
    const onResize = () => { this.saveProgress(); this.scene.restart({ newGame: false }); };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      this.events.removeAllListeners('modal-open');
      this.input.keyboard?.removeAllListeners();
    });
    this.time.addEvent({ delay: 5000, loop: true, callback: () => this.saveProgress() });
    this.input.on('pointerdown', () => audio.unlock());
    if (this.loadedSave) return;
    this.showChapterCard(1);
    this.time.delayedCall(1400, () => {
      this.dialogue.start(INTRO_CUTSCENE);
    });
  }

  // ---------- Построение мира ----------

  private clearWorld(): void {
    this.physics.world.colliders.destroy();
    this.walls?.destroy();
    for (const o of this.worldObjects) o.destroy();
    this.worldObjects = [];
    this.enemies = [];
    this.npcs = [];
    this.chests = [];
    this.portals = [];
    this.enemyGroup.clear(true, true);
    this.pickupGroup.clear(true, true);
    this.bossActive = false;
    this.bossBar?.setVisible(false);
  }

  private addTile(x: number, y: number, key: string): void {
    const img = this.add.image(x, y, key).setScale(2).setDepth(0);
    this.worldObjects.push(img);
  }

  private addWall(x: number, y: number, key = 'tile-wall'): void {
    const s = this.walls.create(x, y, key);
    s.setScale(2).setDepth(1).refreshBody();
    this.worldObjects.push(s);
  }

  private buildLocation(id: LocationId, spawnX: number, spawnY: number): void {
    this.clearWorld();
    this.location = id;
    audio.setTheme(id);
    this.bossIntroDone = false;
    this.walls = this.physics.add.staticGroup();
    const rand = seeded(id === 'village' ? 101 : id === 'forest' ? 202 : 303);

    // Пол
    for (let gx = 0; gx < WORLD_W / TILE; gx++) {
      for (let gy = 0; gy < WORLD_H / TILE; gy++) {
        const x = gx * TILE + 16;
        const y = gy * TILE + 16;
        let key = 'tile-grass';
        if (id === 'village') {
          key = (gx === 19 || gx === 20 || gy === 14 || gy === 15) ? 'tile-path' : (rand() < 0.15 ? 'tile-grass-2' : 'tile-grass');
        } else if (id === 'forest') {
          key = rand() < 0.2 ? 'tile-grass' : 'tile-darkgrass';
        } else {
          key = rand() < 0.25 ? 'tile-stone' : 'tile-ruins';
        }
        this.addTile(x, y, key);
      }
    }
    // Границы
    for (let gx = 0; gx < WORLD_W / TILE; gx++) {
      this.addWall(gx * TILE + 16, 16);
      this.addWall(gx * TILE + 16, WORLD_H - 16);
    }
    for (let gy = 0; gy < WORLD_H / TILE; gy++) {
      this.addWall(16, gy * TILE + 16);
      this.addWall(WORLD_W - 16, gy * TILE + 16);
    }

    if (id === 'village') this.buildVillage(rand);
    else if (id === 'forest') this.buildForest(rand);
    else this.buildRuins(rand);

    this.worldObjects.push(decorate(this, id, rand));
    this.player.setPosition(spawnX, spawnY);
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.enemyGroup, this.walls);
    this.physics.add.collider(this.player, this.enemyGroup);
    this.physics.add.overlap(this.player, this.pickupGroup, (_p, pk) => {
      this.collectPickup(pk as Phaser.Physics.Arcade.Sprite);
    });

    this.showBanner(id === 'village' ? 'Деревня' : id === 'forest' ? 'Тёмный лес' : 'Древние руины');
  }

  private buildVillage(rand: () => number): void {
    void rand;
    const house = (x: number, y: number) => {
      const h = this.add.image(x, y, 'prop-house').setScale(2).setDepth(2);
      this.worldObjects.push(h);
      this.addWall(x, y + 8, 'tile-wood');
    };
    house(220, 220); house(1060, 220); house(220, 740); house(1060, 740);

    this.spawnNpc('elder', 'Староста', 640, 400);
    this.spawnNpc('merchant', 'Торговец', 470, 540);
    this.spawnNpc('villager', 'Житель', 810, 540);
    this.spawnNpc('smith', 'Кузнец', 640, 720);

    this.spawnChest('village-chest', 1050, 330);
    this.spawnPortal('forest', WORLD_W - 60, WORLD_H / 2, 'forest');

    this.spawnEnemy('slime', 300, 480);
    this.spawnEnemy('slime', 980, 480);
    this.spawnEnemy('slime', 640, 150);
  }

  private buildForest(rand: () => number): void {
    // Деревья (коллайдеры), избегаем центральных троп и спавнов.
    const avoid = (x: number, y: number) =>
      (Math.abs(y - WORLD_H / 2) < 70) || (Math.hypot(x - 120, y - WORLD_H / 2) < 120) ||
      (Math.hypot(x - 1160, y - WORLD_H / 2) < 120) || (Math.hypot(x - 640, y - 200) < 90) ||
      (Math.hypot(x - 150, y - 150) < 110);
    for (let i = 0; i < 30; i++) {
      const x = 80 + rand() * (WORLD_W - 160);
      const y = 80 + rand() * (WORLD_H - 160);
      if (avoid(x, y)) continue;
      const t = this.add.image(x, y, 'prop-tree').setScale(2).setDepth(2);
      this.worldObjects.push(t);
      this.addWall(x, y + 10, 'tile-wood');
    }
    // Пруд
    for (let gx = 28; gx < 34; gx++) {
      for (let gy = 19; gy < 23; gy++) {
        this.addTile(gx * TILE + 16, gy * TILE + 16, 'tile-water-0');
      }
    }
    this.spawnPortal('village', 60, WORLD_H / 2, '');
    this.spawnPortal('ruins', WORLD_W - 60, WORLD_H / 2, 'ruins');
    this.spawnChest('forest-chest', 640, 200);
    this.spawnChest('secret-chest', 150, 150);

    const spots: [EnemyType, number, number][] = [
      ['slime', 400, 300], ['slime', 800, 350], ['slime', 500, 700], ['slime', 900, 650],
      ['goblin', 350, 550], ['goblin', 750, 250], ['goblin', 1000, 450],
      ['bat', 600, 450], ['bat', 250, 300], ['bat', 1050, 700],
    ];
    for (const [t, x, y] of spots) this.spawnEnemy(t, x, y);
  }

  private buildRuins(rand: () => number): void {
    void rand;
    // Арена босса: каменные стены с входом с юга.
    for (let x = 400; x <= 880; x += TILE) {
      this.addWall(x, 150, 'tile-stone');
    }
    for (let y = 150; y <= 450; y += TILE) {
      this.addWall(400, y, 'tile-stone');
      this.addWall(880, y, 'tile-stone');
    }
    for (let x = 400; x <= 560; x += TILE) this.addWall(x, 450, 'tile-stone');
    for (let x = 720; x <= 880; x += TILE) this.addWall(x, 450, 'tile-stone');
    // Лава (декор)
    for (let gx = 6; gx < 11; gx++) {
      for (let gy = 22; gy < 25; gy++) {
        this.addTile(gx * TILE + 16, gy * TILE + 16, 'tile-lava');
      }
    }
    for (const [x, y] of [[430, 180], [850, 180], [430, 420], [850, 420]] as const) {
      const t = this.add.image(x, y, 'prop-torch').setScale(2).setDepth(2);
      this.worldObjects.push(t);
    }
    this.spawnPortal('forest', 60, WORLD_H / 2, '');
    this.spawnChest('ruins-chest', 640, 850);
    this.spawnEnemy('skeleton', 300, 300);
    this.spawnEnemy('skeleton', 980, 300);
    this.spawnEnemy('spider', 300, 650);
    this.spawnEnemy('spider', 980, 650);
    if (!this.quests.isCompleted('q6')) this.spawnBoss(640, 300);
  }

  // ---------- Спавн сущностей ----------

  private spawnNpc(id: string, name: string, x: number, y: number): void {
    const tex = id === 'elder' ? 'npc-elder-0' : id === 'merchant' ? 'npc-merchant-0'
      : id === 'smith' ? 'npc-smith-0' : 'npc-villager-0';
    const s = this.physics.add.sprite(x, y, tex).setScale(3).setDepth(5);
    s.setBodySize(10, 10).setOffset(3, 6);
    s.setImmovable(true);
    this.npcs.push({ sprite: s, id, name });
    this.worldObjects.push(s);
  }

  private spawnChest(id: string, x: number, y: number): void {
    const opened = this.openedChests.has(id);
    const s = this.add.image(x, y, opened ? 'chest-open' : 'chest-closed').setScale(2).setDepth(3);
    this.chests.push({ sprite: s, id, opened });
    this.worldObjects.push(s);
  }

  private spawnPortal(target: LocationId, x: number, y: number, lockKey: string): void {
    const s = this.add.image(x, y, 'prop-portal').setScale(2).setDepth(3);
    this.tweens.add({ targets: s, alpha: 0.6, duration: 700, yoyo: true, repeat: -1 });
    this.portals.push({ sprite: s, target, lockKey });
    this.worldObjects.push(s);
  }

  private spawnEnemy(type: EnemyType, x: number, y: number): void {
    const st = ENEMY_STATS[type];
    const s = this.physics.add.sprite(x, y, st.tex).setScale(3).setDepth(5);
    s.setBodySize(10, 10).setOffset(3, 6);
    s.play(st.anim);
    s.setCollideWorldBounds(true);
    this.enemyGroup.add(s);
    this.enemies.push({
      sprite: s, type, hp: st.hp, maxHp: st.hp, dmg: st.dmg,
      speed: st.speed, xp: st.xp, attackCd: 0, wanderDir: 0, wanderTimer: 0, dead: false,
    });
  }

  private spawnBoss(x: number, y: number): void {
    const s = this.physics.add.sprite(x, y, 'boss-0').setScale(3).setDepth(6);
    s.play('boss-idle');
    s.setCollideWorldBounds(true);
    this.enemyGroup.add(s);
    this.enemies.push({
      sprite: s, type: 'boss', hp: 600, maxHp: 600, dmg: 20, speed: 55, xp: 200,
      attackCd: 0, wanderDir: 0, wanderTimer: 0, dead: false,
      chargeCd: 4000, charging: false, summoned: false,
    });
  }

  // ---------- HUD ----------

  private buildHud(): void {
    const margin = safeArea();
    const mkBar = (y: number, color: number) => {
      this.add.rectangle(margin, y, 180, 14, 0x111827, 0.85).setOrigin(0, 0.5).setScrollFactor(0).setDepth(950);
      return this.add.rectangle(margin + 2, y, 176, 10, color).setOrigin(0, 0.5).setScrollFactor(0).setDepth(951);
    };
    this.hpFill = mkBar(margin + 8, 0xef4444);
    this.xpFill = mkBar(margin + 28, 0x3b82f6);
    this.add.text(margin, margin + 38, 'HP / XP', { fontFamily: 'monospace', fontSize: '11px', color: '#94a3b8' })
      .setScrollFactor(0).setDepth(950);

    this.invText = this.add.text(margin, margin + 55, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#fde68a',
      backgroundColor: '#00000088', padding: { x: 8, y: 4 },
    }).setScrollFactor(0).setDepth(950);

    this.questText = this.add.text(this.scale.width / 2, margin, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#a5f3fc',
      backgroundColor: '#00000088', padding: { x: 10, y: 5 },
    wordWrap: { width: Math.max(160, this.scale.width - 510) },
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(950);

    this.promptText = this.add.text(this.scale.width / 2, this.scale.height - 200, '', {
      fontFamily: 'monospace', fontSize: '16px', color: '#ffffff',
      backgroundColor: '#000000aa', padding: { x: 12, y: 6 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(950).setVisible(false);

    this.bannerText = this.add.text(this.scale.width / 2, margin + 100, '', {
      fontFamily: 'monospace', fontSize: '23px', color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(960).setAlpha(0);

    this.add.text(this.scale.width - margin, margin, 'ПАУЗА', {
      fontSize: '18px', backgroundColor: '#1e293b', padding: { x: 14, y: 12 },
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(970).setInteractive()
      .on('pointerdown', () => this.togglePause());

    this.add.text(this.scale.width - margin, margin + 50, 'СНАРЯЖЕНИЕ', {
      fontSize: '15px', backgroundColor: '#1e293b', padding: { x: 12, y: 12 },
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(970).setInteractive()
      .on('pointerdown', () => this.togglePause(true));

    // Полоса босса
    const bw = 420;
    const bg = this.add.rectangle(this.scale.width / 2, 52, bw, 16, 0x111827, 0.9).setScrollFactor(0).setDepth(950);
    this.bossFill = this.add.rectangle(this.scale.width / 2 - bw / 2 + 3, 52, bw - 6, 10, 0xdc2626)
      .setOrigin(0, 0.5).setScrollFactor(0).setDepth(951);
    const label = this.add.text(this.scale.width / 2, 66, 'ДРЕВНИЙ СТРАЖ', {
      fontFamily: 'monospace', fontSize: '12px', color: '#fca5a5',
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(950);
    this.bossBar = this.add.container(0, 0, [bg, this.bossFill, label]).setVisible(false);
  }

  private bindKeys(): void {
    const kb = this.input.keyboard!;
    kb.on('keydown-J', () => this.tryAttack());
    kb.on('keydown-K', () => this.tryDash());
    kb.on('keydown-E', () => this.tryInteract());
    kb.on('keydown-Q', () => this.usePotion());
    kb.on('keydown-I', () => this.togglePause(true));
    kb.on('keydown-P', () => this.togglePause());
    kb.on('keydown-ESC', () => this.togglePause());
  }

  // ---------- Ввод / бой ----------

  private tryAttack(): void {
    if (this.dialogue.active || this.paused || this.attackCd > 0) return;
    this.attackCd = 350;
    audio.effect('attack');
    const dir = this.facing;
    const sx = this.player.x + dir.x * 34;
    const sy = this.player.y + dir.y * 34;
    const slash = this.add.image(sx, sy, 'fx-slash').setScale(2.5).setDepth(20)
      .setRotation(Math.atan2(dir.y, dir.x));
    this.tweens.add({ targets: slash, alpha: 0, scale: 3.2, duration: 150, onComplete: () => slash.destroy() });

    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
      const range = e.type === 'boss' ? 90 : 60;
      if (d > range) continue;
      const ang = Math.atan2(e.sprite.y - this.player.y, e.sprite.x - this.player.x);
      const want = Math.atan2(dir.y, dir.x);
      let diff = Math.abs(Phaser.Math.Angle.Wrap(ang - want));
      if (diff < 1.1) this.damageEnemy(e, this.inv.swordDamage);
    }
  }

  private tryDash(): void {
    if (this.dialogue.active || this.paused || this.dashCd > 0) return;
    this.dashCd = 900;
    this.dashTime = 140;
    this.hurtCd = Math.max(this.hurtCd, 220); // неуязвимость рывка
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(this.facing.x * 520, this.facing.y * 520);
    this.cameras.main.shake(60, 0.002);
  }

  private usePotion(): void {
    if (this.dialogue.active || this.paused) return;
    const nh = this.inv.usePotion(this.hp);
    if (nh === null) {
      this.showBanner('Нет зелий или HP полное!');
      return;
    }
    this.hp = nh;
    this.showBanner('Зелье: +40 HP');
    this.refreshHud();
  }

  private tryInteract(): void {
    if (this.dialogue.active) {
      this.dialogue.advance();
      return;
    }
    if (this.paused) return;
    const near = this.nearestInteractable();
    if (!near) return;
    if (near.kind === 'npc') this.talkTo(near.npc);
    else if (near.kind === 'chest') this.openChest(near.chest);
    else this.usePortal(near.portal);
  }

  private nearestInteractable():
    | { kind: 'npc'; npc: Npc }
    | { kind: 'chest'; chest: Chest }
    | { kind: 'portal'; portal: Portal }
    | null {
    let best: { kind: string; obj: unknown; d: number } | null = null;
    const consider = (kind: string, obj: unknown, x: number, y: number) => {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y);
      if (d < 64 && (!best || d < best.d)) best = { kind, obj, d };
    };
    for (const n of this.npcs) consider('npc', n, n.sprite.x, n.sprite.y);
    for (const c of this.chests) consider('chest', c, c.sprite.x, c.sprite.y);
    for (const p of this.portals) consider('portal', p, p.sprite.x, p.sprite.y);
    if (!best) return null;
    const b = best as { kind: string; obj: never; d: number };
    if (b.kind === 'npc') return { kind: 'npc', npc: b.obj as unknown as Npc };
    if (b.kind === 'chest') return { kind: 'chest', chest: b.obj as unknown as Chest };
    return { kind: 'portal', portal: b.obj as unknown as Portal };
  }

  // ---------- Диалоги / квесты / лут ----------

  private talkTo(npc: Npc): void {
    const id = npc.id;
    if (id === 'elder') {
      if (!this.quests.isCompleted('q1')) {
        this.dialogue.start(NPC_DIALOGUES.elder_first, () => this.finishQuest('q1'));
      } else if (!this.quests.isCompleted('q3')) {
        this.dialogue.start(NPC_DIALOGUES.elder_wait);
      } else if (!this.quests.isCompleted('q5')) {
        this.dialogue.start(this.quests.isCompleted('q4') ? NPC_DIALOGUES.elder_forest : NPC_DIALOGUES.elder_forest_open);
      } else if (!this.quests.isCompleted('q6')) {
        this.dialogue.start(this.quests.isCompleted('q5') && !this.quests.isCompleted('q6')
          ? NPC_DIALOGUES.elder_ruins_open : NPC_DIALOGUES.elder_ruins);
      } else {
        this.dialogue.start(NPC_DIALOGUES.elder_victory);
      }
    } else if (id === 'merchant') {
      if (!this.quests.isCompleted('q2')) {
        this.dialogue.start(NPC_DIALOGUES.merchant_first, () => this.finishQuest('q2'));
      } else {
        this.dialogue.start(NPC_DIALOGUES.merchant_idle);
      }
    } else if (id === 'villager') {
      this.dialogue.start(NPC_DIALOGUES.villager_idle);
    } else {
      this.dialogue.start(NPC_DIALOGUES.smith_idle);
    }
  }

  private openChest(chest: Chest): void {
    if (chest.opened) {
      this.showBanner('Сундук пуст.');
      return;
    }
    audio.effect('loot');
    chest.opened = true;
    this.openedChests.add(chest.id);
    chest.sprite.setTexture('chest-open');
    let lootText = 'Лут: ';
    if (chest.id === 'village-chest') {
      this.inv.addCrystals(1);
      this.inv.addCoins(20);
      lootText += '+1 кристалл, +20 монет';
      this.onQuestProgress('collect', 'crystal', 1);
    } else if (chest.id === 'forest-chest') {
      this.inv.hasAmulet = true;
      this.inv.addPotions(1);
      lootText += 'АМУЛЕТ ЛЕСА! +1 зелье';
      this.finishQuest('q5');
    } else if (chest.id === 'secret-chest') {
      this.inv.addCoins(50);
      this.inv.addPotions(1);
      lootText += '+50 монет, +1 зелье (секрет!)';
    } else if (chest.id === 'ruins-chest') {
      this.inv.upgradeSword();
      this.hp = this.inv.maxHp;
      lootText += 'Меч улучшен (+15 урона)! HP восстановлено';
    }
    this.showBanner(lootText);
    this.refreshHud();
  }

  private usePortal(portal: Portal): void {
    if (portal.lockKey && !this.quests.isUnlocked(portal.lockKey)) {
      this.dialogue.start([{ speaker: 'Портал', text: PORTAL_LOCKED[portal.lockKey] }]);
      return;
    }
    const spawn = portal.target === 'village' ? [WORLD_W / 2, WORLD_H / 2]
      : portal.target === 'forest' ? [120, WORLD_H / 2] : [120, WORLD_H / 2];
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.buildLocation(portal.target, spawn[0], spawn[1]);
      this.cameras.main.fadeIn(300, 0, 0, 0);
    });
  }

  private finishQuest(id: string): void {
    const reward = this.quests.complete(id);
    if (reward) this.applyReward(reward, this.quests.get(id)?.def.title ?? '');
  }

  private onQuestProgress(type: string, target: string, amount = 1): void {
    if (type === 'collect' && target === 'crystal' && this.quests.current()?.def.id === 'q3') {
      amount = Math.max(0, this.inv.crystals - (this.quests.current()?.progress ?? 0));
    }
    const reward = this.quests.addProgress(type, target, amount);
    if (reward) this.applyReward(reward, this.quests.current()?.def.title ?? 'Квест');
  }

  private applyReward(reward: QuestReward, title: string): void {
    audio.effect('quest');
    const parts: string[] = [];
    if (reward.coins) { this.inv.addCoins(reward.coins); parts.push(`+${reward.coins} монет`); }
    if (reward.potions) { this.inv.addPotions(reward.potions); parts.push(`+${reward.potions} зелья`); }
    if (reward.crystals) { this.inv.addCrystals(reward.crystals); parts.push(`+${reward.crystals} кристалла`); }
    if (reward.unlocks) parts.push(`открыт портал: ${reward.unlocks === 'forest' ? 'лес' : 'руины'}`);
    this.showBanner(`Квест выполнен: ${title}! ${parts.join(', ')}`);
    this.checkChapterCard();
    this.refreshHud();
  }

  private checkChapterCard(): void {
    const cur = this.quests.current();
    // Сундук мог быть открыт раньше: амулет уже в инвентаре — засчитать q5.
    if (cur?.def.id === 'q3' && this.inv.crystals >= 3) {
      this.finishQuest('q3');
      return;
    }
    if (cur && cur.def.id === 'q5' && this.inv.hasAmulet) {
      this.finishQuest('q5');
      return;
    }
    if (cur && cur.def.chapter > this.lastChapter) {
      this.lastChapter = cur.def.chapter;
      this.showChapterCard(cur.def.chapter);
    }
  }

  // ---------- Враги / босс ----------

  private damageEnemy(e: Enemy, dmg: number): void {
    if (e.dead) return;
    e.hp -= dmg;
    this.floatText(e.sprite.x, e.sprite.y - 24, `-${dmg}`, '#fde68a');
    this.burst(e.sprite.x, e.sprite.y, 6);
    e.sprite.setTintFill(0xffffff);
    this.time.delayedCall(60, () => e.sprite.clearTint());
    if (e.type === 'boss') {
      this.bossFill.setDisplaySize(Math.max(0, (414 * e.hp) / e.maxHp), 10);
      if (!e.summoned && e.hp <= e.maxHp / 2) {
        e.summoned = true;
        this.spawnEnemy('skeleton', e.sprite.x - 80, e.sprite.y + 40);
        this.spawnEnemy('skeleton', e.sprite.x + 80, e.sprite.y + 40);
        this.showBanner('Страж призывает скелетов!');
      }
    }
    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy): void {
    e.dead = true;
    this.inv.kills += 1;
    this.burst(e.sprite.x, e.sprite.y, 14);
    const leveled = this.inv.addXp(e.xp);
    if (leveled) {
      this.hp = Math.min(this.inv.maxHp, this.hp + 20);
      this.showBanner(`Уровень повышен! Теперь ${this.inv.level} (HP ${this.inv.maxHp})`);
    }
    // Дроп
    const coins = 1 + Math.floor(Math.random() * 4);
    this.inv.addCoins(coins);
    if (this.location === 'village' || Math.random() < 0.3) {
      this.inv.addCrystals(1);
      this.onQuestProgress('collect', 'crystal', 1);
    }
    if (Math.random() < 0.15) this.spawnPickup(e.sprite.x, e.sprite.y, 'item-heart', 'heart');
    if (Math.random() < 0.1) this.spawnPickup(e.sprite.x, e.sprite.y, 'item-potion', 'potion');
    if (this.location === 'forest') this.onQuestProgress('kill', 'forest', 1);

    if (e.type === 'boss') {
      this.bossDefeated();
    } else {
      e.sprite.destroy();
    }
    this.refreshHud();
  }

  private spawnPickup(x: number, y: number, tex: string, kind: string): void {
    const s = this.pickupGroup.create(x, y, tex) as Phaser.Physics.Arcade.Sprite;
    s.setScale(2).setDepth(4).setData('kind', kind);
    this.tweens.add({ targets: s, y: y - 8, duration: 500, yoyo: true, repeat: -1 });
  }

  private collectPickup(s: Phaser.Physics.Arcade.Sprite): void {
    const kind = s.getData('kind') as string;
    if (kind === 'heart') {
      this.hp = Math.min(this.inv.maxHp, this.hp + 20);
      this.showBanner('+20 HP');
    } else {
      this.inv.addPotions(1);
      this.showBanner('+1 зелье');
    }
    s.destroy();
    this.refreshHud();
  }

  private hurtPlayer(dmg: number, fromX: number, fromY: number): void {
    if (this.hurtCd > 0 || this.dialogue.active || this.paused) return;
    audio.effect('hurt');
    this.hp -= dmg;
    this.hurtCd = 600;
    this.cameras.main.shake(120, 0.004);
    this.player.setTintFill(0xff0000);
    this.time.delayedCall(120, () => this.player.clearTint());
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const ang = Math.atan2(this.player.y - fromY, this.player.x - fromX);
    body.setVelocity(Math.cos(ang) * 260, Math.sin(ang) * 260);
    this.floatText(this.player.x, this.player.y - 30, `-${dmg}`, '#fca5a5');
    if (this.hp <= 0) {
      this.hp = 0;
      this.playerDefeated();
    }
    this.refreshHud();
  }

  private playerDefeated(): void {
    this.dialogue.start([
      { speaker: 'Рассказчик', text: 'Герой пал... но горы не оставляют своих героев.' },
      { speaker: 'Рассказчик', text: 'Ты очнулся в деревне. Староста перевязал раны. Попробуй снова!' },
    ], () => {
      this.hp = this.inv.maxHp;
      this.buildLocation('village', WORLD_W / 2, WORLD_H / 2);
      this.refreshHud();
    });
  }

  private activateBoss(): void {
    if (this.bossActive || this.bossIntroDone) return;
    this.bossIntroDone = true;
    this.bossActive = true;
    this.bossBar.setVisible(true);
    this.dialogue.start(BOSS_INTRO);
  }

  private bossDefeated(): void {
    this.bossActive = false;
    this.bossBar?.setVisible(false);
    const boss = this.enemies.find((e) => e.type === 'boss');
    if (boss) boss.sprite.destroy();
    this.cameras.main.shake(400, 0.008);
    this.finishQuest('q6');
    this.dialogue.start(VICTORY_LINES, () => this.showVictory());
  }

  private showVictory(): void {
    if (this.victoryShown) return;
    this.victoryShown = true;
    const secs = Math.round((this.time.now - this.startTime) / 1000);
    const panel = this.add.container(0, 0).setDepth(1100).setScrollFactor(0);
    const bg = this.add.rectangle(this.scale.width / 2, this.scale.height / 2, 520, 340, 0x0f172a, 0.95)
      .setStrokeStyle(3, 0xfbbf24);
    const title = this.add.text(this.scale.width / 2, this.scale.height / 2 - 120, '🏆 ПОБЕДА!', {
      fontFamily: 'monospace', fontSize: '36px', color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0.5);
    const stats = this.add.text(this.scale.width / 2, this.scale.height / 2 - 40,
      `Уровень: ${this.inv.level}   Убийств: ${this.inv.kills}\nМонет: ${this.inv.coins}   Время: ${secs}с\nСпасибо за игру!`,
      { fontFamily: 'monospace', fontSize: '17px', color: '#e2e8f0', align: 'center' }).setOrigin(0.5);
    const mkBtn = (y: number, label: string, cb: () => void) => {
      const t = this.add.text(this.scale.width / 2, y, label, {
        fontFamily: 'monospace', fontSize: '19px', color: '#ffffff',
        backgroundColor: '#1e293b', padding: { x: 20, y: 10 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      t.on('pointerdown', cb);
      return t;
    };
    const b1 = mkBtn(this.scale.height / 2 + 60, '▶ Продолжить (свободная игра)', () => panel.destroy());
    const b2 = mkBtn(this.scale.height / 2 + 115, '▶ В главное меню', () => this.scene.start('Menu'));
    panel.add([bg, title, stats, b1, b2]);
    panel.list.forEach(child => (child as Phaser.GameObjects.Image).setScrollFactor(0));
  }

  // ---------- Эффекты / HUD ----------

  private floatText(x: number, y: number, text: string, color: string): void {
    const t = this.add.text(x, y, text, { fontFamily: 'monospace', fontSize: '15px', color, fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: t, y: y - 30, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  private burst(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const p = this.add.image(x, y, 'fx-particle').setScale(1.5).setDepth(25);
      const ang = Math.random() * Math.PI * 2;
      const dist = 20 + Math.random() * 40;
      this.tweens.add({
        targets: p, x: x + Math.cos(ang) * dist, y: y + Math.sin(ang) * dist,
        alpha: 0, duration: 350, onComplete: () => p.destroy(),
      });
    }
  }

  private showBanner(text: string): void {
    this.bannerText.setText(text);
    this.tweens.killTweensOf(this.bannerText);
    this.bannerText.setAlpha(0);
    this.tweens.add({
      targets: this.bannerText, alpha: 1, duration: 250, hold: 1400,
      yoyo: true, onComplete: () => this.bannerText.setAlpha(0),
    });
  }

  private showChapterCard(n: number): void {
    const ch = CHAPTERS.find((c) => c.n === n);
    if (!ch) return;
    this.showBanner(ch.title);
  }

  private refreshHud(): void {
    this.hpFill.setDisplaySize(Math.max(0, (176 * this.hp) / this.inv.maxHp), 10);
    const need = this.inv.level * 50;
    this.xpFill.setDisplaySize(Math.max(0, (176 * this.inv.xp) / need), 10);
    this.invText.setText(
      `Монеты ${this.inv.coins} | Зелья ${this.inv.potions}\nКристаллы ${this.inv.crystals} | Ур. ${this.inv.level}`,
    );
    this.questText.setText(`📜 ${this.quests.progressText()}`);
  }

  private saveProgress(): void {
    if (!this.player?.active || this.hp <= 0 || this.dialogue.active) return;
    writeSave({ version: 1, inventory: this.inv.serialize(), quests: this.quests.serialize(),
      opened: [...this.openedChests], location: this.location, hp: this.hp,
      x: this.player.x, y: this.player.y });
  }

  private togglePause(equipment = false): void {
    if (this.dialogue.active) return;
    this.paused = !this.paused;
    if (this.paused) { this.physics.world.pause(); this.player.setVelocity(0, 0); this.touch.setVisible(false); }
    if (this.paused) this.saveProgress();
    if (this.paused) {
      const panel = this.add.container(0, 0).setDepth(1200).setScrollFactor(0);
      const bg = this.add.rectangle(this.scale.width / 2, this.scale.height / 2, Math.min(520, this.scale.width - 40), Math.min(310, this.scale.height - 24), 0x0f172a, 0.95)
        .setStrokeStyle(3, 0x64748b);
      const title = this.add.text(this.scale.width / 2, this.scale.height / 2 - 90, equipment ? 'Снаряжение' : 'Пауза', {
        fontFamily: 'monospace', fontSize: '28px', color: '#ffffff',
      }).setOrigin(0.5);
      const mkBtn = (y: number, label: string, cb: () => void) => {
        const t = this.add.text(this.scale.width / 2, y, label, {
          fontFamily: 'monospace', fontSize: '18px', color: '#ffffff',
          backgroundColor: '#1e293b', padding: { x: 20, y: 10 },
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        t.on('pointerdown', cb);
        return t;
      };
      if (equipment) {
        const details = this.add.text(this.scale.width / 2, this.scale.height / 2 - 22,
          `Меч: ${this.inv.swordDamage} урона | Уровень ${this.inv.level}\nЗдоровье: ${Math.ceil(this.hp)}/${this.inv.maxHp} | Зелья: ${this.inv.potions}\nМонеты: ${this.inv.coins} | Кристаллы: ${this.inv.crystals}\nАмулет леса: ${this.inv.hasAmulet ? 'надет' : 'не найден'}`,
          { fontFamily: 'monospace', fontSize: '16px', color: '#fde68a', align: 'center' }).setOrigin(0.5).setScrollFactor(0);
        panel.add(details);
      }
      const b1 = mkBtn(this.scale.height / 2 + (equipment ? 60 : -20), '▶ Продолжить', () => this.togglePause());
      const b2 = mkBtn(this.scale.height / 2 + (equipment ? 105 : 40), '▶ В главное меню', () => this.scene.start('Menu'));
      panel.add([bg, title, b1, b2]);
      panel.sendToBack(bg);
      panel.list.forEach(child => (child as Phaser.GameObjects.Image).setScrollFactor(0));
      this.pauseContainer = panel;
    } else {
      this.pauseContainer?.destroy();
      this.pauseContainer = null;
    }
  }

  // ---------- Цикл ----------

  update(_time: number, delta: number): void {
    const frozen = this.dialogue.active || this.paused;
    this.touch.setVisible(!frozen);
    if (frozen) this.player.anims.pause(); else this.player.anims.resume();
    for (const enemy of this.enemies) if (!enemy.dead) { if (frozen) enemy.sprite.anims.pause(); else enemy.sprite.anims.resume(); }
    if (frozen) {
      this.physics.world.pause();
      this.player.setVelocity(0, 0);
      this.tweens.pauseAll();
      if (this.touch.actionPressed && this.dialogue.active) this.dialogue.advance();
      this.touch.consume();
      return;
    }
    this.tweens.resumeAll();
    const dt = delta / 1000;
    this.attackCd = Math.max(0, this.attackCd - delta);
    this.dashCd = Math.max(0, this.dashCd - delta);
    this.hurtCd = Math.max(0, this.hurtCd - delta);

    // Подсказка взаимодействия
    if (!this.dialogue.active && !this.paused) {
      const near = this.nearestInteractable();
      if (near) {
        const label = near.kind === 'npc' ? `E: ${near.npc.name}`
          : near.kind === 'chest' ? (near.chest.opened ? 'Сундук пуст' : 'E: Открыть сундук')
          : `E: Портал → ${near.portal.target}`;
        this.promptText.setText(label).setVisible(true);
      } else {
        this.promptText.setVisible(false);
      }
    } else {
      this.promptText.setVisible(false);
    }

    if (this.dialogue.active || this.paused) {
      this.physics.world.pause();
      if (this.touch.actionPressed && this.dialogue.active) {
        this.dialogue.advance();
      }
      this.touch.consume();
      return;
    }

    this.physics.world.resume();

    // Движение игрока
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    let vx = 0;
    let vy = 0;
    const kb = this.input.keyboard!;
    if (kb.addKey('A').isDown || this.cursorsLeft()) vx -= 1;
    if (kb.addKey('D').isDown || this.cursorsRight()) vx += 1;
    if (kb.addKey('W').isDown || this.cursorsUp()) vy -= 1;
    if (kb.addKey('S').isDown || this.cursorsDown()) vy += 1;
    if (this.touch.vector.lengthSq() > 0.01) {
      vx = this.touch.vector.x;
      vy = this.touch.vector.y;
    }
    const len = Math.hypot(vx, vy);
    if (this.dashTime > 0) {
      this.dashTime -= delta;
    } else if (len > 0) {
      const speed = 220;
      body.setVelocity((vx / len) * speed, (vy / len) * speed);
      this.facing.set(vx / len, vy / len);
      this.facingKey = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : (vy < 0 ? 'up' : 'down');
      this.player.play(`hero-${this.facingKey}`, true);
    } else {
      body.setVelocity(0, 0);
      this.player.stop();
      this.player.setTexture(`hero-${this.facingKey}-0`);
    }

    if (this.touch.attackPressed) this.tryAttack();
    if (this.touch.dashPressed) this.tryDash();
    if (this.touch.actionPressed) this.tryInteract();
    if (this.touch.potionPressed) this.usePotion();
    this.touch.consume();

    // Активация босса по близости
    if (this.location === 'ruins' && !this.bossIntroDone) {
      const boss = this.enemies.find((e) => e.type === 'boss' && !e.dead);
      if (boss && Phaser.Math.Distance.Between(this.player.x, this.player.y, boss.sprite.x, boss.sprite.y) < 260) {
        this.activateBoss();
      }
    }

    // ИИ врагов
    for (const e of this.enemies) {
      if (e.dead) continue;
      const eb = e.sprite.body as Phaser.Physics.Arcade.Body;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
      const dormant = e.type === 'boss' && !this.bossActive;
      if (dormant) {
        eb.setVelocity(0, 0);
        continue;
      }
      e.attackCd = Math.max(0, e.attackCd - delta);
      const aggro = e.type === 'boss' ? 9999 : 200;
      if (dist < aggro) {
        const ang = Math.atan2(this.player.y - e.sprite.y, this.player.x - e.sprite.x);
        // Босс: рывок
        if (e.type === 'boss') {
          e.chargeCd = (e.chargeCd ?? 4000) - delta;
          if ((e.chargeTime ?? 0) > 0) {
            e.chargeTime! -= delta;
            if (dist < 70 && e.attackCd <= 0) {
              e.attackCd = 900;
              this.hurtPlayer(e.dmg, e.sprite.x, e.sprite.y);
            }
            continue;
          }
          if ((e.windupTime ?? 0) > 0) {
            e.windupTime! -= delta;
            eb.setVelocity(0, 0);
            if (e.windupTime! <= 0) {
              e.sprite.clearTint();
              e.chargeTime = 380;
              eb.setVelocity(Math.cos(ang) * 380, Math.sin(ang) * 380);
            }
            continue;
          }
          if (e.chargeCd <= 0 && dist > 120 && dist < 420) {
            e.chargeCd = 5000;
            e.windupTime = 500;
            eb.setVelocity(0, 0);
            e.sprite.setTintFill(0xffaa00);
            continue;
          }
        }
        eb.setVelocity(Math.cos(ang) * e.speed, Math.sin(ang) * e.speed);
        if (dist < (e.type === 'boss' ? 70 : 40) && e.attackCd <= 0) {
          e.attackCd = 900;
          this.hurtPlayer(e.dmg, e.sprite.x, e.sprite.y);
          this.tweens.add({ targets: e.sprite, scale: 3.3, duration: 90, yoyo: true });
        }
      } else {
        // Блуждание
        e.wanderTimer -= delta;
        if (e.wanderTimer <= 0) {
          e.wanderTimer = 1500 + Math.random() * 1500;
          e.wanderDir = Math.random() * Math.PI * 2;
        }
        eb.setVelocity(Math.cos(e.wanderDir) * e.speed * 0.3, Math.sin(e.wanderDir) * e.speed * 0.3);
      }
    }
    void dt;
  }

  private cursorsLeft(): boolean { return this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT).isDown; }
  private cursorsRight(): boolean { return this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT).isDown; }
  private cursorsUp(): boolean { return this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.UP).isDown; }
  private cursorsDown(): boolean { return this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN).isDown; }
}
