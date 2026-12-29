/**
 * main.js — entry point. Renders content, then wires up interactions
 * and scroll animations.
 */
import { content } from './content.js';
import { renderAll } from './render.js';
import { initInteractions } from './interactions.js';
import { initScroll } from './scroll.js';
import { initHeroGL } from './hero-gl.js';
import { runIntro } from './intro.js';
import { syncProjects } from './github.js';

// Tells the watchdog in index.html that the scripts loaded
window.__portfolioStarted = true;
document.getElementById('load-error')?.remove();

const html = document.documentElement;
// Set by the inline script in index.html (motion is always on)
const reducedMotion = !html.classList.contains('motion-ok');

/** Run one start-up step; if it fails, log it and carry on so the rest of the page still works. */
const safely = (label, fn) => {
  try { fn(); } catch (err) { console.error(`${label} failed:`, err); }
};
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

// 0. Pull the latest public repos from GitHub (behind the intro loader; at most 3.5 s, cached 1 h)
await syncProjects(content);

// 1. Build the page from content.js
safely('Render', () => renderAll(content));

// 2. Pointer effects, counters, progress bar, skills circuit
safely('Interactions', () => initInteractions({ motion: !reducedMotion, finePointer }));

// 3. Scroll-triggered animations (falls back to static if needed)
safely('Scroll animations', () => initScroll({ motion: !reducedMotion }));

// 4. WebGL silk behind the hero (the CSS gradient stays if WebGL isn't available)
safely('Hero background', () => initHeroGL({ finePointer }));

// 5. Bubble intro loader (zooms into the page), then the hero entrance plays
runIntro({ motion: !reducedMotion })
  .catch((err) => console.warn('Intro skipped:', err))
  .then(() => Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1200))]))
  .then(() => requestAnimationFrame(() => html.classList.add('is-loaded')));
