import * as THREE from 'three';
import { createTextureAtlas } from './textures.js';
import { ChunkWorld } from './world.js';
import { TerrainGenerator } from './terrain.js';
import { PlayerController } from './player.js';
import { raycastBlocks } from './raycast.js';
import { Inventory } from './inventory.js';
import { CraftingSystem } from './crafting.js';
import { FurnaceSystem } from './furnace.js';
import { BlockParticles } from './particles.js';
import { DropSystem } from './drops.js';
import { BlockInteraction } from './interactions.js';
import { GameInterface } from './interface.js';
import { ProceduralAudio } from './audio.js';
import { DayNightCycle, TorchLightManager } from './day-night.js';
import { SaveManager } from './save.js';
import { BlockId, getBlockDefinition } from './blocks.js';

const canvas = document.querySelector('#world-canvas');
const errorPanel = document.querySelector('#render-error');
const seedLabel = document.querySelector('#seed-label');
const startTip = document.querySelector('#start-tip');

function showRenderError(error) {
  console.error('Unable to initialize the voxel sandbox:', error);
  const status = document.querySelector('#world-status');
  const text = status?.querySelector('[data-status-text]');
  if (text) text.textContent = '3D-СЦЕНА НЕДОСТУПНА';
  status?.setAttribute('data-state', 'error');
  errorPanel?.classList.remove('is-hidden');
}

function randomSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const value = new Uint32Array(1);
    crypto.getRandomValues(value);
    return value[0];
  }
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

function validPosition(position) {
  return Array.isArray(position) && position.length === 3 && position.every(Number.isFinite);
}

