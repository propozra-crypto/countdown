export function safeArea(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;padding:max(16px,env(safe-area-inset-left)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-bottom));visibility:hidden';
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const inset = Math.max(...['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom'].map(k => parseFloat(style[k as 'paddingLeft']) || 16));
  probe.remove();
  return inset;
}
