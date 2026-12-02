import type { ExpoConfig } from 'expo/config';
import branding from '../../packages/core/src/branding.json';

export default {
  name: branding.title,
  slug: 'hireme-ai',
  version: '1.0.0',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: 'dev.snuppi163.hiremeai',
    adaptiveIcon: { foregroundImage: './assets/icon.png', backgroundColor: '#122f32' },
  },
} satisfies ExpoConfig;
