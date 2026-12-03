/**
 * Генератор полноценных пиксель-арт текстур в PNG.
 * Чистый Node.js (без зависимостей): собственный PNG-энкодер (zlib + CRC32).
 * Выход: public/assets/*.png
 *
 * Запуск: npm run assets
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
mkdirSync(OUT, { recursive: true });

// ---------- PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** pixels: Uint8Array RGBA, w*h*4 */
function encodePNG(w, h, pixels) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0; // filter: none
    Buffer.from(pixels.buffer, y * w * 4, w * 4).copy(raw, y * (1 + w * 4) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRgba(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/** Рисуем спрайт из строковой карты + палитры. '.' = прозрачно. */
function fromMap(rows, palette) {
  const h = rows.length;
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`Строка ${i} карты имеет длину ${r.length}, ожидалось ${w}: "${r}"`);
  });
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === '.' || ch === ' ') continue;
      const c = palette[ch];
      if (!c) throw new Error(`Нет цвета для символа '${ch}'`);
      const [r, g, b, a] = hexToRgba(c);
      const i = (y * w + x) * 4;
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
    }
  }
  return { w, h, px };
}

/** Детерминированный ГПСЧ для стабильных тайлов. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Процедурный тайл 16x16: база + крапинки + опциональная рамка. */
function makeTile(base, speck, seed, opts = {}) {
  const w = 16, h = 16;
  const px = new Uint8Array(w * h * 4);
  const [br, bg, bb] = hexToRgba(base);
  const [sr, sg, sb] = hexToRgba(speck);
  const rand = rng(seed);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const useSpeck = rand() < (opts.density ?? 0.18);
      px[i] = useSpeck ? sr : br;
      px[i + 1] = useSpeck ? sg : bg;
      px[i + 2] = useSpeck ? sb : bb;
      px[i + 3] = 255;
    }
  }
  if (opts.border) {
    const [er, eg, eb] = hexToRgba(opts.border);
    for (let x = 0; x < w; x++) {
      for (const y of [0, 1, h - 2, h - 1]) {
        const i = (y * w + x) * 4;
        px[i] = er; px[i + 1] = eg; px[i + 2] = eb;
      }
    }
    for (let y = 0; y < h; y++) {
      for (const x of [0, 1, w - 2, w - 1]) {
        const i = (y * w + x) * 4;
        px[i] = er; px[i + 1] = eg; px[i + 2] = eb;
      }
    }
  }
  if (opts.waves) {
    // Волны воды: светлые горизонтальные штрихи.
    const [wr, wg, wb] = hexToRgba('#7dd3fc');
    const off = opts.waves;
    for (const [wy, wx] of [[4, 2 + off], [11, 8 - off]]) {
      for (let k = 0; k < 5; k++) {
        const i = (wy * w + wx + k) * 4;
        px[i] = wr; px[i + 1] = wg; px[i + 2] = wb;
      }
    }
  }
  return { w, h, px };
}

function save(name, img) {
  writeFileSync(join(OUT, `${name}.png`), encodePNG(img.w, img.h, img.px));
  console.log(`  ✓ ${name}.png (${img.w}x${img.h})`);
}

// ---------- Тайлы ----------
console.log('Тайлы:');
save('tile-grass', makeTile('#3f9e4d', '#2f7d3a', 11));
save('tile-grass-2', makeTile('#43a551', '#357f3f', 12));
save('tile-darkgrass', makeTile('#1f4d2e', '#173d24', 13));
save('tile-dirt', makeTile('#8a5a2b', '#6e451f', 14));
save('tile-path', makeTile('#c2a06b', '#a98850', 15));
save('tile-sand', makeTile('#e7d08a', '#cdb36a', 16));
save('tile-stone', makeTile('#6b7280', '#4b5563', 17, { border: '#374151' }));
save('tile-ruins', makeTile('#78716c', '#57534e', 18, { border: '#44403c' }));
save('tile-wall', makeTile('#9ca3af', '#6b7280', 19, { border: '#4b5563' }));
save('tile-wood', makeTile('#a16207', '#713f12', 20));
save('tile-water-0', makeTile('#1d4ed8', '#1e40af', 21, { waves: 0 }));
save('tile-water-1', makeTile('#1d4ed8', '#1e40af', 21, { waves: 2 }));
save('tile-lava', makeTile('#7c2d12', '#ea580c', 22));

