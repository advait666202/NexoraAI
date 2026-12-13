/** The one key stored on the device: a display preference, never financial data. */
export const THEME_STORAGE_KEY = "nexora-theme";

/**
 * Runs in <head> before first paint so a saved dark choice never flashes light (light is the default). Kept tiny
 * and dependency-free; any storage failure leaves the light default. It also marks full motion, so intro
 * elements can start hidden without a flash (a CSS failsafe shows them after four seconds regardless).
 * Server-safe module.
 */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}try{if(matchMedia("(prefers-reduced-motion: no-preference)").matches)document.documentElement.dataset.motion="full"}catch(e){}`;
