import Phaser from 'phaser';

/** Seeded decorative layer. Never creates blockers on quest routes. */
export function decorate(scene: Phaser.Scene, region: string, random: () => number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(1);
  const ellipse = (x: number, y: number, w: number, h: number, color: number, alpha = 1) => {
    g.fillStyle(color, alpha); g.fillEllipse(x, y, w, h);
  };
  const rect = (x: number, y: number, w: number, h: number, color: number) => {
    g.fillStyle(color); g.fillRect(x, y, w, h);
  };
  // Feathered winding secondary paths, underneath scattered vegetation.
  for (let x = 80; x < 1200; x += 8) {
    const y = 680 + Math.sin(x / 150) * 60;
    ellipse(x, y, 66, 44, region === 'ruins' ? 0x77736b : 0x9c8755, 0.18);
    ellipse(x, y, 48, 28, region === 'ruins' ? 0x8a8272 : 0xc2ac73, 0.32);
  }
  for (let i = 0; i < (region === 'forest' ? 240 : 150); i++) {
    const x = 70 + random() * 1140, y = 80 + random() * 800;
    // Leave crossroads, entrances, NPCs and arena unobscured.
    if (Math.abs(y - 480) < 85 || Math.abs(x - 640) < 100 || (region === 'ruins' && y < 500 && x > 350 && x < 930)) continue;
    const kind = i % 5;
    ellipse(x + 8, y + 12, 52, 18, 0x071713, 0.25);
    if (kind === 0 && region !== 'ruins') {
      rect(x - 6, y - 20, 12, 42, 0x68412c);
      rect(x - 2, y - 20, 4, 42, 0x9b6940);
      ellipse(x, y - 28, 68, 58, 0x163d2b);
      ellipse(x - 9, y - 40, 47, 44, region === 'forest' ? 0x24573a : 0x367d43);
      ellipse(x + 12, y - 25, 43, 36, 0x3b8a48);
      rect(x - 20, y - 47, 7, 4, 0x68a851);
    } else if (kind === 1) {
      ellipse(x, y, 36, 25, region === 'ruins' ? 0x565e65 : 0x285b35);
      ellipse(x - 6, y - 5, 23, 18, region === 'ruins' ? 0x929b9f : 0x538b42);
      rect(x - 9, y - 10, 9, 3, 0xa7ad8e);
    } else if (kind === 2 && region === 'village') {
      rect(x - 19, y - 4, 38, 18, 0x60442f);
      for (let f = 0; f < 5; f++) {
        rect(x - 15 + f * 7, y - 8, 2, 15, 0x438447);
        ellipse(x - 14 + f * 7, y - 9, 7, 7, f % 2 ? 0xf0bb65 : 0xd96b9c);
      }
    } else if (kind === 3) {
      for (let t = 0; t < 5; t++) rect(x - 12 + t * 6, y - random() * 12, 2, 15, region === 'ruins' ? 0x74775b : 0x4d813b);
    } else {
      rect(x - 12, y - 6, 24, 15, 0x667078);
      rect(x - 9, y - 11, 18, 8, 0x9da29d);
      rect(x + 2, y - 8, 3, 9, 0x50565c);
    }
  }
  if (region === 'village') {
    // Well with stone rim, water, roof and timber supports.
    ellipse(835, 710, 78, 30, 0x111c20, 0.3);
    ellipse(825, 693, 62, 40, 0x929995);
    ellipse(825, 687, 42, 24, 0x294b60);
    rect(796, 646, 6, 55, 0x815332); rect(848, 646, 6, 55, 0x815332);
    g.fillStyle(0xa55338); g.fillTriangle(785, 650, 825, 618, 865, 650);
    for (const y of [300, 795]) for (let x = 340; x < 540; x += 22) {
      rect(x, y, 6, 30, 0x967147); rect(x, y + 7, 25, 5, 0xc19a60);
    }
  }
  if (region === 'ruins') for (const x of [330, 950]) for (const y of [220, 550, 800]) {
    rect(x - 8, y, 16, 30, 0x555157); rect(x - 4, y - 16, 8, 22, 0x70462f);
    ellipse(x, y - 20, 46, 46, 0xff9c38, 0.12);
    ellipse(x, y - 20, 14, 24, 0xfca43d); ellipse(x, y - 23, 6, 14, 0xffe7a2);
  }
  return g;
}
