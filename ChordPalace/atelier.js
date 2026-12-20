/* Closed, indexed lofts for the performers and the view weapon.
   Units are metres. Actor local forward = +Z, up = +Y. */
Chord.Atelier = (() => {
  "use strict";
  const {
    Vector3: V,
    Quaternion: Q,
    Euler,
    Group,
    Mesh,
    BufferGeometry,
    BufferAttribute,
    Float32BufferAttribute,
    ShaderMaterial,
    DoubleSide,
    CanvasTexture,
    RepeatWrapping,
  } = THREE;
  const { sin, cos, PI, pow, abs, min, max } = Math,
    TAU = 2 * PI;
  const vec = (...args) => new V(...args);
  const K = {
    SILK: 40,
    BROCADE: 41,
    STEEL: 42,
    GOLD: 43,
    HAIR: 44,
    BONE: 45,
    GLOW: 46,
    CORD: 47,
    SKIN: 48,
    BLADE: 49,
    CUT: 50,
    HORN: 51,
    LEATHER: 52,
    INK: 53,
    EYE: 54,
    TRIM: 55,
    CEL: 57,
    LID: 58,
    URUSHI: 60,
    PORCELAIN: 61,
    FOIL: 62,
    ENAMEL: 63,
    WHITE: 64,
    IRIS: 65,
  };
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function seeded(seed) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  // Interpolate an entire profile, including radii and tilt.
  function spline(knots, t) {
    const u = t * (knots.length - 1),
      i = min(knots.length - 2, Math.floor(u)),
      f = u - i;
    const a = knots[max(i - 1, 0)],
      b = knots[i],
      c = knots[i + 1],
      d = knots[min(i + 2, knots.length - 1)];
    return b.map((v, j) => {
      const m = 0.5 * (c[j] - a[j]),
        n = 0.5 * (d[j] - v);
      return v + f * (m + f * (3 * (c[j] - v) - 2 * m - n + f * (2 * (v - c[j]) + m + n)));
    });
  }
  const packed = (kind, hex) => [kind, ((hex >> 16) & 255) + 256 * ((hex >> 8) & 255), hex & 255];
  class Loom {
    constructor() {
      this.pos = [];
      this.uv = [];
      this.surface = [];
      this.ids = [];
      this.tris = [];
      this.seams = [];
      this.solid = 0;
    }
    vertex(p, code, u, t) {
      this.pos.push(p.x, p.y, p.z);
      this.uv.push(u, t);
      this.surface.push(...code);
      this.ids.push(this.solid);
      return this.ids.length - 1;
    }
    // U wraps a section with a second seam vertex for seamless texture
    // interpolation. Keep cap normals independent of the curved sides.
    loft(rows, sides, color, kind, point, options = {}) {
      this.solid++;
      const step = sides + 1,
        base = this.ids.length,
        code = packed(kind, color);
      for (let i = 0; i <= rows; i++) {
        const t = i / rows;
        for (let j = 0; j <= sides; j++) {
          const u = j / sides;
          let p = point(j === sides ? 0 : u, t, i, j);
          if (options.pose) p.applyQuaternion(options.pose);
          if (options.at) p.add(options.at);
          const attr = options.paint ? packed(kind, options.paint(color, u, t)) : code;
          const k = this.vertex(p, attr, u, t);
          if (j === sides) this.seams.push(k - sides, k);
          if (i && j) {
            this.tris.push(k - step - 1, k - step, k, k - step - 1, k, k - 1);
          }
        }
      }
      if (options.loop) {
        for (let j = 0; j <= sides; j++) this.seams.push(base + j, base + rows * step + j);
      } else {
        for (let end = 0; end < 2; end++) {
          const first = base + end * rows * step,
            pts = [];
          let center = vec();
          for (let j = 0; j < sides; j++) {
            const p = vec().fromArray(this.pos, (first + j) * 3);
            center.add(p);
            pts.push(this.vertex(p, code, j / sides, end));
          }
          const c = this.vertex(center.divideScalar(sides), code, 0.5, end);
          for (let j = 0; j < sides; j++) {
            const a = pts[j],
              b = pts[(j + 1) % sides];
            this.tris.push(c, end ? a : b, end ? b : a);
          }
        }
      }
      return this;
    }
    // Rows are [y, rx, rz, x, z]. A natural fold is a low-frequency shift
    // of the section with a sharper crest superimposed on it.
    profile(path, color, kind = K.SILK, options = {}) {
      const rows = path.map(([y, w, d = w, x = 0, z = 0]) => [y, w, d, x, z]);
      const { sides = 18, res = 1, shape = 1, bend } = options;
      const arc = (n) => (shape === 1 ? n : Math.sign(n) * abs(n) ** shape);
      let prev = -1,
        row;
      return this.loft(
        (rows.length - 1) * res,
        sides,
        color,
        kind,
        (u, t, i) => {
          if (prev !== i) {
            prev = i;
            row = res === 1 ? rows[i] : spline(rows, t);
          }
          const [y, w, d, x, z] = row,
            a = TAU * (u - 0.5);
          const p = vec(x + arc(sin(a)) * max(0.000015, w), y, z + arc(cos(a)) * max(0.000015, d));
          return bend ? bend(p, a, t, row) : p;
        },
        options,
      );
    }
    oval(at, scale, color, kind = K.SILK, rotation = [0, 0, 0], sides = 14, rows = 8) {
      const [w, h, d] = scale;
      return this.loft(
        rows,
        sides,
        color,
        kind,
        (u, t) => {
          const a = TAU * u,
            b = PI * (t - 0.5) * 0.999;
          return vec(w * sin(a) * cos(b), h * sin(b), d * cos(a) * cos(b));
        },
        { at: vec(...at), pose: new Q().setFromEuler(new Euler(...rotation)) },
      );
    }
    // Parallel transport along each centreline avoids folds when the
    // tangent crosses a coordinate axis (hair, fingers, knots and tassels).
    strand(knots, color, kind = K.CORD, options = {}) {
      const { sides = 7, res = 3, ratio = 1, twist = 0, guide = [0, 0, 1], loop = false } = options;
      const rows = (knots.length - 1) * res;
      const samples = Array.from({ length: rows + 1 }, (_, i) => spline(knots, i / rows));
      const p = vec(),
        a = vec(),
        b = vec(),
        tangent = vec(),
        last = vec(),
        q = new Q();
      let row = -1,
        width;
      return this.loft(
        rows,
        sides,
        color,
        kind,
        (u, t, i) => {
          if (row !== i) {
            row = i;
            p.fromArray(samples[i]);
            width = max(0.00002, samples[i][3]);
            const prev = samples[i > 0 ? i - 1 : loop ? rows - 1 : i],
              next = samples[i < rows ? i + 1 : loop ? 1 : i];
            tangent.fromArray(next).sub(vec().fromArray(prev)).normalize();
            if (!i) {
              b.fromArray(guide);
              if (abs(tangent.dot(b)) > 0.97) b.set(0, 1, 0);
              if (abs(tangent.dot(b)) > 0.97) b.set(1, 0, 0);
              a.crossVectors(tangent, b).normalize();
            } else a.applyQuaternion(q.setFromUnitVectors(last, tangent));
            b.crossVectors(a, tangent).normalize();
            last.copy(tangent);
          }
          const angle = TAU * u + t * twist;
          return p
            .clone()
            .addScaledVector(a, sin(angle) * width)
            .addScaledVector(b, cos(angle) * width * ratio);
        },
        options,
      );
    }
    belt(y, w, d, h, color, kind = K.GOLD, x = 0, z = 0, sides = 20) {
      return this.profile(
        [
          [-h / 2, w * 0.97, d * 0.97],
          [-0.35 * h, w, d],
          [0.35 * h, w, d],
          [0.5 * h, w * 0.97, d * 0.97],
        ],
        color,
        kind,
        { sides, at: vec(x, y, z) },
      );
    }
    line(a, b, width, color, kind = K.CORD, sides = 6) {
      return this.strand(
        [
          [...a, width],
          [...b, width],
        ],
        color,
        kind,
        { res: 1, sides },
      );
    }
    // A tailored panel with thickness and four stitched edges. Evaluate a
    // parametric patch twice rather than leaving a one-sided card to cut.
    panel(cols, rows, color, kind, point, thickness = 0.003) {
      const grid = [],
        du = vec(),
        dv = vec(),
        n = vec();
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) grid.push(point(i / cols, j / rows));
      const cell = (x, y) => y * (cols + 1) + x;
      const count = grid.length,
        base = this.ids.length;
      const code = packed(kind, color);
      this.solid++;
      for (const sign of [1, -1]) {
        for (let j = 0; j <= rows; j++)
          for (let i = 0; i <= cols; i++) {
            const a = cell(i, j);
            du.subVectors(grid[cell(min(cols, i + 1), j)], grid[cell(max(0, i - 1), j)]);
            dv.subVectors(grid[cell(i, min(rows, j + 1))], grid[cell(i, max(0, j - 1))]);
            n.crossVectors(du, dv).normalize();
            const k = this.vertex(
              grid[a].clone().addScaledVector(n, sign * thickness * 0.5),
              code,
              i / cols,
              j / rows,
            );
            if (i && j) {
              const b = k - cols - 2,
                c = b + 1,
                l = k - 1;
              if (sign === 1) this.tris.push(b, c, k, b, k, l);
              else this.tris.push(b, k, c, b, l, k);
            }
          }
      }
      const hem = (i, j) =>
        this.tris.push(base + i, base + i + count, base + j, base + j, base + i + count, base + j + count);
      for (let i = 0; i < cols; i++) {
        hem(cell(i, 0), cell(i + 1, 0));
        hem(cell(i + 1, rows), cell(i, rows));
      }
      for (let j = 0; j < rows; j++) {
        hem(cell(0, j + 1), cell(0, j));
        hem(cell(cols, j), cell(cols, j + 1));
      }
      return this;
    }
    finish() {
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
      g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
      g.setAttribute("surface", new Float32BufferAttribute(this.surface, 3));
      g.setAttribute("solid", new BufferAttribute(new Uint32Array(this.ids), 1));
      g.setIndex(this.tris);
      g.computeVertexNormals();
      const n = g.attributes.normal,
        temp = vec();
      for (let j = 0; j < this.seams.length; j += 2) {
        const i = this.seams[j],
          k = this.seams[j + 1];
        temp.fromBufferAttribute(n, i).add(vec().fromBufferAttribute(n, k)).normalize();
        n.setXYZ(i, temp.x, temp.y, temp.z);
        n.setXYZ(k, temp.x, temp.y, temp.z);
      }
      g.computeBoundingSphere();
      g.computeBoundingBox();
      Chord.Section.indexSolids(g);
      return g;
    }
  }

  // Jacquard: staggered scallops, chrysanthemums, stems and metallic thread.
  // R = dyed linen, G = metallic inlay, B = thread & fleck mask.
  function jacquard() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext("2d"),
      rng = seeded(43829);
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.globalCompositeOperation = "lighter";
    for (let row = -1; row <= 17; row++) {
      for (let col = -1; col <= 9; col++) {
        const x = 128 * col + (row % 2) * 64,
          y = 64 * row;
        ctx.strokeStyle = "rgb(110,21,0)";
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 5; k++) {
          const r = 64 - 11 * k;
          ctx.beginPath();
          ctx.arc(x, y, r, PI, TAU);
          ctx.stroke();
        }
      }
    }
    function flower(x, y, r, angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(r, r);
      for (let k = 0; k < 12; k++) {
        ctx.rotate(TAU / 12);
        ctx.fillStyle = "rgb(148,154,0)";
        ctx.beginPath();
        ctx.moveTo(0, -0.19);
        ctx.bezierCurveTo(-0.3, -0.49, -0.2, -0.95, 0, -1);
        ctx.bezierCurveTo(0.14, -0.95, 0.3, -0.58, 0, -0.19);
        ctx.fill();
        ctx.strokeStyle = "rgb(14,98,0)";
        ctx.lineWidth = 0.024;
        ctx.beginPath();
        ctx.moveTo(0, -0.24);
        ctx.lineTo(0, -0.91);
        ctx.stroke();
      }
      ctx.fillStyle = "rgb(190,255,0)";
      ctx.beginPath();
      ctx.arc(0, 0, 0.15, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    const blooms = [
      [130, 144, 100],
      [332, 238, 63],
      [770, 346, 137],
      [570, 556, 56],
      [306, 675, 123],
      [120, 855, 46],
      [650, 840, 86],
      [930, 927, 59],
      [896, 132, 46],
    ];
    for (const [x, y, r] of blooms) {
      const a = rng() * TAU;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) flower(x + 1024 * i, y + 1024 * j, r, a);
    }
    for (let i = 0; i < 20; i++) {
      const x = rng() * 1024,
        y = rng() * 1024,
        r = 42 + rng() * 96,
        a = TAU * rng();
      for (let k = 0; k < 4; k++)
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++) {
            ctx.strokeStyle = "rgb(42,84,0)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x + v * 1024, y + u * 1024, r - 6 * k, a, a + 0.72 * PI);
            ctx.stroke();
          }
    }
    const map = ctx.getImageData(0, 0, 1024, 1024);
    for (let p = 0; p < map.data.length; p += 4) {
      const x = (p >> 2) % 1024,
        y = p >> 12;
      map.data[p + 2] = 87 + 96 * rng() + 34 * sin(x * PI * 0.5) * cos(y * PI * 0.5);
    }
    ctx.putImageData(map, 0, 0);
    const tex = new CanvasTexture(canvas);
    tex.wrapT = tex.wrapS = RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }
  const cache = new Map();
  function mesh(parent, key, material, make) {
    if (!cache.has(key)) {
      const kit = new Loom();
      make(kit);
      const geometry = kit.finish();
      geometry.userData.authored = true;
      cache.set(key, geometry);
    }
    const node = new Mesh(cache.get(key), material);
    node.name = key;
    node.userData.authored = true;
    parent.add(node);
    return node;
  }
  return { vec, group, seeded, spline, Loom, packed, mesh, K, jacquard };
})();
