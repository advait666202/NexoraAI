/** The one key stored on the device: a display preference, never financial data. */
export const THEME_STORAGE_KEY = "nexora-theme";

/**
 * Runs in <head> before first paint so a saved dark choice never flashes light (light is the default). Kept tiny
 * and dependency-free; any storage failure leaves the light default. Server-safe module.
 */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;
