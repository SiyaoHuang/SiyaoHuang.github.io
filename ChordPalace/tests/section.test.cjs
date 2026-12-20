/* Run with node --test tests/section.test.cjs. No installation needed. */
const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm"),
  path = require("node:path");
const env = vm.createContext({ console, AbortController });
for (const f of ["three.min.js", "section.js"])
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), env);
const {
  THREE: T,
  Chord: { Section: S },
} = env;
const p = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  plane = (a, b, c, d = 0) => new T.Plane(p(a, b, c).normalize(), d);
function volume(g) {
  const vertices = g.attributes.position,
    index = g.index.array;
  const a = p(),
    b = p(),
    c = p();
  let vol = 0;
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(vertices, index[i]);
    b.fromBufferAttribute(vertices, index[i + 1]);
    c.fromBufferAttribute(vertices, index[i + 2]);
    vol += a.dot(b.cross(c)) / 6;
  }
  return vol;
}
function testCut(g, clip, area) {
  const source = volume(g),
    halves = S.split(g, clip, [78, 1, 1]);
  assert.ok(halves);
  const delta = Math.abs(volume(halves[0]) + volume(halves[1]) - source);
  assert.ok(delta < Math.max(source * 2e-5, 1e-6), `volume changed by ${delta}`);
  halves.forEach((half, i) => {
    const { position, normal, surface } = half.attributes;
    const side = i ? 1 : -1;
    for (let k = 0; k < position.count; k++) {
      const d = clip.distanceToPoint(p().fromBufferAttribute(position, k));
      assert.ok(side * d >= -1.2e-6);
      if (surface.getX(k) === 78) {
        assert.ok(Math.abs(d) < 1.2e-6);
        assert.ok(clip.normal.dot(p().fromBufferAttribute(normal, k)) * side < -0.999);
      }
    }
    const stats = half.userData.section;
    assert.ok(stats.area > 0 && stats.triangles > 0);
    if (area !== undefined) assert.ok(Math.abs(stats.area - area) < 0.0001);
  });
  return halves;
}
test("axis aligned, oblique and through shared vertices", () => {
  const g = new T.BoxGeometry(2, 2, 2);
  testCut(g, plane(1, 0, 0), 4);
  testCut(g, plane(1, 1, 0), 4 * Math.SQRT2);
  testCut(g, plane(1, -0.11, 0.52, 0.551));
  testCut(new T.BoxGeometry(2, 2, 2, 4, 4, 4), plane(0, 1, 0), 4);
  assert.equal(S.split(g, plane(1, 0, 0, -2)), null);
});
test("closed caps preserve holes in annular surfaces", () => {
  const g = new T.TorusGeometry(2, 0.52, 16, 48);
  testCut(g, plane(0, 0, 1), (Math.PI * (2.52 ** 2 - 1.48 ** 2) * Math.sin(Math.PI / 24)) / (Math.PI / 24));
});
test("successive cuts conserve volume and keep UVs finite", () => {
  const original = new T.SphereGeometry(1.7, 33, 20);
  let pieces = [original];
  for (const n of [plane(0.98, 0.53, 0.38, 0.25), plane(0, -0.91, 0.23), plane(-0.38, 0.89, 0.75, -0.1)]) {
    pieces = pieces.flatMap((g) => S.split(g, n) || [g]);
    for (const g of pieces) assert.ok(g.attributes.uv.array.every(Number.isFinite));
    assert.ok(Math.abs(pieces.reduce((s, g) => s + volume(g), 0) - volume(original)) < 0.0001);
  }
  assert.equal(pieces.length, 8);
});
test("perspective projection pins the bevel, hit and every cap vertex to the preview line", () => {
  let worst = 0,
    count = 0;
  for (const [w, h] of [
    [1440, 900],
    [1920, 1080],
    [390, 844],
  ]) {
    const camera = new T.PerspectiveCamera(73, w / h, 0.05, 240);
    camera.position.set(-26.3, 1.62, 72);
    camera.rotation.set(0.38, 1.27, -0.24, "YXZ");
    camera.updateMatrixWorld();
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36,
        off = ((i % 5) - 2) * 0.05 * Math.min(w, h);
      const mid = { x: w * 0.5 - Math.sin(a) * off, y: h * 0.5 + Math.cos(a) * off };
      const at = (t) => ({ x: mid.x + t * Math.cos(a), y: mid.y + t * Math.sin(a) });
      const cut = new S.Stroke(camera, w, h, at(-94), at(94), true);
      for (let k = 0; k <= 8; k++) {
        const { rotation, hilt } = cut.pose(k / 8);
        for (let j = 0; j <= 10; j++) {
          const point = p(0.04 * (j / 10) ** 2, j / 10, 0)
            .applyQuaternion(rotation)
            .add(hilt)
            .applyMatrix4(camera.matrixWorld);
          if (point.clone().sub(cut.eye).dot(cut.view) > 0.08) worst = Math.max(worst, cut.error(point));
        }
      }
      const mesh = new T.Mesh(new T.BoxGeometry(0.75, 2.2, 1));
      mesh.quaternion.setFromEuler(new T.Euler(a, 0.77, -0.2));
      mesh.scale.set(1.2, 0.88, 1.05);
      mesh.position.copy(cut.eye).addScaledVector(cut.aim, 2.3);
      mesh.updateMatrixWorld();
      const hit = S.trace(mesh, cut, 4);
      assert.ok(hit);
      worst = Math.max(worst, cut.error(hit.point));
      for (const g of S.split(mesh.geometry, S.inLocal(mesh, cut.plane))) {
        for (let j = 0; j < g.attributes.position.count; j++) {
          if (g.attributes.surface.getX(j) !== 35) continue;
          count++;
          worst = Math.max(
            worst,
            cut.error(p().fromBufferAttribute(g.attributes.position, j).applyMatrix4(mesh.matrixWorld)),
          );
        }
      }
    }
  }
  console.log({ capVertices: count, maxPixelError: worst });
  assert.ok(count > 1000 && worst < 0.001);
});
test("a short drawn segment stops at the guide and cannot hit a different object along its extension", () => {
  const camera = new T.PerspectiveCamera(65, 1.6, 0.045, 268);
  const cut = new S.Stroke(camera, 1440, 900, { x: 696, y: 450 }, { x: 725, y: 450 }, true);
  const mesh = new T.Mesh(new T.BoxGeometry(0.032, 0.41, 0.081), new T.MeshBasicMaterial());
  mesh.position.set(0.126, 0, -2.3);
  assert.equal(S.trace(mesh, cut, 4), null);
  mesh.position.x = 0;
  assert.ok(S.trace(mesh, cut, 4));
  mesh.position.set(0, 0, -7);
  assert.equal(S.trace(mesh, cut, 4), null);
  mesh.position.set(0, 0, -2);
  mesh.visible = false;
  assert.equal(S.trace(mesh, cut, 4), null);
});
