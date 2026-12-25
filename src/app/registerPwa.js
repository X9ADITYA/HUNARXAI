import { registerSW } from 'virtual:pwa-register';

export function registerPwa(onNeedRefresh) {
  return registerSW({
    immediate: true,
    onNeedRefresh,
  });
}
