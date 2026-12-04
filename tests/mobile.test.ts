import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const text = (path: string) => readFileSync(path, 'utf8');
describe('Android fullscreen configuration', () => {
  it('persists landscape in the template copied into every APK build', () => {
    expect(text('native/android/AndroidManifest.xml')).toContain('android:screenOrientation="sensorLandscape"');
    expect(text('scripts/configure-android.mjs')).toContain('android/app/src/main/AndroidManifest.xml');
    expect(text('.github/workflows/build-apk.yml')).toContain('node scripts/configure-android.mjs');
  });
  it('restores immersive flags on activity focus', () => {
    const activity = text('native/android/MainActivity.java');
    expect(activity).toContain('onWindowFocusChanged');
    expect(activity).toContain('SYSTEM_UI_FLAG_IMMERSIVE_STICKY');
    expect(activity).toContain('SYSTEM_UI_FLAG_HIDE_NAVIGATION');
  });
});
