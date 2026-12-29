import type { HarmonyApi } from '../../preload';

declare global {
  interface Window {
    /** The bridge to main (`src/preload/index.ts`). */
    api: HarmonyApi;
  }
}