// ---------- Базовая карта персонажа 16x16 ----------
const HERO_BASE = [
  '................',
  '.....KKKKKK.....',
  '....KHHHHHHK....',
  '....KSSSSSSK....',
  '....KSESSSEK....',
  '....KSSSSSSK....',
  '.....KSSSSK.....',
  '....KBBBBBBK....',
  '...KBBBBBBBBK...',
  '...KBBBBBBBBK...',
  '...KBBK..KBBK...',
  '....KKK..KKK....',
  '....KPPK.KPPK...',
  '....KPPK.KPPK...',
  '....KKKK.KKKK...',
  '................',
];
// Кадр 1: ноги в шаге (сдвиг)
const HERO_STEP = [
  '................',
  '.....KKKKKK.....',
  '....KHHHHHHK....',
  '....KSSSSSSK....',
  '....KSESSSEK....',
  '....KSSSSSSK....',
  '.....KSSSSK.....',
  '....KBBBBBBK....',
  '...KBBBBBBBBK...',
  '...KBBBBBBBBK...',
  '...KBBK..KBBK...',
  '....KKK..KKK....',
  '...KPPK..KPPK...',
  '...KPPK...KPPK..',
  '...KKKK....KKKK.',
  '................',
];
// Вид сверху (спина): лицо закрыто волосами
const HERO_UP = HERO_BASE.map((r, i) => (i === 4 ? '....KHHHHHHK....' : r));
const HERO_UP_STEP = HERO_STEP.map((r, i) => (i === 4 ? '....KHHHHHHK....' : r));
// Вид сбоку: один глаз
const HERO_SIDE = HERO_BASE.map((r, i) => (i === 4 ? '....KSESSSSK....' : r));
const HERO_SIDE_STEP = HERO_STEP.map((r, i) => (i === 4 ? '....KSESSSSK....' : r));

function heroPalette(hair, body, pants) {
  return {
    K: '#1a1a2e', H: hair, S: '#fcd9b8', E: '#111827',
    B: body, P: pants,
  };
}

console.log('Герой:');
const heroPal = heroPalette('#5b3a1a', '#1e3a8a', '#374151');
save('hero-down-0', fromMap(HERO_BASE, heroPal));
save('hero-down-1', fromMap(HERO_STEP, heroPal));
save('hero-up-0', fromMap(HERO_UP, heroPal));
save('hero-up-1', fromMap(HERO_UP_STEP, heroPal));
save('hero-left-0', fromMap(HERO_SIDE, heroPal));
save('hero-left-1', fromMap(HERO_SIDE_STEP, heroPal));
save('hero-right-0', fromMap(HERO_SIDE, heroPal));
save('hero-right-1', fromMap(HERO_SIDE_STEP, heroPal));

console.log('NPC:');
save('npc-elder-0', fromMap(HERO_BASE, { K: '#1a1a2e', H: '#e5e7eb', S: '#fcd9b8', E: '#111827', B: '#6d28d9', P: '#4c1d95' }));
save('npc-elder-1', fromMap(HERO_STEP, { K: '#1a1a2e', H: '#e5e7eb', S: '#fcd9b8', E: '#111827', B: '#6d28d9', P: '#4c1d95' }));
save('npc-merchant-0', fromMap(HERO_BASE, { K: '#1a1a2e', H: '#111827', S: '#e8b88a', E: '#111827', B: '#15803d', P: '#713f12' }));
save('npc-merchant-1', fromMap(HERO_STEP, { K: '#1a1a2e', H: '#111827', S: '#e8b88a', E: '#111827', B: '#15803d', P: '#713f12' }));
save('npc-villager-0', fromMap(HERO_BASE, { K: '#1a1a2e', H: '#92400e', S: '#fcd9b8', E: '#111827', B: '#b45309', P: '#57534e' }));
save('npc-villager-1', fromMap(HERO_STEP, { K: '#1a1a2e', H: '#92400e', S: '#fcd9b8', E: '#111827', B: '#b45309', P: '#57534e' }));
save('npc-smith-0', fromMap(HERO_BASE, { K: '#1a1a2e', H: '#374151', S: '#e8b88a', E: '#111827', B: '#78716c', P: '#44403c' }));
save('npc-smith-1', fromMap(HERO_STEP, { K: '#1a1a2e', H: '#374151', S: '#e8b88a', E: '#111827', B: '#78716c', P: '#44403c' }));

