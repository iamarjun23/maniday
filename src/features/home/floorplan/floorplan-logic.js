// Pure logic for the floor plan story, shared by the scene, the walk mode and the tests. Plan metres (see floorplan.json).
const c01 = t => Math.min(1, Math.max(0, t));

/** Build progress s (0..6, one unit per process card) -> how far each stage has got, each 0..1. */
export function phases(s) {
  return { paper: c01(s / .6), draw: c01(s - 1), stamp: c01((s - 2.2) / .5), rise: c01(s - 4), furnish: c01(s - 5) };
}

/** What the walker bumps into: walls and solid furniture, padded by the walker's radius r. */
export function solidBoxes(plan, r = .25) {
  const walls = plan.walls.map(([x1, z1, x2, z2, t]) => ({
    x0: Math.min(x1, x2) - t / 2 - r, x1: Math.max(x1, x2) + t / 2 + r,
    z0: Math.min(z1, z2) - t / 2 - r, z1: Math.max(z1, z2) + t / 2 + r }));
  const items = plan.items.filter(i => i.solid).map(({ rect: [a, b, c, d] }) => ({ x0: a - r, z0: b - r, x1: c + r, z1: d + r }));
  return [...walls, ...items];
}

export const blocked = (x, z, boxes) => boxes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

/** Move by (dx, dz), one axis at a time, so a walker pressed against a wall slides along it. */
export function slide(x, z, dx, dz, boxes) {
  if (!blocked(x + dx, z, boxes)) x += dx;
  if (!blocked(x, z + dz, boxes)) z += dz;
  return { x, z };
}

/** The closest point to (x, z) the walker can stand on, searching outward in 0.1 m rings (the point itself if free). */
export function nearestFree(x, z, boxes) {
  for (let r = 0; r <= 3; r += .1) for (let k = 0, n = Math.max(1, Math.round(r * 40)); k < n; k++) {
    const a = 2 * Math.PI * k / n, p = { x: x + r * Math.cos(a), z: z + r * Math.sin(a) };
    if (!blocked(p.x, p.z, boxes)) return p;
  }
  return { x, z };
}
