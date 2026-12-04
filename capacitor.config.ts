import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.countdown.rpg',
  appName: 'Countdown RPG',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: { overlaysWebView: true },
    ScreenOrientation: { orientation: 'landscape' },
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