// ---------- Монстры (5 видов x 2 кадра) ----------
const SLIME = [
  '................',
  '................',
  '.....KKKKKK.....',
  '...KKGGGGGGKK...',
  '..KGGGGGGGGGGK..',
  '..KGEGGGGGEGGK..',
  '..KGGGGGGGGGGK..',
  '..KGGGGGGGGGGK..',
  '..KGGGGGGGGGGK..',
  '...KKKKKKKKKK...',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];
const SLIME_SQ = [
  '................',
  '................',
  '................',
  '................',
  '....KKKKKKKK....',
  '..KKGGGGGGGGKK..',
  '..KGEGGGGGEGGK..',
  '..KGGGGGGGGGGK..',
  '..KGGGGGGGGGGK..',
  '..KGGGGGGGGGGK..',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
  '................',
  '................',
];
console.log('Монстры:');
save('monster-slime-0', fromMap(SLIME, { K: '#14532d', G: '#22c55e', E: '#052e16' }));
save('monster-slime-1', fromMap(SLIME_SQ, { K: '#14532d', G: '#22c55e', E: '#052e16' }));

const GOBLIN = [
  '................',
  '...KK......KK...',
  '...KGGK..KGGK...',
  '....KGGGGGGK....',
  '....KGEGGGEK....',
  '....KGGGGGGK....',
  '.....KGGGGK.....',
  '....KBBBBBBK....',
  '...KBBBBBBBBK...',
  '...KBBK..KBBK...',
  '....KKK..KKK....',
  '....KPPK.KPPK...',
  '....KPPK.KPPK...',
  '....KKKK.KKKK...',
  '................',
  '................',
];
const GOBLIN_ATK = GOBLIN.map((r, i) => (i === 8 ? '...KBBBBBBBBKKKK' : r));
save('monster-goblin-0', fromMap(GOBLIN, { K: '#1a2e1a', G: '#84cc16', E: '#dc2626', B: '#713f12', P: '#44403c' }));
save('monster-goblin-1', fromMap(GOBLIN_ATK, { K: '#1a2e1a', G: '#84cc16', E: '#dc2626', B: '#713f12', P: '#44403c' }));

const SKELETON = [
  '................',
  '.....KKKKKK.....',
  '....KWWWWWWK....',
  '....KWKWWKWK....',
  '....KWWWWWWK....',
  '.....KWKKWK.....',
  '....KWWWWWWK....',
  '...KWWK..KWWK...',
  '...KWWK..KWWK...',
  '...KWWK..KWWK...',
  '....KKK..KKK....',
  '....KWWK.KWWK...',
  '....KWWK.KWWK...',
  '....KKKK.KKKK...',
  '................',
  '................',
];
const SKELETON_ATK = SKELETON.map((r, i) => (i === 7 ? '...KWWK..KWWKKKK' : r));
save('monster-skeleton-0', fromMap(SKELETON, { K: '#292524', W: '#e7e5e4' }));
save('monster-skeleton-1', fromMap(SKELETON_ATK, { K: '#292524', W: '#e7e5e4' }));

const BAT = [
  '................',
  '................',
  '................',
  '..KK........KK..',
  '..KPPK....KPPK..',
  '...KPPK..KPPK...',
  '....KPPPPPPK....',
  '.....KPEEPPK....',
  '.....KPPPPPPK...',
  '......KPPPPK....',
  '.......KPPK.....',
  '........KK......',
  '................',
  '................',
  '................',
  '................',
];
const BAT_FLY = [
  '................',
  '................',
  '.KK..........KK.',
  '.KPPK......KPPK.',
  '..KPPK....KPPK..',
  '...KPPK..KPPK...',
  '....KPPPPPPK....',
  '.....KPEEPPK....',
  '.....KPPPPPPK...',
  '......KPPPPK....',
  '.......KPPK.....',
  '........KK......',
  '................',
  '................',
  '................',
  '................',
];
save('monster-bat-0', fromMap(BAT, { K: '#1e1b4b', P: '#6d28d9', E: '#facc15' }));
save('monster-bat-1', fromMap(BAT_FLY, { K: '#1e1b4b', P: '#6d28d9', E: '#facc15' }));

