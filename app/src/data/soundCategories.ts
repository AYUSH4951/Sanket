import type { SoundCategoryConfig, SoundCategoryId } from '../types';

export const SOUND_CATEGORIES: SoundCategoryConfig[] = [
  {
    id: 'doorbell',
    labelKey: 'sounds.doorbell.label',
    alertTitleKey: 'sounds.doorbell.alertTitle',
    descriptionKey: 'sounds.doorbell.description',
    guidanceKey: 'sounds.doorbell.guidance',
    severity: 'info',
    vibrationPattern: [180, 90, 180, 320, 180, 90, 380],
    vibrationTimeoutMs: 15000,
  },
  {
    id: 'baby-cry',
    labelKey: 'sounds.babyCry.label',
    alertTitleKey: 'sounds.babyCry.alertTitle',
    descriptionKey: 'sounds.babyCry.description',
    guidanceKey: 'sounds.babyCry.guidance',
    severity: 'warning',
    vibrationPattern: [320, 140, 320, 140, 320],
    vibrationTimeoutMs: 60000,
  },
  {
    id: 'fire-alarm',
    labelKey: 'sounds.fireAlarm.label',
    alertTitleKey: 'sounds.fireAlarm.alertTitle',
    descriptionKey: 'sounds.fireAlarm.description',
    guidanceKey: 'sounds.fireAlarm.guidance',
    severity: 'emergency',
    vibrationPattern: [600, 120, 600, 120, 600, 120, 900],
    vibrationTimeoutMs: 60000,
  },
  {
    id: 'vehicle-horn',
    labelKey: 'sounds.vehicleHorn.label',
    alertTitleKey: 'sounds.vehicleHorn.alertTitle',
    descriptionKey: 'sounds.vehicleHorn.description',
    guidanceKey: 'sounds.vehicleHorn.guidance',
    severity: 'warning',
    vibrationPattern: [450, 100, 750],
    vibrationTimeoutMs: 60000,
  },
];

export function getSoundCategoryConfig(
  id: SoundCategoryId,
): SoundCategoryConfig {
  return (
    SOUND_CATEGORIES.find((item) => item.id === id) ?? SOUND_CATEGORIES[0]
  );
}
