export const LIVE_MODULE_ID: Record<string, string>;
export const LIVE_PRESETS: Record<string, Record<string, any>>;
export const LIVE_ENTRIES: Record<string, { hint: string; preset: string }>;
export function loadLiveModule(id: string): any;
