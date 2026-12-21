// One place to decide how much a device can afford. Phones/tablets, Save-Data and low-memory/low-core devices get
// lighter rendering; desktops keep full quality. shortcut: UA-free heuristics (Safari lacks deviceMemory/connection), tune if a tier is wrong.
const nav = globalThis.navigator ?? {}, conn = nav.connection || {};   // no navigator under node:test
export const saveData = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
export const touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
export const lowEnd = saveData || (nav.deviceMemory || 8) <= 4 || (nav.hardwareConcurrency || 8) <= 4;
/** Pixel ratio to hand to renderer.setPixelRatio. */
export const pixelRatio = () => Math.min(devicePixelRatio, lowEnd ? 1 : touch ? 1.5 : 2);
