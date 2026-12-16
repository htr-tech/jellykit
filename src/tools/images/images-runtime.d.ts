export const LIVE_MODULE_ID: Record<string, string>;
export const LIVE_ENTRIES: Record<string, { impl?: string; preset?: string; hint?: string; name?: string; description?: string }>;
export const LIVE_PRESETS: Record<string, any>;
export function loadLiveModule(id: string): any;
