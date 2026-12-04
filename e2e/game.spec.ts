import { test, expect } from '@playwright/test';

test('campaign: menu, dialogue, locations, loot, save/reload, final boss', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForFunction(async () => {
    const { game } = await import('/src/main.ts' as string);
    return game.scene.isActive('Menu');
  });
  await page.waitForTimeout(250);
  await page.mouse.click(480, 220);
  await page.waitForTimeout(1600);
  const result = await page.evaluate(async () => {
    const { game } = await import('/src/main.ts' as string);
    const s = game.scene.getScene('Game');
    for (let i = 0; i < 30 && s.dialogue.active; i++) s.dialogue.advance();
    s.onQuestProgress('talk', 'elder');
    s.onQuestProgress('talk', 'merchant');
    s.inv.addCrystals(3);
    s.onQuestProgress('collect', 'crystal', 3);
    s.buildLocation('forest', 120, 480);
    s.openChest(s.chests.find(c => c.id === 'forest-chest'));
    // Early amulet must be reconciled once q4 finishes.
    s.onQuestProgress('kill', 'forest', 8);
    const unlocked = s.quests.isUnlocked('ruins');
    s.openChest(s.chests.find(c => c.id === 'secret-chest'));
    const coins = s.inv.coins;
    s.buildLocation('village', 640, 480);
    s.buildLocation('forest', 120, 480);
    s.openChest(s.chests.find(c => c.id === 'secret-chest'));
    const duplicateLoot = s.inv.coins !== coins;
    s.buildLocation('ruins', 640, 600);
    s.openChest(s.chests.find(c => c.id === 'ruins-chest'));
    s.saveProgress();
    return { unlocked, duplicateLoot, damage: s.inv.swordDamage, saved: !!localStorage.getItem('countdown-rpg-save-v1') };
  });
  expect(result).toEqual({ unlocked: true, duplicateLoot: false, damage: 40, saved: true });
  await page.reload();
  await page.waitForTimeout(800);
  await page.mouse.click(480, 290);
  await page.waitForTimeout(500);
  const resumed = await page.evaluate(async () => {
    const { game } = await import('/src/main.ts' as string);
    const s = game.scene.getScene('Game');
    const location = s.location;
    const damage = s.inv.swordDamage;
    s.activateBoss();
    for (let i = 0; i < 30 && s.dialogue.active; i++) s.dialogue.advance();
    const boss = s.enemies.find(e => e.type === 'boss');
    s.damageEnemy(boss, 1000);
    for (let i = 0; i < 30 && s.dialogue.active; i++) s.dialogue.advance();
    return { location, damage, complete: s.quests.isCompleted('q6'), victory: s.victoryShown };
  });
  expect(resumed).toEqual({ location: 'ruins', damage: 40, complete: true, victory: true });
  expect(errors).toEqual([]);
});

test('screen joystick moves hero and screen pause freezes physics', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForFunction(async () => (await import('/src/main.ts' as string)).game.scene.isActive('Menu'));
  await page.waitForTimeout(250);
  await page.mouse.click(480, 220);
  await page.waitForTimeout(1600);
  await page.evaluate(async () => {
    const s = (await import('/src/main.ts' as string)).game.scene.getScene('Game');
    while (s.dialogue.active) s.dialogue.advance();
    s.player.setPosition(640, 480);
  });
  await page.mouse.move(90, 550);
  await page.mouse.down();
  await page.mouse.move(125, 550);
  await page.waitForTimeout(300);
  await page.mouse.up();
  const x = await page.evaluate(async () => (await import('/src/main.ts' as string)).game.scene.getScene('Game').player.x);
  expect(x).toBeGreaterThan(650);
  await page.mouse.click(900, 32);
  await page.waitForTimeout(100);
  expect(await page.evaluate(async () => (await import('/src/main.ts' as string)).game.scene.getScene('Game').physics.world.isPaused)).toBe(true);
});

test('phone viewport: fullscreen, extended stick, inventory and dialogue freeze combat', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(async () => (await import('/src/main.ts' as string)).game.scene.isActive('Menu'));
  await page.waitForTimeout(300);
  const canvas = await page.locator('canvas').boundingBox();
  expect(canvas).toEqual({ x: 0, y: 0, width: 844, height: 390 });
  await page.mouse.click(422, 220 * 390 / 640);
  await page.waitForTimeout(1700);
  await page.evaluate(async () => {
    const s = (await import('/src/main.ts' as string)).game.scene.getScene('Game');
    while (s.dialogue.active) s.dialogue.advance();
    s.player.setPosition(640, 480);
  });
  await page.waitForTimeout(100);
  await page.mouse.move(100, 290);
  await page.mouse.down();
  await page.mouse.move(330, 240);
  await page.waitForTimeout(180);
  expect(await page.evaluate(async () => {
    const s = (await import('/src/main.ts' as string)).game.scene.getScene('Game');
    return s.touch.active && s.touch.vector.x > 0.9;
  })).toBe(true);
  await page.mouse.up();
  await page.mouse.click(770, 84);
  await page.waitForTimeout(100);
  const frozenState = () => page.evaluate(async () => {
    const s = (await import('/src/main.ts' as string)).game.scene.getScene('Game');
    return { paused: s.physics.world.isPaused, visible: s.touch.container.visible,
      x: s.enemies[0].sprite.x, cd: s.attackCd,
      equipment: s.pauseContainer?.list.some(o => o.text?.includes('Меч:')) };
  });
  const before = await frozenState();
  expect(before.paused).toBe(true);
  expect(before.visible).toBe(false);
  expect(before.equipment).toBe(true);
  await page.waitForTimeout(400);
  expect(await frozenState()).toEqual(before);
  await page.mouse.click(422, 255);
  await page.waitForTimeout(100);
  await page.evaluate(async () => {
    const s = (await import('/src/main.ts' as string)).game.scene.getScene('Game');
    s.dialogue.start([{ speaker: 'Проверка', text: 'Время остановлено.' }]);
  });
  await page.waitForTimeout(100);
  const dialogue = await frozenState();
  expect(dialogue.paused).toBe(true);
  expect(dialogue.visible).toBe(false);
  await page.waitForTimeout(300);
  expect((await frozenState()).x).toBe(dialogue.x);
  expect(errors).toEqual([]);
  await page.screenshot({ path: 'test-results/phone-dialogue.png' });
});
