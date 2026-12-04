function showBootError(error) {
  console.error('The game could not load its JavaScript modules:', error);
  const status = document.querySelector('#world-status');
  const statusText = status?.querySelector('[data-status-text]');
  if (statusText) statusText.textContent = 'НЕ УДАЛОСЬ ЗАГРУЗИТЬ МИР';
  status?.setAttribute('data-state', 'error');

  const panel = document.querySelector('#render-error');
  panel?.classList.remove('is-hidden');
  const detail = panel?.querySelector('span');
  if (detail) {
    const reason = String(error?.message ?? '').trim().slice(0, 180);
    detail.textContent = reason
      ? `Проверьте поддержку WebGL и подключение к CDN Three.js. Причина: ${reason}`
      : 'Проверьте поддержку WebGL и подключение к CDN Three.js.';
  }
}

try {
  await import('./main.js');
} catch (error) {
  showBootError(error);
}
