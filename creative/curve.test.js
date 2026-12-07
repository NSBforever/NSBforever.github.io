// Run: node creative/curve.test.js
// Lays a 3-column wall out like the page (1600x820 viewport, 112% wide, 10px gutters), bends it with curve(),
// projects it through the same perspective as .frames, and checks the wall stays one connected surface.
const assert = require('node:assert');
const curve = require('./curve.js');

const VW = 1600, VH = 820, P = 1400, R = 2 * Math.max(VW, VH), GAP = 10;
const W = (VW * 1.12 - 2 * GAP) / 3, H = W * 10.5 / 16;

// Same order as the CSS transform: rotateX, then rotateY, then translate. Returns the projected screen point.
function project(dx, dy, lx, ly) {
  const m = curve(dx, dy, R);
  let [x, y, z] = [lx, ly, 0];
  [y, z] = [y * Math.cos(m.rx) - z * Math.sin(m.rx), y * Math.sin(m.rx) + z * Math.cos(m.rx)];
  [x, z] = [x * Math.cos(m.ry) + z * Math.sin(m.ry), -x * Math.sin(m.ry) + z * Math.cos(m.ry)];
  [x, y, z] = [x + dx + m.x, y + dy + m.y, z + m.z];
  const k = P / (P - z);
  return [x * k, y * k];
}

// Centre tile is untouched; mirrored tiles mirror.
const c = curve(0, 0, R);
for (const v of Object.values(c)) assert.ok(Math.abs(v) < 1e-9, 'centre tile must not move');
const l = curve(-500, 300, R), r = curve(500, 300, R);
assert.ok(Math.abs(l.x + r.x) < 1e-9 && Math.abs(l.z - r.z) < 1e-9 && Math.abs(l.ry + r.ry) < 1e-9, 'left/right must mirror');

// Convex: further from the centre = further away, and never flipped past the clamp.
assert.ok(curve(800, 0, R).z < curve(400, 0, R).z && curve(400, 0, R).z < 0, 'edges must sit deeper than the centre');
assert.ok(Math.abs(curve(1e6, 0, R).ry) <= 1.2, 'far-off tiles must stay clamped');

// Gutters between every pair of neighbours in a 3x5 patch around the centre: open (no overlap), never a chasm.
const cols = [-1, 0, 1].map(i => i * (W + GAP)), rows = [-2, -1, 0, 1, 2].map(j => j * (H + GAP));
for (const dy of rows) for (let i = 0; i < 2; i++) {
  const g = project(cols[i + 1], dy, -W / 2, 0)[0] - project(cols[i], dy, W / 2, 0)[0];
  assert.ok(g > 0.4 * GAP && g < 1.6 * GAP, `column gutter ${g.toFixed(2)}px at row ${dy}`);
}
for (const dx of cols) for (let j = 0; j < 4; j++) {
  const g = project(dx, rows[j + 1], 0, -H / 2)[1] - project(dx, rows[j], 0, H / 2)[1];
  assert.ok(g > 0.4 * GAP && g < 1.6 * GAP, `row gutter ${g.toFixed(2)}px at column ${dx}`);
}

// Subtle, not a bubble: the outer column keeps at least 80% of the centre column's on-screen width.
const width = dx => project(dx, 0, W / 2, 0)[0] - project(dx, 0, -W / 2, 0)[0];
assert.ok(width(cols[2]) / width(0) > 0.8, 'fisheye too strong');

// The bent wall still covers the screen edge to edge (no black side bands).
assert.ok(project(cols[2], 0, W / 2, 0)[0] >= VW / 2, 'wall no longer reaches the screen edge');

console.log('curve.js: all geometry checks passed');