const SPIDER = [
  '................',
  '................',
  '................',
  '................',
  '..K..........K..',
  '...K..KKKK..K...',
  '....KKRKKRKK....',
  '...KKRRRRRRKK...',
  '...KKRERER RKK..'.replace(' ', 'R'),
  '...KKRRRRRRKK...',
  '....KKRKKRKK....',
  '...K..KKKK..K...',
  '..K..........K..',
  '................',
  '................',
  '................',
];
const SPIDER_MOVE = SPIDER.map((r, i) => (i === 4 ? '.K............K.' : r));
save('monster-spider-0', fromMap(SPIDER, { K: '#111827', R: '#7f1d1d', E: '#ef4444' }));
save('monster-spider-1', fromMap(SPIDER_MOVE, { K: '#111827', R: '#7f1d1d', E: '#ef4444' }));

// ---------- Босс 32x32 (Древний Страж) ----------
function bossFrame(armUp) {
  const w = 32, h = 32;
  const px = new Uint8Array(w * h * 4);
  const set = (x, y, hex) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const [r, g, b] = hexToRgba(hex);
    const i = (y * w + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
  };
  const rect = (x0, y0, x1, y1, hex) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, hex);
  };
  // Тело-голем
  rect(8, 10, 23, 26, '#57534e'); // торс
  rect(10, 2, 21, 10, '#78716c'); // голова
  rect(12, 5, 14, 7, '#ef4444'); // глаз левый
  rect(17, 5, 19, 7, '#ef4444'); // глаз правый
  rect(13, 8, 18, 9, '#292524'); // рот
  rect(10, 12, 21, 14, '#f59e0b'); // ядро
  rect(12, 27, 15, 31, '#44403c'); // ноги
  rect(16, 27, 19, 31, '#44403c');
  if (armUp) {
    rect(2, 2, 7, 12, '#57534e'); // рука поднята
    rect(1, 0, 8, 3, '#78716c');
  } else {
    rect(2, 14, 7, 24, '#57534e'); // рука опущена
    rect(1, 24, 8, 27, '#78716c');
  }
  rect(24, 14, 29, 24, '#57534e'); // правая рука
  rect(23, 24, 30, 27, '#78716c');
  // Контур
  rect(8, 10, 23, 10, '#292524');
  rect(8, 26, 23, 26, '#292524');
  return { w, h, px };
}
console.log('Босс:');
save('boss-0', bossFrame(false));
save('boss-1', bossFrame(true));

// ---------- Предметы и пропсы ----------
const CHEST = [
  '............................',
  '............................',
  '....KKKKKKKKKKKKKKKKKKKK....',
  '...KWWWWWWWWWWWWWWWWWWWWK...',
  '...KWKWWWWWWWWWWWWWWWWKWK...',
  '...KWWWWWWWWWWWWWWWWWWWWK...',
  '...KKKKKKKKKKKKKKKKKKKKKK...',
  '...KBBBBBBBBBBBBBBBBBBBBK...',
  '...KBBKBBBBBBBBBBBBBBKBBK...',
  '...KBBBBBBKKKKKKBBBBBBBK....',
  '...KBBBBBBKYGGGGYKBBBBBK....',
  '...KBBBBBBKYGGGGYKBBBBBK....',
  '...KBBBBBBKKKKKKBBBBBBBK....',
  '...KBBBBBBBBBBBBBBBBBBBBK...',
  '...KKKKKKKKKKKKKKKKKKKKKK...',
  '............................',
];
const CHEST_OPEN = CHEST.map((r, i) => (i === 3 ? '...K..............KKKKKKK...' : i === 4 ? '...K..GGGGGGGGKWWWWWWWWWK...' : r));
console.log('Предметы:');
save('chest-closed', fromMap(CHEST, { K: '#451a03', W: '#92400e', B: '#b45309', Y: '#fbbf24', G: '#fde68a' }));
save('chest-open', fromMap(CHEST_OPEN, { K: '#451a03', W: '#92400e', B: '#b45309', Y: '#fbbf24', G: '#fde68a' }));