function startGame() {
  if (!canvas) {
    showRenderError(new Error('The #world-canvas element is missing.'));
    return;
  }

  let renderer;
  let atlas;
  let world;
  let terrain;
  let player;
  let inventory;
  let crafting;
  let furnaces;
  let particles;
  let drops;
  let interaction;
  let ui;
  let dayNight;
  let saveManager;
  let gameStarted = false;
  let paused = false;
  let target = null;
  let statsTimer = 0;
  let autosaveTimer = 0;
  let lastTimestamp = 0;
  let volume = 0.45;
  let muted = false;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: (window.devicePixelRatio || 1) < 1.75,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x9ecbd7);
    scene.background = skyColor;
    const fog = new THREE.Fog(skyColor, 54, 132);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(72, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 250);
    camera.rotation.order = 'YXZ';
    const ambientLight = new THREE.HemisphereLight(0xe3f2ef, 0x4c5540, 1.5);
    scene.add(ambientLight);
    const sunLight = new THREE.DirectionalLight(0xffdfae, 2.15);
    sunLight.position.set(-35, 58, 30);
    scene.add(sunLight);
    const fillLight = new THREE.DirectionalLight(0xb6d8e4, 0.35);
    fillLight.position.set(26, 22, -20);
    scene.add(fillLight);

    atlas = createTextureAtlas();
    const blockMaterial = new THREE.MeshLambertMaterial({ map: atlas.texture, color: 0xffffff });
    blockMaterial.name = 'Pixel-art atlas · opaque';
    const waterMaterial = new THREE.MeshLambertMaterial({
      map: atlas.texture,
      color: 0xd5f4f4,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    waterMaterial.name = 'Pixel-art atlas · water';
    world = new ChunkWorld(scene, [blockMaterial, waterMaterial], atlas);

    const audio = new ProceduralAudio();
    saveManager = new SaveManager({
      collect: () => ({
        seed: terrain?.seed ?? 0,
        player: player?.serialize() ?? { position: [0.5, 20, 0.5], rotation: [0, 0], health: 20, sensitivity: 0.0022 },
        worldEdits: world?.exportEdits() ?? [],
        inventory: inventory?.serialize() ?? { slots: [], selectedHotbar: 0 },
        crafting: crafting?.serialize() ?? null,
        furnaces: furnaces?.serialize() ?? [],
        drops: drops?.serialize() ?? [],
        timeOfDay: dayNight?.serialize() ?? 0.28,
        settings: { volume, muted },
      }),
      onMessage: (message) => ui?.showToast(message),
    });

    const initialSave = saveManager.load();
    const seed = Number.isInteger(initialSave?.seed) ? initialSave.seed >>> 0 : randomSeed();
    if (seedLabel) seedLabel.textContent = seed.toString(16).toUpperCase().padStart(8, '0');
    terrain = new TerrainGenerator(world, seed);
    world.importEdits(initialSave?.worldEdits ?? []);

    const savedPosition = validPosition(initialSave?.player?.position) && initialSave.player.position[1] > 1 && initialSave.player.position[1] < 1_024 &&
      Math.abs(initialSave.player.position[0]) < 1_000_000 && Math.abs(initialSave.player.position[2]) < 1_000_000
      ? initialSave.player.position
      : null;
    const initialSpawn = savedPosition
      ? { x: savedPosition[0], z: savedPosition[2] }
      : terrain.findSpawn();
    terrain.ensureAround(initialSpawn.x, initialSpawn.z, 2);

    const isClearPosition = (x, y, z) => {
      const radius = 0.31;
      for (let by = Math.floor(y + 0.001); by <= Math.floor(y + 1.8 - 0.001); by += 1) {
        for (const bx of [Math.floor(x - radius + 0.001), Math.floor(x), Math.floor(x + radius - 0.001)]) {
          for (const bz of [Math.floor(z - radius + 0.001), Math.floor(z), Math.floor(z + radius - 0.001)]) {
            if (getBlockDefinition(world.getBlock(bx, by, bz))?.solid) return false;
          }
        }
      }
      return true;
    };
    const findSafeSpawn = (originX, originZ) => {
      const centerX = Math.floor(originX);
      const centerZ = Math.floor(originZ);
      for (let radius = 0; radius <= 10; radius += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          for (let dx = -radius; dx <= radius; dx += 1) {
            if (radius && Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
            const x = centerX + dx;
            const z = centerZ + dz;
            const column = terrain.getColumn(x, z);
            const feetY = column.height + 1.01;
            if (column.biome !== 'plains' || column.height < terrain.seaLevel) continue;
            if (world.getBlock(x, column.height, z) === BlockId.WATER) continue;
            if (isClearPosition(x + 0.5, feetY, z + 0.5)) {
              return { x: x + 0.5, y: feetY, z: z + 0.5, biome: column.biome };
            }
          }
        }
      }
      return terrain.findSpawn();
    };
    const savedSpawn = savedPosition
      ? { x: savedPosition[0], y: savedPosition[1], z: savedPosition[2], biome: terrain.getBiome(savedPosition[0], savedPosition[2]) }
      : null;
    const spawn = savedSpawn && isClearPosition(savedSpawn.x, savedSpawn.y, savedSpawn.z)
      ? savedSpawn
      : findSafeSpawn(initialSpawn.x, initialSpawn.z);
    terrain.ensureAround(spawn.x, spawn.z, 2);

    inventory = new Inventory();
    if (initialSave?.inventory) inventory.restore(initialSave.inventory);
    else inventory.initializeStarterKit();
    crafting = new CraftingSystem();
    crafting.restore(initialSave?.crafting);
    furnaces = new FurnaceSystem();
    furnaces.restore(initialSave?.furnaces);

    player = new PlayerController(camera, canvas, world, {
      audio,
      onDamage: ({ health, source }) => {
        ui?.setHealth(health, player.maxHealth);
        if (source === 'fall') ui?.showToast('Падение причинило урон');
        if (health <= 0) handleDeath();
      },
    });
    player.setPosition(spawn.x, spawn.y, spawn.z);
    player.camera.rotation.set(0, -0.28, 0, 'YXZ');
    if (initialSave?.player) player.restore(initialSave.player);

    dayNight = new DayNightCycle(scene, sunLight, ambientLight, fog, { time: initialSave?.timeOfDay ?? 0.28 });
    particles = new BlockParticles(scene);
    drops = new DropSystem(scene, world, inventory, audio);
    drops.restore(initialSave?.drops);
    const torchLights = new TorchLightManager(scene, world, { maxLights: 10, scanRadius: 9 });

    const highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
      new THREE.LineBasicMaterial({ color: 0xd8ed9a, transparent: true, opacity: 0.95, depthTest: true }),
    );
    highlight.visible = false;
    highlight.renderOrder = 3;
    scene.add(highlight);

    interaction = new BlockInteraction({
      scene, world, player, inventory, particles, drops, audio,
      onChange: (event) => {
        if (event?.action === 'interact') {
          const block = getBlockDefinition(event.target.blockId);
          const key = `${event.target.x},${event.target.y},${event.target.z}`;
          if (block?.id === BlockId.CRAFTING_TABLE) ui?.openWorkbench();
          else if (block?.id === BlockId.FURNACE) ui?.openFurnace(key);
        }
        saveManager.schedule();
      },
    });

    function handleDeath() {
      if (paused || ui?.currentModal === 'death') return;
      paused = true;
      player.setEnabled(false);
      player.controls.unlock();
      const deathPosition = player.position.clone();
      inventory.slots.forEach((stack, index) => {
        if (!stack || stack.count < 2) return;
        const dropped = Math.floor(stack.count * 0.35);
        if (dropped <= 0) return;
        drops.spawn(stack.id, deathPosition, dropped);
        stack.count -= dropped;
        if (stack.count <= 0) inventory.slots[index] = null;
      });
      inventory.onChange?.(inventory);
      ui?.showDeath();
      saveManager.schedule();
    }

    function setGameActive(active) {
      gameStarted = active;
      paused = !active;
      player.setEnabled(active);
      if (!active) player.controls.unlock();
    }

    ui = new GameInterface({
      inventory, crafting, furnaces, atlas,
      callbacks: {
        onStart: () => {
          audio.unlock();
          setGameActive(true);
          if (!player.isTouch) {
            try { player.controls.lock(); } catch { /* pointer lock can be unavailable in an embedded browser */ }
          }
          ui.setStatus('МИР ЗАГРУЖЕН', 'ready');
          saveManager.schedule(1_200);
        },
        onPause: () => {
          paused = true;
          interaction.setBreakHeld(false);
          player.setEnabled(false);
          player.controls.unlock();
          ui.setPaused(true);
        },
        onResume: () => {
          audio.unlock();
          paused = false;
          player.setEnabled(gameStarted);
          ui.setPaused(false);
          if (!player.isTouch && gameStarted) {
            try { player.controls.lock(); } catch { /* user can click the scene to retry */ }
          }
        },
        onModalOpen: () => {
          interaction.setBreakHeld(false);
          player.setEnabled(false);
          player.controls.unlock();
        },
        onModalClose: () => {
          player.setEnabled(gameStarted && !paused);
          if (gameStarted && !paused && !player.isTouch) ui.showToast('Кликните по миру, чтобы вернуть мышь');
        },
        onRespawn: () => {
          const respawn = spawn;
          terrain.ensureAround(respawn.x, respawn.z, 2);
          player.setPosition(respawn.x, respawn.y, respawn.z);
          player.heal(player.maxHealth);
          paused = false;
          gameStarted = true;
          player.setEnabled(true);
          ui.setHealth(player.health, player.maxHealth);
          if (!player.isTouch) {
            try { player.controls.lock(); } catch { /* no-op */ }
          }
        },
        onJoystick: (x, y) => player.setJoystick(x, y),
        onJump: () => player.requestJump(),
        onSprint: (value) => player.setSprint(value),
        onBreakHold: (value) => interaction.setBreakHeld(value),
        onPlace: () => interaction.placeSelected(),
        onUse: () => {
          if (!interaction.interactBlock()) ui.openInventory();
        },
        onCraft: () => { audio.play('craft'); saveManager.schedule(); },
        onCollectSmelt: () => audio.play('pickup'),
        onSave: () => saveManager.save(),
        onExport: () => saveManager.exportFile(),
        onImport: async (file) => {
          try {
            await saveManager.importFile(file);
            window.setTimeout(() => window.location.reload(), 650);
          } catch (error) {
            ui.showToast(error.message || 'Не удалось импортировать мир');
          }
        },
        onVolume: (value) => { volume = value; audio.setVolume(value); saveManager.schedule(); },
        onMute: (value) => { muted = value; audio.setMuted(value); saveManager.schedule(); },
        onSensitivity: (value) => { player.setSensitivity(value / 10000); saveManager.schedule(); },
        onDropCursor: (id, count) => drops.spawn(id, player.position, count),
      },
    });

    if (initialSave?.settings) {
      volume = Math.max(0, Math.min(1, Number(initialSave.settings.volume) || 0.45));
      muted = Boolean(initialSave.settings.muted);
      audio.setVolume(volume);
      audio.setMuted(muted);
      const volumeSlider = document.querySelector('#volume-slider');
      const muteButton = document.querySelector('#mute-button');
      if (volumeSlider) volumeSlider.value = String(Math.round(volume * 100));
      if (muteButton) {
        muteButton.dataset.muted = String(muted);
        muteButton.textContent = muted ? 'ЗВУК ВЫКЛ.' : 'ЗВУК ВКЛ.';
      }
    }
    if (startTip && player.isTouch) startTip.textContent = 'Джойстик — движение · проведите по миру — обзор.';
    if (initialSave?.player?.sensitivity) {
      const slider = document.querySelector('#sensitivity-slider');
      if (slider) slider.value = String(Math.round(initialSave.player.sensitivity * 10000));
    }

    inventory.onChange = () => {
      ui.render();
      saveManager.schedule();
    };
    furnaces.onChange = () => {
      ui.renderFurnace();
      saveManager.schedule();
    };
    furnaces.onProgress = () => ui.renderFurnace();
    furnaces.onSmelt = () => audio.play('smelt');
    ui.setHealth(player.health, player.maxHealth);
    ui.setBiome(terrain.getBiome(player.position.x, player.position.z), player.position.x, player.position.z);
    ui.setWorldStats(world.getStats());
    ui.setStatus('МИР ЗАГРУЖЕН', 'ready');

    player.controls.addEventListener('unlock', () => {
      if (gameStarted && !paused && !ui.isModalOpen && !player.isTouch) ui.pause();
    });
    player.controls.addEventListener('lock', () => {
      if (gameStarted && !paused && !ui.isModalOpen) player.setEnabled(true);
    });

    canvas.addEventListener('click', () => {
      if (gameStarted && !paused && !ui.isModalOpen && !player.isTouch && !player.controls.isLocked) {
        try { player.controls.lock(); } catch { /* browser may reject a lock request */ }
      }
    });
    canvas.addEventListener('mousedown', (event) => {
      if (!gameStarted || paused || ui.isModalOpen || player.isTouch || !player.controls.isLocked) return;
      if (event.button === 0) interaction.setBreakHeld(true);
      if (event.button === 2) interaction.placeSelected();
      if (event.button === 1) interaction.interactBlock();
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) interaction.setBreakHeld(false);
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('wheel', (event) => {
      if (ui.isModalOpen) return;
      event.preventDefault();
      inventory.cycleHotbar(event.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape') {
        if (ui.currentModal === 'pause' || ui.currentModal === 'death') return;
        if (ui.isModalOpen) ui.closeModal();
        else ui.pause();
        return;
      }
      if (!gameStarted || paused) return;
      if (event.code.startsWith('Digit') && event.code.length === 6) {
        const number = Number(event.code.slice(-1));
        if (number >= 1 && number <= 9) inventory.selectHotbar(number - 1);
      }
      if (event.code === 'KeyE' && !ui.isModalOpen) {
        const interacted = interaction.interactBlock();
        if (!interacted) ui.openInventory();
      } else if (event.code === 'KeyF' && !ui.isModalOpen) {
        interaction.interactBlock();
      }
    });

    let direction = new THREE.Vector3();
    let currentChunk = '';
    function updateTarget() {
      camera.getWorldDirection(direction);
      target = raycastBlocks(world, camera.position, direction, 6);
      interaction.setTarget(target);
      ui.setTarget(target);
      if (target) {
        highlight.visible = true;
        highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
      } else {
        highlight.visible = false;
      }
    }

    function onResize() {
      const width = Math.max(1, window.innerWidth);
      const height = Math.max(1, window.innerHeight);
      camera.aspect = width / height;
      camera.fov = width / height < 0.72 ? 76 : width / height < 1 ? 68 : 72;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
    }
    window.addEventListener('resize', onResize, { passive: true });

    function loop(timestamp) {
      const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0;
      lastTimestamp = timestamp;
      const worldActive = gameStarted && !paused && ui.currentModal !== 'pause' && ui.currentModal !== 'death';
      if (worldActive) {
        if (!ui.isModalOpen) {
          player.update(dt);
          const chunkX = Math.floor(player.position.x / 16);
          const chunkZ = Math.floor(player.position.z / 16);
          const nextChunk = `${chunkX},${chunkZ}`;
          if (nextChunk !== currentChunk) {
            currentChunk = nextChunk;
            terrain.ensureAround(player.position.x, player.position.z, 2);
            ui.setWorldStats(world.getStats());
          }
          interaction.update(dt);
        }
        dayNight.update(dt);
        drops.update(dt, player.position);
        furnaces.update(dt);
        particles.update(dt);
        torchLights.update(dt, player.position);
        updateTarget();
        statsTimer += dt;
        autosaveTimer += dt;
        if (statsTimer > 0.6) {
          statsTimer = 0;
          ui.setWorldStats(world.getStats());
          ui.setBiome(terrain.getBiome(player.position.x, player.position.z), player.position.x, player.position.z);
          ui.setHealth(player.health, player.maxHealth);
        }
        if (autosaveTimer > 22) {
          autosaveTimer = 0;
          saveManager.save({ quiet: true });
        }
      } else {
        particles.update(dt);
        updateTarget();
      }
      renderer.render(scene, camera);
      document.documentElement.dataset.drawCalls = String(renderer.info.render.calls);
      requestAnimationFrame(loop);
    }

    document.querySelector('#respawn-button')?.addEventListener('click', () => {
      if (!gameStarted) return;
      saveManager.schedule();
    });
    window.addEventListener('pagehide', () => {
      if (ui?.currentModal === 'inventory' || ui?.currentModal === 'workbench' || ui?.currentModal === 'furnace') ui.closeModal();
      if (gameStarted) saveManager.save({ quiet: true });
      interaction.dispose();
      particles.dispose();
      drops.dispose();
      torchLights.dispose();
      world.dispose();
      atlas.dispose();
      renderer.dispose();
    });

    requestAnimationFrame(loop);
  } catch (error) {
    world?.dispose();
    atlas?.dispose();
    renderer?.dispose();
    showRenderError(error);
  }
}

startGame();
