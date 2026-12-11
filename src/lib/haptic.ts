// Light haptic ticks where the platform supports the Vibration API (Android, some PWAs).
const can = typeof navigator !== 'undefined' && 'vibrate' in navigator;
export const haptic = {
  tap: () => can && navigator.vibrate(8),
  success: () => can && navigator.vibrate([10, 40, 14]),
  warn: () => can && navigator.vibrate([20, 60, 20]),
};
