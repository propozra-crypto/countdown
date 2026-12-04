import { copyFileSync } from 'node:fs';
copyFileSync('native/android/AndroidManifest.xml', 'android/app/src/main/AndroidManifest.xml');
copyFileSync('native/android/MainActivity.java', 'android/app/src/main/java/com/countdown/rpg/MainActivity.java');
