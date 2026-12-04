const SAVE_KEY = 'stone-and-sky.save.v1';
const SAVE_VERSION = 1;

function isValidSave(data) {
  const position = data?.player?.position;
  return Boolean(
    data && typeof data === 'object' && data.version === SAVE_VERSION &&
    Number.isInteger(data.seed) && data.seed >= 0 && data.seed <= 0xffffffff &&
    Array.isArray(position) && position.length === 3 && position.every(Number.isFinite) &&
    Math.abs(position[0]) < 1_000_000 && Math.abs(position[2]) < 1_000_000 && position[1] > -64 && position[1] < 1_024 &&
    Array.isArray(data.worldEdits) && data.worldEdits.length <= 100_000 &&
    Array.isArray(data.inventory?.slots) && data.inventory.slots.length <= 36,
  );
}

export class SaveManager {
  constructor({ collect, onMessage = null } = {}) {
    this.collect = collect;
    this.onMessage = onMessage;
    this.timer = null;
    this.pending = false;
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return isValidSave(data) ? data : null;
    } catch (error) {
      console.warn('Could not read local world save:', error);
      return null;
    }
  }

  save({ quiet = false } = {}) {
    try {
      const data = { version: SAVE_VERSION, savedAt: new Date().toISOString(), ...this.collect() };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      this.pending = false;
      if (!quiet) this.onMessage?.('Мир сохранён');
      return true;
    } catch (error) {
      console.error('Could not save world:', error);
      if (!quiet) this.onMessage?.('Не удалось сохранить мир: хранилище переполнено');
      return false;
    }
  }

  schedule(delay = 900) {
    this.pending = true;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.save({ quiet: true }), delay);
  }

  exportFile() {
    const data = { version: SAVE_VERSION, savedAt: new Date().toISOString(), ...this.collect() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `stone-and-sky-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    this.onMessage?.('Файл мира экспортирован');
  }

  async importFile(file) {
    const data = JSON.parse(await file.text());
    if (!isValidSave(data)) throw new Error('Файл не является сохранением «Камень и небо».');
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (error) {
      throw new Error(`Не удалось записать сохранение: ${error.message}`);
    }
    this.onMessage?.('Мир импортирован · перезапускаем…');
    return data;
  }
}
