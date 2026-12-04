import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { BlockId, getBlockDefinition } from './blocks.js';

const PLAYER_RADIUS = 0.31;
const PLAYER_HEIGHT = 1.8;
const EYE_HEIGHT = 1.62;
const EPSILON = 0.0001;

export class PlayerController {
  constructor(camera, canvas, world, { audio = null, onDamage = null, onFootstep = null } = {}) {
    this.camera = camera;
    this.canvas = canvas;
    this.world = world;
    this.audio = audio;
    this.onDamage = onDamage;
    this.onFootstep = onFootstep;
    this.controls = new PointerLockControls(camera, canvas);
    this.position = new THREE.Vector3(0.5, 20, 0.5);
    this.velocity = new THREE.Vector3();
    this.health = 20;
    this.maxHealth = 20;
    this.onGround = false;
    this.inWater = false;
    this.enabled = false;
    this.isTouch = navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
    this.sensitivity = 0.0022;
    this.joystick = { x: 0, y: 0 };
    this.keys = new Set();
    this.jumpQueued = false;
    this.sprint = false;
    this.fallStartY = this.position.y;
    this.fallSpeed = 0;
    this.stepDistance = 0;
    this._lookPointerId = null;
    this._lookX = 0;
    this._lookY = 0;

    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(0, 0, 0);
    this._bindEvents();
  }

