/* Chord Palace | geometry shared by blade, actors, scenery and detached parts. */
var Chord = globalThis.Chord || {};
Chord.Section = (() => {
  "use strict";
  const {
    Vector2,
    Vector3,
    Matrix4,
    Quaternion,
    Plane,
    Box3,
    BufferAttribute,
    BufferGeometry,
    Mesh,
    Group,
    ShapeUtils,
  } = THREE;
  const v = (x, y, z) => new Vector3(x, y, z);
  const clamp = THREE.MathUtils.clamp;
  const EPS = 1e-6;

  // CSS pixels, with Y pointing down. Two rays through the requested line
  // define ONE plane through the eye, including for a stroke off the reticle.
  // It is frozen on release and reused for every contact in the swing.
  class Stroke {
    constructor(camera, width, height, a, b, focus = false) {
      if (Math.hypot(a.x - b.x, a.y - b.y) < 0.01) throw new RangeError("A stroke needs a direction");
      this.width = width;
      this.height = height;
      this.start = new Vector2(a.x, a.y);
      this.end = new Vector2(b.x, b.y);
      this.mid = this.start.clone().lerp(this.end, 0.5);
      this.span = this.start.distanceTo(this.end);
      this.dir = this.end.clone().sub(this.start).normalize();
      this.focus = focus;
      camera.updateMatrixWorld();
      this.eye = camera.position.clone();
      this.rotation = camera.quaternion.clone();
      this.vp = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const ray = (p) =>
        v((p.x * 2) / width - 1, 1 - (p.y * 2) / height, 0.5).applyMatrix4(camera.projectionMatrixInverse);
      const r0 = ray(a),
        r1 = ray(b);
      this.side = r1.clone().sub(r0).normalize();
      this.localAim = ray(this.mid).normalize();
      this.localNormal = this.side.clone().cross(r0).normalize();
      this.forward = this.localNormal.clone().cross(this.side).normalize();
      this.axis = this.side.clone().applyQuaternion(this.rotation);
      this.normal = this.localNormal.clone().applyQuaternion(this.rotation);
      this.aim = this.localAim.clone().applyQuaternion(this.rotation);
      this.view = v(0, 0, -1).applyQuaternion(this.rotation);
      this.plane = new Plane().setFromNormalAndCoplanarPoint(this.normal, this.eye);
      this.extent = focus ? this.span * 0.5 + 3 : Math.min(width * 0.43, height * 0.62);
    }
    pixel(p, out = new Vector2()) {
      const clip = p.clone().applyMatrix4(this.vp);
      return out.set((clip.x + 1) * 0.5 * this.width, (1 - clip.y) * 0.5 * this.height);
    }
    error(p) {
      const xy = this.pixel(p).sub(this.start);
      return Math.abs(this.dir.x * xy.y - this.dir.y * xy.x);
    }
    // Local X is the bevel and local Y the length of the blade. Both live
    // in the slash plane; there is no independent wrist offset at impact.
    get pull() {
      return this.riposte || this.dir.x > 0.21 || (Math.abs(this.dir.x) <= 0.21 && this.dir.y > 0);
    }
    pose(t) {
      // Turn the tip ahead of the wrist. A symmetric, end-on sweep
      // would hide the edge behind the pommel at the contact frame.
      // When cutting towards the weapon shoulder, pull the blade back.
      // Crossing the whole forearm over the face would hide the cut.
      const pull = this.pull;
      const motion = pull ? 1 - t : t,
        sign = pull ? -1 : 1;
      const a = sign * (0.016 + 1.447 * motion);
      // For short strokes in a corner the weapon must pass through the
      // middle of the gesture, not merely hit its infinite extension.
      const aimSide = this.localAim.clone().cross(this.localNormal).normalize();
      const y = this.localAim.clone().multiplyScalar(Math.cos(a)).addScaledVector(aimSide, Math.sin(a));
      const x = aimSide.clone().multiplyScalar(Math.cos(a)).addScaledVector(this.localAim, -Math.sin(a));
      const rotation = new Quaternion().setFromRotationMatrix(
        new Matrix4().makeBasis(x, y, this.localNormal),
      );
      const hilt = this.localAim
        .clone()
        .multiplyScalar(0.55 + 0.084 * Math.sin(t * Math.PI))
        .addScaledVector(
          aimSide,
          sign * (-0.454 + 0.19 * motion + 0.147 * motion ** 2 + 0.127 * motion ** 4),
        );
      return { rotation, hilt };
    }
  }

  // A wound always follows its actual bone. Transforms are applied to the
  // whole plane (including its constant), not just to a hit direction.
  const inLocal = (mesh, plane) => plane.clone().applyMatrix4(new Matrix4().copy(mesh.matrixWorld).invert());
  const localBox = (g) => {
    if (!g.boundingBox) g.computeBoundingBox();
    return g.boundingBox;
  };
  function boundsSide(geo, plane) {
    const box = localBox(geo),
      n = plane.normal;
    const mid = box.getCenter(v()),
      r = box.getSize(v());
    const distance = plane.distanceToPoint(mid),
      radius = 0.5 * (Math.abs(n.x * r.x) + Math.abs(n.y * r.y) + Math.abs(n.z * r.z));
    return distance > radius - EPS ? 1 : distance < -radius + EPS ? -1 : 0;
  }
  // Every drawable stores these attributes, including room pieces. The
  // solid number is topological and separate from UVs, so a robe keeps its
  // weave, a window its lattice, and touching objects do not share a cap.
  const batches = new WeakMap();
  // Store contiguous complete solids from the loom. The ranges depend
  // only on topology. Use live positions for jaws and simulated silk.
  function indexSolids(geo) {
    const ids = geo.attributes.solid.array,
      indices = geo.index.array;
    const ranges = [];
    let j = 0;
    for (let from = 0; from < ids.length;) {
      const id = ids[from];
      let to = from + 1;
      while (to < ids.length && ids[to] === id) to++;
      const start = j;
      while (j < indices.length && indices[j] >= from && indices[j] < to) j++;
      if (start === j || j % 3 !== 0) return;
      ranges.push({ from, to, start, end: j });
      from = to;
    }
    if (j === indices.length && ranges.length > 1) batches.set(geo, ranges);
  }
  function attributes(g) {
    const { position, normal, uv, surface, solid } = g.attributes;
    return {
      p: position.array,
      n: normal.array,
      t: uv?.array,
      c: surface?.array,
      ids: solid?.array,
      index: g.index?.array,
      count: position.count,
    };
  }
  function distances(a, plane) {
    const { x, y, z } = plane.normal,
      d = new Float64Array(a.count),
      p = a.p;
    for (let i = 0, k = 0; i < d.length; i++, k += 3) {
      const value = x * p[k] + y * p[k + 1] + z * p[k + 2] + plane.constant;
      d[i] = Math.abs(value) < EPS ? 0 : value;
    }
    return d;
  }
  function crossing(a, d, i, j, p) {
    const u = d[i] / (d[i] - d[j]);
    i *= 3;
    j *= 3;
    return p.set(
      a.p[i] + (a.p[j] - a.p[i]) * u,
      a.p[i + 1] + (a.p[j + 1] - a.p[i + 1]) * u,
      a.p[i + 2] + (a.p[j + 2] - a.p[i + 2]) * u,
    );
  }
  // Collect signed intersection *segments*, including the closest point on
  // their interiors. Choosing a nearby vertex alone misses large triangles.
  function trace(root, stroke, range, ignore = () => false, touched = null) {
    let best = Infinity,
      hit = null;
    const aWorld = v(),
      bWorld = v(),
      aPix = new Vector2(),
      bPix = new Vector2();
    const dir = stroke.dir;
    root.updateWorldMatrix(true, true);
    root.traverseVisible((mesh) => {
      if (!mesh.isMesh || ignore(mesh) || mesh.userData.noCut) return;
      const g = mesh.geometry,
        plane = inLocal(mesh, stroke.plane);
      if (boundsSide(g, plane)) return;
      const a = attributes(g),
        d = distances(a, plane),
        idx = a.index;
      const count = idx?.length ?? a.count;
      for (let k = 0; k < count; k += 3) {
        const i = idx ? idx[k] : k,
          j = idx ? idx[k + 1] : k + 1,
          l = idx ? idx[k + 2] : k + 2;
        if ((d[i] > 0 && d[j] > 0 && d[l] > 0) || (d[i] < 0 && d[j] < 0 && d[l] < 0)) continue;
        let num = 0;
        for (let e = 0; e < 3; e++) {
          const m = e === 0 ? i : e === 1 ? j : l,
            q = e === 0 ? j : e === 1 ? l : i;
          const p = num ? bWorld : aWorld;
          if (d[m] === 0) p.fromArray(a.p, 3 * m);
          else if (d[m] * d[q] < 0) crossing(a, d, m, q, p);
          else continue;
          num++;
        }
        if (num !== 2) continue;
        aWorld.applyMatrix4(mesh.matrixWorld);
        bWorld.applyMatrix4(mesh.matrixWorld);
        const za = stroke.view.dot(aWorld) - stroke.view.dot(stroke.eye);
        const zb = stroke.view.dot(bWorld) - stroke.view.dot(stroke.eye);
        if (Math.max(za, zb) < 0.06 || Math.min(za, zb) > range) continue;
        if (za < 0.055) aWorld.lerp(bWorld, (0.055 - za) / (zb - za));
        if (zb < 0.055) bWorld.lerp(aWorld, (0.055 - zb) / (za - zb));
        stroke.pixel(aWorld, aPix).sub(stroke.mid);
        stroke.pixel(bWorld, bPix).sub(stroke.mid);
        const f0 = aPix.dot(dir),
          f1 = bPix.dot(dir);
        const t = clamp(f0 / (f0 - f1 || 1), 0, 1),
          lateral = Math.abs(f0 + (f1 - f0) * t);
        if (lateral > stroke.extent) continue;
        const u = (t * Math.max(0.055, za)) / ((1 - t) * Math.max(0.055, zb) + t * Math.max(0.055, za));
        aWorld.lerp(bWorld, u);
        const depth = aWorld.distanceTo(stroke.eye);
        const cost = depth + (lateral / stroke.height) * (stroke.focus ? Math.max(4, depth * 2) : 1.8);
        if (touched && depth <= range) touched.add(mesh);
        if (depth <= range && cost < best) {
          best = cost;
          hit = { mesh, point: aWorld.clone(), depth, cost, lateral };
        }
      }
    });
    return hit;
  }

  // Typed buffers grow only for the fringe of a cut and its cap. All
  // whole triangles keep their indexed topology. No triangle soup copies.
  class Half {
    constructor(verts, indexCount, sourceCount) {
      this.p = new Float32Array(3 * verts);
      this.n = new Float32Array(3 * verts);
      this.t = new Float32Array(2 * verts);
      this.c = new Float32Array(3 * verts);
      this.ids = new Uint32Array(verts);
      this.idx = new Uint32Array(indexCount);
      this.remap = new Int32Array(sourceCount).fill(-1);
      this.size = 0;
      this.length = 0;
      this.edges = new Map();
      this.shared = new Map();
    }
    // Copy whole, unaffected clusters using typed-array runs. No new
    // intersection, per-vertex remapping or cap work for those clusters.
    appendGroup(a, from, to, start, end) {
      if (this.size + to - from > this.ids.length || this.length + end - start > this.idx.length)
        return false;
      const delta = this.size - from;
      this.p.set(a.p.subarray(from * 3, to * 3), this.size * 3);
      this.n.set(a.n.subarray(from * 3, to * 3), this.size * 3);
      this.t.set(a.t.subarray(from * 2, to * 2), this.size * 2);
      this.c.set(a.c.subarray(from * 3, to * 3), this.size * 3);
      this.ids.set(a.ids.subarray(from, to), this.size);
      this.size += to - from;
      for (let i = start; i < end; i++) this.idx[this.length++] = a.index[i] + delta;
      return true;
    }
    reserve() {
      if (this.size < this.ids.length) return;
      for (const key of ["p", "n", "t", "c", "ids"]) {
        const a = this[key],
          b = new a.constructor(a.length * 2);
        b.set(a);
        this[key] = b;
      }
    }
    triangle(i, j, k) {
      if (i === j || i === k || j === k) return;
      if (this.length + 3 > this.idx.length) {
        const larger = new Uint32Array(this.idx.length * 2);
        larger.set(this.idx);
        this.idx = larger;
      }
      this.idx[this.length++] = i;
      this.idx[this.length++] = j;
      this.idx[this.length++] = k;
    }
    copy(a, i) {
      if (this.remap[i] !== -1) return this.remap[i];
      this.reserve();
      const v = this.size++,
        f = 3 * i,
        w = 3 * v;
      this.remap[i] = v;
      for (let j = 0; j < 3; j++) {
        this.p[w + j] = a.p[f + j];
        this.n[w + j] = a.n[f + j];
        this.c[w + j] = a.c?.[f + j] ?? 0;
      }
      this.t[2 * v] = a.t?.[2 * i] ?? 0;
      this.t[2 * v + 1] = a.t?.[2 * i + 1] ?? 0;
      this.ids[v] = a.ids?.[i] ?? 0;
      return v;
    }
    intersection(a, d, i, j) {
      const key = Math.min(i, j) * a.count + Math.max(i, j);
      const existing = this.shared.get(key);
      if (existing !== undefined) return existing;
      this.reserve();
      const k = this.size++,
        u = d[i] / (d[i] - d[j]);
      this.shared.set(key, k);
      for (let r = 0; r < 3; r++) {
        const x = 3 * i + r,
          y = 3 * j + r;
        this.p[3 * k + r] = a.p[x] + u * (a.p[y] - a.p[x]);
        this.n[3 * k + r] = a.n[x] + u * (a.n[y] - a.n[x]);
        this.c[3 * k + r] = a.c?.[x] ?? 0;
      }
      if (a.t)
        for (let r = 0; r < 2; r++)
          this.t[2 * k + r] = a.t[i * 2 + r] + u * (a.t[j * 2 + r] - a.t[i * 2 + r]);
      this.ids[k] = a.ids?.[i] ?? 0;
      return k;
    }
    edge(i, j) {
      const id = this.ids[i];
      if (!this.edges.has(id)) this.edges.set(id, []);
      this.edges.get(id).push(i, j);
    }
    build() {
      if (this.length === 0) return null;
      const g = new BufferGeometry();
      for (const [key, a, n] of [
        ["position", this.p, 3],
        ["normal", this.n, 3],
        ["uv", this.t, 2],
        ["surface", this.c, 3],
        ["solid", this.ids, 1],
      ])
        g.setAttribute(key, new BufferAttribute(a.subarray(0, this.size * n), n));
      g.setIndex(new BufferAttribute(this.idx.subarray(0, this.length), 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return g;
    }
  }

  // Weld boundary segments by position, across UV and hard-normal seams.
  // Remove edges with geometry on both sides (the cut may hit a vertex or
  // run along a complete row). Keep disjoint loops disjoint.
  function contours(half, edges, origin, x, y) {
    const points = [],
      points2 = [],
      keys = new Map(),
      neighbors = [],
      lookup = new Map();
    function node(i) {
      if (lookup.has(i)) return lookup.get(i);
      const p = v().fromArray(half.p, i * 3);
      const key = Math.round(p.x * 1e5) + "," + Math.round(p.y * 1e5) + "," + Math.round(p.z * 1e5);
      if (!keys.has(key)) {
        keys.set(key, points.length);
        points.push(p);
        const relative = p.clone().sub(origin);
        points2.push(new Vector2(relative.dot(x), relative.dot(y)));
        neighbors.push(new Set());
      }
      const id = keys.get(key);
      lookup.set(i, id);
      return id;
    }
    function unlink(a, b) {
      neighbors[a].delete(b);
      neighbors[b].delete(a);
    }
    for (let j = 0; j < edges.length; j += 2) {
      const a = node(edges[j]),
        b = node(edges[j + 1]);
      if (a === b) continue;
      if (neighbors[a].has(b)) unlink(a, b);
      else {
        neighbors[a].add(b);
        neighbors[b].add(a);
      }
    }
    const loops = [];
    for (let start = 0; start < points.length; start++) {
      while (neighbors[start].size) {
        const ids = [start];
        let a = start,
          b = neighbors[a].values().next().value;
        while (b !== undefined) {
          unlink(a, b);
          if (b === start) break;
          ids.push(b);
          a = b;
          b = neighbors[a].values().next().value;
        }
        if (b !== start || ids.length < 3) continue;
        const polygon = ids.map((i) => points2[i]);
        const area = Math.abs(ShapeUtils.area(polygon));
        if (area < 1e-10) continue;
        loops.push({ points: ids.map((i) => points[i]), polygon, area });
      }
    }
    return loops;
  }
  function inside(p, vertices) {
    let odd = false;
    for (let j = 0, k = vertices.length - 1; j < vertices.length; k = j++) {
      const a = vertices[j],
        b = vertices[k];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
    }
    return odd;
  }
  function caps(half, plane, sign, material) {
    const normal = plane.normal.clone().multiplyScalar(sign);
    const x = v()
      .crossVectors(Math.abs(normal.y) < 0.9 ? v(0, 1, 0) : v(0, 0, 1), normal)
      .normalize();
    const y = v().crossVectors(normal, x),
      origin = plane.coplanarPoint(v());
    let triangles = 0,
      area = 0;
    for (const [id, edges] of half.edges) {
      const loops = contours(half, edges, origin, x, y).sort((a, b) => b.area - a.area);
      for (let j = 0; j < loops.length; j++) {
        const loop = loops[j];
        loop.holes = [];
        loop.depth = 0;
        for (let k = j - 1; k >= 0; k--)
          if (inside(loop.polygon[0], loops[k].polygon)) {
            loop.depth = loops[k].depth + 1;
            if (loop.depth % 2) loops[k].holes.push(loop);
            break;
          }
      }
      for (const loop of loops) {
        if (loop.depth % 2) continue;
        const base = half.size;
        const code = typeof material === "function" ? material(half.c[edges[0] * 3], id) : material;
        for (const contour of [loop, ...loop.holes]) {
          for (let k = 0; k < contour.points.length; k++) {
            const p = contour.points[k],
              uv = contour.polygon[k];
            half.reserve();
            const i = half.size++;
            p.toArray(half.p, 3 * i);
            normal.toArray(half.n, 3 * i);
            uv.toArray(half.t, 2 * i);
            half.c.set(code, 3 * i);
            half.ids[i] = id;
          }
        }
        const faces = ShapeUtils.triangulateShape(
          loop.polygon,
          loop.holes.map((h) => h.polygon),
        );
        for (const [a, b, c] of faces) half.triangle(base + a, base + b, base + c);
        area += loop.area - loop.holes.reduce((n, l) => n + l.area, 0);
        triangles += faces.length;
      }
    }
    return { area, triangles };
  }
  function split(g, plane, material = [35, 0, 0]) {
    const a = attributes(g),
      d = distances(a, plane),
      idx = a.index,
      count = idx?.length ?? a.count;
    let positives = 0;
    for (let i = 0; i < d.length; i++) if (d[i] > 0) positives++;
    if (!positives || positives === a.count) return null;
    const halves = [a.count - positives, positives].map(
      (num) => new Half(num + Math.max(64, num >> 3), Math.ceil(num * 6) + 192, a.count),
    );
    const vertices = new Int32Array(4),
      border = new Int32Array(4);
    const runs = batches.get(g);
    let cursor = 0;
    for (let i = 0; i < count; i += 3) {
      if (runs && cursor < runs.length && i === runs[cursor].start) {
        const r = runs[cursor++];
        const first = d[r.from];
        let v = r.from;
        if (first !== 0) while (v < r.to && d[v] * first > 0) v++;
        if (v === r.to && halves[+(first > 0)].appendGroup(a, r.from, r.to, r.start, r.end)) {
          i = r.end - 3;
          continue;
        }
      }
      const j = idx ? idx[i] : i,
        k = idx ? idx[i + 1] : i + 1,
        l = idx ? idx[i + 2] : i + 2;
      const min = Math.min(d[j], d[k], d[l]),
        max = Math.max(d[j], d[k], d[l]);
      if (min > 0 || max < 0) {
        const h = halves[+(min > 0)];
        h.triangle(h.copy(a, j), h.copy(a, k), h.copy(a, l));
        continue;
      }
      if (max === 0 && min === 0) {
        const h = halves[+(plane.normal.dot(v().fromArray(a.n, 3 * j)) < 0)];
        h.triangle(h.copy(a, j), h.copy(a, k), h.copy(a, l));
        continue;
      }
      for (let side = 0; side < 2; side++) {
        const h = halves[side],
          sign = side ? 1 : -1;
        if (side ? max <= 0 : min >= 0) continue;
        let size = 0,
          on = 0;
        for (let t = 0; t < 3; t++) {
          const r = t === 0 ? j : t === 1 ? k : l,
            s = t === 0 ? k : t === 1 ? l : j;
          if (d[r] * sign >= 0) {
            const n = h.copy(a, r);
            vertices[size++] = n;
            if (!d[r]) border[on++] = n;
          }
          if (d[r] * d[s] < 0) vertices[size++] = border[on++] = h.intersection(a, d, r, s);
        }
        if (on === 2) h.edge(border[0], border[1]);
        if (size >= 3) h.triangle(vertices[0], vertices[1], vertices[2]);
        if (size === 4) h.triangle(vertices[0], vertices[2], vertices[3]);
      }
    }
    if (halves.some((h) => !h.length)) return null;
    return halves.map((h, i) => {
      const stats = caps(h, plane, i ? -1 : 1, material),
        geometry = h.build();
      geometry.userData.section = stats;
      return geometry;
    });
  }
  return { Stroke, inLocal, boundsSide, trace, split, indexSolids };
})();
