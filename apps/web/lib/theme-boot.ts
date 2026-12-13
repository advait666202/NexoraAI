/** The one key stored on the device: a display preference, never financial data. */
export const THEME_STORAGE_KEY = "nexora-theme";

/**
 * Runs in <head> before first paint so a saved light choice never flashes dark (dark is the default, design.md 2.0). Kept tiny
 * and dependency-free; any storage failure leaves the dark default. Server-safe module.
 */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;
