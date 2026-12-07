// Curved video wall: places a flat tile on one convex surface of radius R, seen from the viewport centre.
// dx, dy = tile centre minus viewport centre (px, unwarped layout). Returns the offset from its layout spot,
// its depth (negative = further away) and the tilt that keeps it tangent to the surface.
// Distances are kept as arc length, so the gutters stay the same width along the surface.
function curve(dx, dy, R) {
  const lim = 1.2; // rad; tiles further than this are far off-screen, so stop them flipping over
  const ax = Math.max(-lim, Math.min(lim, dx / R)), ay = Math.max(-lim, Math.min(lim, dy / R));
  return {
    x: R * Math.sin(ax) - dx,
    y: R * Math.sin(ay) - dy,
    z: R * (Math.cos(ax) * Math.cos(ay) - 1),
    ry: ax,  // rotateY: right-hand tiles turn their outer edge away
    rx: -ay, // rotateX: upper tiles tip their top edge away
  };
}
if (typeof module === 'object') module.exports = curve;