  setPosition(x, y, z) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.camera.position.set(x, y + EYE_HEIGHT, z);
    this.fallStartY = y;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.keys.clear();
      this.joystick.x = 0;
      this.joystick.y = 0;
      this.velocity.x = 0;
      this.velocity.z = 0;
      this.jumpQueued = false;
    }
  }

  setJoystick(x, y) {
    this.joystick.x = THREE.MathUtils.clamp(x, -1, 1);
    this.joystick.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  requestJump() {
    if (this.enabled) this.jumpQueued = true;
  }

  setSprint(value) {
    this.sprint = Boolean(value);
  }

  setSensitivity(value) {
    this.sensitivity = THREE.MathUtils.clamp(Number(value) || 0.0022, 0.0008, 0.006);
    this.controls.pointerSpeed = this.sensitivity / 0.0022;
  }

  damage(amount, source = 'unknown') {
    if (amount <= 0 || this.health <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.audio?.play('hurt');
    this.onDamage?.({ amount, source, health: this.health });
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + Math.max(0, amount));
  }

  update(deltaTime) {
    const dt = Math.min(Math.max(deltaTime, 0), 0.05);
    if (!this.enabled || dt <= 0) {
      this.camera.position.set(this.position.x, this.position.y + EYE_HEIGHT, this.position.z);
      return;
    }

    const forwardInput = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0) - this.joystick.y;
    const strafeInput = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0) + this.joystick.x;
    const inputLength = Math.hypot(forwardInput, strafeInput);
    const normalizedForward = inputLength > 1 ? forwardInput / inputLength : forwardInput;
    const normalizedStrafe = inputLength > 1 ? strafeInput / inputLength : strafeInput;
    const yaw = this.camera.rotation.y;
    const speed = this.inWater ? 2.8 : (this.sprint || this.keys.has('ShiftLeft') ? 6.1 : 4.6);
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const moveX = (forwardX * normalizedForward + rightX * normalizedStrafe) * speed * dt;
    const moveZ = (forwardZ * normalizedForward + rightZ * normalizedStrafe) * speed * dt;

    const feetId = this.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y + 0.08), Math.floor(this.position.z));
    const torsoId = this.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y + 0.95), Math.floor(this.position.z));
    this.inWater = feetId === BlockId.WATER || torsoId === BlockId.WATER;

    this._moveAxis('x', moveX);
    this._moveAxis('z', moveZ);

    if (this.inWater) {
      this.velocity.y -= 4.2 * dt;
      this.velocity.y = Math.max(this.velocity.y, -2.2);
      if (this.jumpQueued) this.velocity.y = 4.2;
    } else {
      this.velocity.y -= 22 * dt;
      if (this.jumpQueued && this.onGround) {
        this.velocity.y = 8.3;
        this.onGround = false;
        this.audio?.play('jump');
      }
    }
    this.jumpQueued = false;

    const verticalDelta = this.velocity.y * dt;
    const wasGrounded = this.onGround;
    this.onGround = false;
    this._moveAxis('y', verticalDelta);
    if (this.onGround && !wasGrounded) this._land();
    if (!this.onGround && this.velocity.y < -1) this.fallSpeed = Math.max(this.fallSpeed, -this.velocity.y);
    if (this.position.y < -18) this.damage(20, 'void');

    if (this.onGround && inputLength > 0.12 && !this.inWater) {
      this.stepDistance += Math.hypot(moveX, moveZ);
      if (this.stepDistance > 2.15) {
        this.stepDistance = 0;
        this.onFootstep?.(this.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y - 0.05), Math.floor(this.position.z)));
        this.audio?.play('step');
      }
    } else {
      this.stepDistance = 0;
    }

    this.camera.position.set(this.position.x, this.position.y + EYE_HEIGHT, this.position.z);
  }

  serialize() {
    return {
      position: [this.position.x, this.position.y, this.position.z],
      rotation: [this.camera.rotation.x, this.camera.rotation.y],
      health: this.health,
      sensitivity: this.sensitivity,
    };
  }

  restore(state) {
    if (!state) return;
    if (Array.isArray(state.position) && state.position.length === 3 && state.position.every(Number.isFinite)) {
      this.setPosition(...state.position);
    }
    if (Array.isArray(state.rotation) && state.rotation.length === 2 && state.rotation.every(Number.isFinite)) {
      this.camera.rotation.set(state.rotation[0], state.rotation[1], 0, 'YXZ');
    }
    this.health = THREE.MathUtils.clamp(Number(state.health) || 20, 0, this.maxHealth);
    this.setSensitivity(state.sensitivity);
  }

  _bindEvents() {
    window.addEventListener('keydown', (event) => {
      if (!this.enabled || !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space'].includes(event.code)) return;
      event.preventDefault();
      this.keys.add(event.code);
      if (event.code === 'Space' && !event.repeat) this.jumpQueued = true;
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    if (!this.isTouch) return;
    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' || !this.enabled) return;
      this._lookPointerId = event.pointerId;
      this._lookX = event.clientX;
      this._lookY = event.clientY;
      try { this.canvas.setPointerCapture(event.pointerId); } catch { /* unsupported embedded browser */ }
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this._lookPointerId || !this.enabled) return;
      const deltaX = event.clientX - this._lookX;
      const deltaY = event.clientY - this._lookY;
      this._lookX = event.clientX;
      this._lookY = event.clientY;
      this.camera.rotation.y -= deltaX * this.sensitivity * 1.65;
      this.camera.rotation.x = THREE.MathUtils.clamp(
        this.camera.rotation.x - deltaY * this.sensitivity * 1.65,
        -Math.PI / 2 + 0.02,
        Math.PI / 2 - 0.02,
      );
    });
    const stopLook = (event) => {
      if (event.pointerId === this._lookPointerId) this._lookPointerId = null;
    };
    this.canvas.addEventListener('pointerup', stopLook);
    this.canvas.addEventListener('pointercancel', stopLook);
    this.canvas.addEventListener('lostpointercapture', stopLook);
  }

  _moveAxis(axis, delta) {
    if (Math.abs(delta) < 0.000001) return;
    const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.16));
    const increment = delta / steps;
    for (let index = 0; index < steps; index += 1) {
      this.position[axis] += increment;
      if (!this._collides(this.position)) continue;
      this.position[axis] -= increment;
      if (axis === 'y') {
        if (increment < 0) this.onGround = true;
        this.velocity.y = 0;
      }
      break;
    }
  }

  _collides(position) {
    const minX = Math.floor(position.x - PLAYER_RADIUS + EPSILON);
    const maxX = Math.floor(position.x + PLAYER_RADIUS - EPSILON);
    const minY = Math.floor(position.y + EPSILON);
    const maxY = Math.floor(position.y + PLAYER_HEIGHT - EPSILON);
    const minZ = Math.floor(position.z - PLAYER_RADIUS + EPSILON);
    const maxZ = Math.floor(position.z + PLAYER_RADIUS - EPSILON);
    for (let y = minY; y <= maxY; y += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          const block = getBlockDefinition(this.world.getBlock(x, y, z));
          if (block?.solid) return true;
        }
      }
    }
    return false;
  }

  _land() {
    const fallDistance = this.fallStartY - this.position.y;
    if (fallDistance > 3.25) this.damage(Math.floor((fallDistance - 2.5) * 1.4), 'fall');
    this.fallStartY = this.position.y;
    this.fallSpeed = 0;
  }
}
