import type { SoundCategoryConfig, SoundCategoryId } from '../types';

export const SOUND_CATEGORIES: SoundCategoryConfig[] = [
  {
    id: 'doorbell',
    label: 'Doorbell',
    alertTitle: 'DOORBELL DETECTED',
    description: 'Home doorbell chimes and intercom rings',
    guidance: 'Someone may be at your door.',
    severity: 'info',
    vibrationPattern: [250, 120, 250, 120, 400],
  },
  {
    id: 'baby-cry',
    label: 'Baby Cry',
    alertTitle: 'BABY CRY DETECTED',
    description: 'Infant crying or distress sounds nearby',
    guidance: 'Check on the baby or child nearby.',
    severity: 'warning',
    vibrationPattern: [300, 150, 300, 150, 300],
  },
  {
    id: 'fire-alarm',
    label: 'Fire Alarm',
    alertTitle: 'FIRE ALARM DETECTED',
    description: 'Smoke detector or building fire siren',
    guidance: 'Move to safety immediately and check exits.',
    severity: 'emergency',
    vibrationPattern: [500, 150, 500, 150, 500, 150, 700],
  },
  {
    id: 'vehicle-horn',
    label: 'Vehicle Horn',
    alertTitle: 'VEHICLE HORN DETECTED',
    description: 'Car, truck, or traffic warning horn nearby',
    guidance: 'Look around carefully for approaching traffic.',
    severity: 'warning',
    vibrationPattern: [400, 120, 400, 120, 400],
  },
];

export function getSoundCategoryConfig(
  id: SoundCategoryId,
): SoundCategoryConfig {
  return (
    SOUND_CATEGORIES.find((item) => item.id === id) ?? SOUND_CATEGORIES[0]
  );
}
