/**
 * hero-gl.js — the hero's WebGL background: slow folds of silk in the site's palette.
 * They bend toward the pointer and gather as the hero scrolls away.
 *
 * One fragment shader on one triangle, no library. Kept cheap on purpose:
 *  - drawn at under half resolution (the image is soft, so the upscale doesn't show)
 *  - capped at about 30 draws a second, and stopped while the hero is off screen
 *  - if draws still come too slowly, it holds the current frame instead of animating
 * Without WebGL (or on software rendering) the canvas is removed and the CSS gradient
 * underneath (.hero__fallback) shows instead.
 */

const SCALE = 0.45;       // canvas pixels per CSS pixel
const FRAME = 1000 / 31;  // ms between draws

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';

const FRAG = `
precision highp float;
uniform vec2 uRes, uMouse;   // uMouse: 0..1, y up
uniform float uTime, uScroll;

const vec3 GREEN = vec3(.043, .149, .141);
const vec3 TEAL  = vec3(.075, .285, .262);
const vec3 BORDO = vec3(.424, .082, .118);
const vec3 CREAM = vec3(.961, .855, .749);

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - .5) * vec2(aspect, 1.) * 2.1;
  vec2 m = (uMouse - .5) * vec2(aspect, 1.) * 2.1;

  // The pointer pushes the cloth around it
  vec2 d = p - m;
  float near = exp(-dot(d, d) * 1.4);
  p += d * near * .38;

  // Folding: each pass bends the plane by a sine of the other axis
  float t = uTime * .11;
  p = mat2(.88, .48, -.48, .88) * p;
  p.y += uScroll * .9;
  for (float i = 1.; i < 5.; i++) {
    p.x += .62 / i * sin(i * 1.35 * p.y + t * 1.3 + i * 1.7);
    p.y += .48 / i * cos(i * 1.20 * p.x - t + i * .9);
  }
  float fold = .5 + .5 * sin(p.x * 3.1 + p.y * 2.2);
  float sheen = pow(fold, 5.);

  // Green cloth: near-black in the valleys, teal where it catches the light
  vec3 col = mix(GREEN * .62, GREEN * 1.25, fold);
  col = mix(col, TEAL, sheen * .7);

  // Bordo shows through low down and at the sides, clear of the bordo half of the big word
  float sides = smoothstep(.12, .5, abs(uv.x - .5));
  float low = smoothstep(.62, .12, uv.y);
  float body = smoothstep(.25, .95, .5 + .5 * sin(p.y * 1.5 - p.x * .4 + 1.2));
  col = mix(col, BORDO * (.45 + .6 * fold), body * (.1 + .75 * low * sides + .22 * sides));

  // A cream edge on the tightest folds: up the middle behind the photo, and near the pointer
  float mid = exp(-pow((uv.x - .5) * 3., 2.)) * smoothstep(.2, .8, uv.y);
  col = mix(col, CREAM, pow(fold, 14.) * (.05 + .2 * mid + .16 * near));

  // Settle into the page colour at the bottom edge, and as the hero scrolls out
  col = mix(GREEN, col, smoothstep(0., .3, uv.y) * (1. - .55 * uScroll));

  // A little grain, which also keeps the dark gradients from banding
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 70.;
  gl_FragColor = vec4(col, 1.);
}`;

export function initHeroGL({ finePointer }) {
  const hero = document.querySelector('.hero');
  const canvas = hero?.querySelector('.hero__canvas');
  if (!canvas) return;

  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, stencil: false,
    powerPreference: 'low-power', failIfMajorPerformanceCaveat: true,
  });
  if (!gl) { canvas.remove(); return; }

  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'p');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Hero shader failed:', gl.getProgramInfoLog(program));
    canvas.remove();
    return;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['uRes', 'uMouse', 'uTime', 'uScroll'].map((n) => [n, gl.getUniformLocation(program, n)]));

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = { x: 0.62, y: 0.6, tx: 0.62, ty: 0.6 };
  let time = 20, last = 0, frame = 0, onScreen = true, slow = 0, frozen = still, lost = false;
  let heroHeight = hero.offsetHeight;

  const draw = () => {
    if (lost) return;
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform2f(u.uMouse, mouse.x, mouse.y);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uScroll, Math.min(scrollY / heroHeight, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const dt = now - last;
    if (dt < FRAME) return;
    last = now;
    // Repeatedly under 15 draws a second: this device can't afford it, so hold the frame
    slow = dt > 66 && dt < 1000 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 30) { frozen = true; sync(); return; }

    time += Math.min(dt, 100) / 1000;
    mouse.x += (mouse.tx - mouse.x) * 0.09;
    mouse.y += (mouse.ty - mouse.y) * 0.09;
    draw();
  };

  /** Run the loop only while it can be seen. */
  const sync = () => {
    cancelAnimationFrame(frame);
    if (onScreen && !frozen && !lost && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  new ResizeObserver(() => {
    heroHeight = hero.offsetHeight;
    canvas.width = Math.ceil(hero.offsetWidth * SCALE);
    canvas.height = Math.ceil(heroHeight * SCALE);
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
  }).observe(hero);
  new IntersectionObserver((entries) => { onScreen = entries.at(-1).isIntersecting; sync(); }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  canvas.addEventListener('webglcontextlost', () => { lost = true; sync(); canvas.remove(); });

  if (finePointer && !still) {
    // Depth: the word and the photo drift opposite ways (eased by a CSS transition on `translate`)
    const photo = hero.querySelector('.hero__photo');
    const word = hero.querySelector('.hero__word');
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      const dx = (e.clientX - r.left) / r.width - 0.5;
      const dy = (e.clientY - r.top) / r.height - 0.5;
      mouse.tx = dx + 0.5;
      mouse.ty = 0.5 - dy;
      photo.style.translate = `${dx * 14}px ${dy * 8}px`;
      word.style.translate = `${dx * -22}px ${dy * -8}px`;
    }, { passive: true });
    hero.addEventListener('pointerleave', () => {
      photo.style.translate = word.style.translate = '';
    });
  }
}