const POTION = [
  '................',
  '................',
  '.......KK.......',
  '.......KPPK.....',
  '......KPPPPK....',
  '.....KPPPPPPK...',
  '.....KPRRRPPK...',
  '.....KPRRRPPK...',
  '.....KPRRRPPK...',
  '......KPPPPK....',
  '.......KKKK.....',
  '................',
  '................',
  '................',
  '................',
  '................',
];
save('item-potion', fromMap(POTION, { K: '#1e1b4b', P: '#e2e8f0', R: '#dc2626' }));

const HEART = [
  '................',
  '................',
  '..KK......KK....',
  '.KRRK....KRRK...',
  'KRRRRK..KRRRRK..',
  'KRRRRRRRRRRRRK..',
  'KRRRRRRRRRRRRK..',
  '.KRRRRRRRRRRK...',
  '..KRRRRRRRRK....',
  '...KRRRRRRK.....',
  '....KRRRRK......',
  '.....KRRK.......',
  '......KK........',
  '................',
  '................',
  '................',
];
save('item-heart', fromMap(HEART, { K: '#7f1d1d', R: '#ef4444' }));

const COIN = [
  '................',
  '................',
  '.....KKKKKK.....',
  '...KKYYYYYYKK...',
  '..KYGGGGGGGGYK..',
  '..KYGYYYYYYGYK..',
  '..KYGYKKKKKYGK..',
  '..KYGYKYYYKGYK..',
  '..KYGYKYYYKGYK..',
  '..KYGYKKKKKYGK..',
  '..KYGYYYYYYGYK..',
  '..KYGGGGGGGGYK..',
  '...KKYYYYYYKK...',
  '.....KKKKKK.....',
  '................',
  '................',
];
save('item-coin', fromMap(COIN, { K: '#92400e', Y: '#fbbf24', G: '#fde68a' }));

const CRYSTAL = [
  '................',
  '................',
  '.......KK.......',
  '......KCCK......',
  '......KCCK......',
  '.....KCCCCK.....',
  '.....KCCCCK.....',
  '....KCCCCCCK....',
  '....KCCCCCCK....',
  '....KCCCCCCK....',
  '.....KCCCCK.....',
  '......KKKK......',
  '................',
  '................',
  '................',
  '................',
];
save('item-crystal', fromMap(CRYSTAL, { K: '#164e63', C: '#22d3ee' }));

const SWORD = [
  '................',
  '................',
  '.............KK.',
  '............KSSK',
  '...........KSSK.',
  '..........KSSK..',
  '.........KSSK...',
  '........KSSK....',
  '.......KSSK.....',
  '......KSSK......',
  '.....KKKKK......',
  '....KGGGGGK.....',
  '....KGGGGGK.....',
  '.....KKKKK......',
  '................',
  '................',
];
save('item-sword', fromMap(SWORD, { K: '#334155', S: '#e2e8f0', G: '#92400e' }));

const AMULET = [
  '................',
  '................',
  '.....KKKKKK.....',
  '....KGGGGGGK....',
  '....KGK..KGK....',
  '.....KGGGGK.....',
  '......KAAK......',
  '.....KAAAAK.....',
  '.....KAAAAK.....',
  '......KAAK......',
  '.......KK.......',
  '................',
  '................',
  '................',
  '................',
  '................',
];
save('item-amulet', fromMap(AMULET, { K: '#713f12', G: '#fbbf24', A: '#22d3ee' }));

const POT = [
  '................',
  '................',
  '................',
  '.....KKKKKK.....',
  '....KOOOOOOK....',
  '....KOOOOOOK....',
  '....KOOOOOOK....',
  '...KOOOOOOOOOK..',
  '...KOOOOOOOOOK..',
  '...KOOOOOOOOOK..',
  '....KOOOOOOK....',
  '.....KKKKKK.....',
  '................',
  '................',
  '................',
  '................',
];
save('prop-pot', fromMap(POT, { K: '#7c2d12', O: '#c2410c' }));

const TREE = [
  '.......KK.......',
  '.....KKGGKK.....',
  '....KGGGGGGK....',
  '...KGGGGGGGGK...',
  '..KGGGGGGGGGGK..',
  '..KGKGGGGGGKGK..',
  '..KGGGGGGGGGGK..',
  '...KGGGGGGGGK...',
  '....KGGGGGGK....',
  '.....KKGGKK.....',
  '.......KTTK.....',
  '.......KTTK.....',
  '......KTTTTK....',
  '......KKKKKK....',
  '................',
  '................',
];
save('prop-tree', fromMap(TREE, { K: '#14532d', G: '#15803d', T: '#713f12' }));

const TORCH = [
  '................',
  '.......KK.......',
  '......KYYK......',
  '......KYOK......',
  '......KYOK......',
  '.......KK.......',
  '......KTTK......',
  '......KTTK......',
  '......KTTK......',
  '......KTTK......',
  '.....KKKKKK.....',
  '................',
  '................',
  '................',
  '................',
  '................',
];
save('prop-torch', fromMap(TORCH, { K: '#451a03', Y: '#fbbf24', O: '#f97316', T: '#92400e' }));

const PORTAL = [
  '...KKKKKKKKKK...',
  '..KPPPPPPPPPPK..',
  '.KPPPPPPPPPPPPK.',
  '.KPPPPPPPPPPPPK.',
  'KPPPPPPPPPPPPPPK',
  'KPPPPPPPPPPPPPPK',
  'KPPPPPPPPPPPPPPK',
  'KPPPPPPPPPPPPPPK',
  'KPPPPPPPPPPPPPPK',
  'KPPPPPPPPPPPPPPK',
  '.KPPPPPPPPPPPPK.',
  '.KPPPPPPPPPPPPK.',
  '..KPPPPPPPPPPK..',
  '...KKKKKKKKKK...',
  '................',
  '................',
];
save('prop-portal', fromMap(PORTAL, { K: '#4c1d95', P: '#8b5cf6' }));

const SLASH = [
  '................',
  '................',
  '..........KK....',
  '........KKSSK...',
  '......KKSSSK....',
  '....KKSSSK......',
  '..KKSSSK........',
  '.KSSSK..........',
  '.KSSK...........',
  '..KK............',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];
save('fx-slash', fromMap(SLASH, { K: '#64748b', S: '#ffffff' }));

const PARTICLE = [
  '................',
  '................',
  '.......KK.......',
  '......KWWK......',
  '......KWWK......',
  '.......KK.......',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];
save('fx-particle', fromMap(PARTICLE, { K: '#fbbf24', W: '#fef3c7' }));

const SIGN = [
  '................',
  '................',
  '..KKKKKKKKKKKK..',
  '.KWWWWWWWWWWWWK.',
  '.KWKKKKKKKKKKWK.',
  '.KWKWWWWWWWWKWK.',
  '.KWKKKKKKKKKKWK.',
  '.KWWWWWWWWWWWWK.',
  '..KKKKKKKKKKKK..',
  '.......KTTK.....',
  '.......KTTK.....',
  '......KTTTTK....',
  '......KKKKKK....',
  '................',
  '................',
  '................',
];
save('prop-sign', fromMap(SIGN, { K: '#451a03', W: '#d6a35c', T: '#92400e' }));

const HOUSE = [
  '..KKKKKKKKKKKKKK..',
  '.KRRRRRRRRRRRRRRK.',
  '.KRRRRRRRRRRRRRRK.',
  'KRRRRRRRRRRRRRRRRK',
  'KRRRRRRRRRRRRRRRRK',
  'KKKKKKKKKKKKKKKKKK',
  'KWWWWWWWWWWWWWWWWK',
  'KWKKKKKKKKKKKKKKWK',
  'KWKWWWWWWWWWWWWKWK',
  'KWKWWWWWWWWWWWWKWK',
  'KWKWWWWWWWWWWWWKWK',
  'KWKKKKKKKKKKKKKKWK',
  'KWKWWWWWWWWWWWWKWK',
  'KWKWWWWWWWWWWWWKWK',
  'KWWWWWWWWWWWWWWWWK',
  'KKKKKKKKKKKKKKKKKK',
];
save('prop-house', fromMap(HOUSE, { K: '#451a03', R: '#dc2626', W: '#f5deb3' }));

console.log(`\nГотово: текстуры сохранены в ${OUT}`);
