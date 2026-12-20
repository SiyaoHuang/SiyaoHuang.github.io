/* The live edge of each forged blade and every sample used to check it
   are the same curve. X points into the cut. Y points along the sword. */
Chord.Weapon = (() => {
  "use strict";
  const { K, vec, mesh, group, spline, seeded } = Chord.Atelier;
  const { PI, sin, cos, pow, abs, min, max } = Math,
    TAU = 2 * PI;
  const steel = 0x38384a,
    ink = 0x100f1b,
    brass = 0xe8a858,
    lightGold = 0xffde93,
    red = 0x9e2124;
  const q = () => new THREE.Quaternion(),
    up = vec(0, 1, 0);
  function shape(t) {
    const tip = pow(max(0, (t - 0.861) / 0.139), 1.68);
    const back = -0.021 - 0.078 * t * t;
    const width = (0.047 - 0.009 * t) * (1 - tip) + 0.00015;
    return { back, width, y: 0.056 + 1.026 * t, thickness: 0.0054 * (1 - 0.38 * t) * (1 - tip) + 0.00013 };
  }
  function edge(t) {
    const { back, width, y } = shape(t);
    return vec(back + width, y, 0);
  }
  function rim(b, y, radius, height, wire, color, sides = 48) {
    b.loft(
      6,
      sides,
      color,
      K.GOLD,
      (u, v) => {
        const a = TAU * u,
          c = TAU * v,
          r = radius + wire * cos(c);
        return vec(r * sin(a), y + height * sin(c), r * cos(a));
      },
      { loop: true },
    );
  }
  function steelwork(b, detail) {
    // A ridged asymmetric cross section. Hard bevel lines share a U value
    // across both sides, so the etched temper is continuous at the edge.
    const cross = [
      [1, 0],
      [0.962, -0.13],
      [0.71, -0.5],
      [0.27, -1],
      [0.22, -1],
      [0.12, -0.92],
      [0.065, -0.99],
      [0, -0.69],
      [0, 0.69],
      [0.065, 0.99],
      [0.12, 0.92],
      [0.22, 1],
      [0.27, 1],
      [0.71, 0.5],
      [0.962, 0.13],
      [1, 0],
    ];
    const intervals = detail ? 68 : 26,
      k = b.ids.length;
    b.loft(intervals, cross.length - 1, 0xa9ccdd, K.BLADE, (u, t, i, j) => {
      const s = shape(t),
        [w, d] = cross[j];
      return vec(s.back + s.width * w, s.y, s.thickness * d);
    });
    for (let i = 0; i <= intervals; i++)
      for (let j = 0; j < cross.length; j++) {
        b.uv[2 * (k + i * cross.length + j)] = 1 - cross[j][0];
      }
    b.profile(
      [
        [0.002, 0.032, 0.014],
        [0.014, 0.031, 0.013],
        [0.018, 0.027, 0.01],
        [0.064, 0.026, 0.009],
        [0.067, 0.024, 0.008],
      ],
      brass,
      K.GOLD,
      { shape: 0.32, sides: 16 },
    );
    for (let j = 0; j < 3; j++) b.belt(0.021 + j * 0.004, 0.028, 0.011, 0.0016, j === 0 ? lightGold : steel);
    for (const s of [-1, 1]) {
      b.strand(
        [
          [s * 0.016, 0.032, 0.011, 0.001],
          [0, 0.052, 0.011, 0.002],
          [s * 0.016, 0.058, 0.011, 0.0001],
        ],
        ink,
        K.INK,
        { sides: 4, res: 2 },
      );
    }
    b.belt(0, 0.044, 0.037, 0.018, steel, K.STEEL);
    b.belt(-0.008, 0.038, 0.032, 0.004, brass);
    if (detail) {
      rim(b, 0, 0.081, 0.006, 0.006, brass);
      rim(b, -0.003, 0.076, 0.005, 0.004, 0x4e2c1e, 48);
      rim(b, -0.003, 0.073, 0.003, 0.0025, lightGold, 48);
      rim(b, -0.004, 0.043, 0.004, 0.0028, brass);
      for (let i = 0; i < 9; i++) {
        const point = (theta, r, w, y = -0.001) => [
          r * sin(theta + (TAU * i) / 9),
          y,
          r * cos(theta + (TAU * i) / 9),
          w,
        ];
        b.strand(
          [
            point(-0.16, 0.035, 0.007),
            point(0.07, 0.053, 0.0068),
            point(0.17, 0.073, 0.0054),
            point(0.38, 0.068, 0.005),
            point(0.47, 0.053, 0.004),
            point(0.31, 0.046, 0.0036),
            point(0.24, 0.055, 0.001),
          ],
          0x9a5429,
          K.GOLD,
          { sides: 8, res: 3, ratio: 0.81, guide: [0, 1, 0] },
        );
        b.strand(
          [
            point(-0.16, 0.035, 0.0011, -0.007),
            point(0.07, 0.053, 0.0015, -0.007),
            point(0.17, 0.073, 0.0005, -0.007),
          ],
          lightGold,
          K.GOLD,
          { sides: 5, res: 4 },
        );
        const pin = point(0.31, 0.062, 0, -0.006);
        b.oval(pin.slice(0, 3), [0.003, 0.002, 0.003], lightGold, K.GOLD, [0, 0, 0], 8, 4);
      }
    } else {
      b.belt(0, 0.076, 0.076, 0.012, ink, K.STEEL);
      b.belt(0.007, 0.078, 0.078, 0.004, brass);
    }
    b.profile(
      [
        [-0.317, 0.02, 0.016],
        [-0.26, 0.021, 0.017],
        [-0.17, 0.018, 0.015],
        [-0.023, 0.021, 0.017],
      ],
      0xe1c9ac,
      K.LEATHER,
      { shape: 0.78 },
    );
    // Over-under braid around an oval stingray-skin core.
    for (let i = 0; i < 13; i++) {
      for (let side of [-1, 1]) {
        const y = -0.03 - i * 0.022;
        b.loft(
          3,
          detail ? 26 : 12,
          (i % 2 === 0) === side > 0 ? 0x211226 : 0x392130,
          K.CORD,
          (u, t) => {
            const a = u * TAU,
              fray = 0.00044 * sin(u * 12 * PI);
            const r = 0.0209 + 0.003 * pow(sin(t * PI), 0.54) + fray;
            return vec(r * sin(a), y + (t - 0.5) * 0.012 + side * 0.011 * sin(a), r * 0.82 * cos(a));
          },
          {},
        );
      }
    }
    for (let y of [-0.024, -0.311]) {
      b.belt(y, 0.026, 0.022, 0.014, 0x562b24, K.STEEL);
      b.belt(y + 0.007, 0.026, 0.022, 0.0025, brass);
      b.belt(y - 0.007, 0.026, 0.022, 0.0025, lightGold);
    }
    b.belt(-0.322, 0.022, 0.019, 0.009, brass);
  }
  function fingers(b, side, skin, detail, digits = null) {
    const brown = 0x412329,
      leather = 0x382230;

    const handPoints = (points) => points.map(([x, y, z, r]) => [side * x, y, z, r]);
    // Four complete fingers. Each fingertip curls around the grip and
    // under the opposing thumb. The open glove ends at the first knuckle.
    for (let i = 0; i < 4; i++) {
      const y = -0.058 - i * 0.0236,
        r = [0.0134, 0.0135, 0.0129, 0.0118][i];
      const length = [0.97, 1, 0.985, 0.86][i];
      const p = (x, dy, z, w) => [x + (i === 3 ? 0.004 : 0), y + dy + z * (0.12 - i * 0.089), z, w * r];
      b.strand(
        handPoints([
          p(0.055, -0.005, -0.006, 1.21),
          p(0.041, 0, -0.028, 1.11),
          p(0.011, 0.001, -0.033, 1.08),
          p(-0.009, 0.001, -0.033, 1.03),
        ]),
        leather,
        K.LEATHER,
        { sides: detail ? 13 : 8, res: 3, guide: [0, 1, 0], ratio: 0.91 },
      );
      const first = b.ids.length;
      const phalanges = handPoints([
        p(-0.001, 0.001, -0.032, 0.82),
        p(-0.017, 0.002, -0.032, 1),
        p(-0.03, 0.002, -0.023, 1.07),
        p(-0.035, 0.001, -0.007, 0.909),
        p(-0.036, 0.0004, 0.009, 1.045),
        p(-0.028, 0, 0.023, 0.97),
        p(-0.013 * length, -0.002, 0.029, 0.92),
        p(-0.001 + (length - 0.93) * 0.09, -0.003, 0.029, 0.76),
        p(0.005 + (length - 0.93) * 0.09, -0.002, 0.028, 0.1),
      ]);
      b.strand(phalanges, skin, 56, {
        sides: detail ? 16 : 7,
        res: detail ? 3 : 1,
        guide: [0, 1, 0],
        ratio: 0.91,
      });
      if (detail) {
        // Wound cloth around the middle phalanx, flush to the finger.
        // Two live overlapped edges catch the warm reflection from below.
        if (i === 1 || i === 3) {
          const offset = i === 3 ? 0.004 : 0;
          const colour = i === 1 ? 0x927256 : 0x341929;
          for (let j = 0; j < 3; j++) {
            const z = -0.012 + j * 0.0041;
            const x = side * (-0.035 + offset);
            b.strand(
              [
                [x, y + 0.0003, z, r * 1.011],
                [x, y + 0.0005, z + 0.0036, r * 1.047],
                [x, y + 0.0001, z + 0.0048, r * 1.029],
              ],
              j === 2 ? (i === 1 ? 0xcfb386 : 0x852424) : colour,
              K.CORD,
              { res: 2, sides: 15, ratio: 0.91, guide: [0, 1, 0] },
            );
          }
        }
        const cx = side * (-0.008 + (length - 0.93) * 0.07);
        b.oval(
          [cx, y - 0.001 + 0.029 * (0.12 - i * 0.089), 0.029 + r * 0.8],
          [0.008, 0.0073, 0.00234],
          0xd69073,
          K.SKIN,
          [0.06, -side * 0.09, -side * 0.09],
          14,
          5,
        );
        b.strand(
          [
            [cx - 0.007, y - 0.003, 0.029 + r * 0.924, 0.00012],
            [cx, y + 0.0059, 0.029 + r * 0.968, 0.00033],
            [cx + 0.007, y - 0.002, 0.029 + r * 0.88, 0.00009],
          ],
          0xa4644c,
          K.SKIN,
        );
        for (let k = 0; k < 2; k++) {
          b.strand(
            handPoints([
              p(-0.038, 0.007, 0.014 + k * 0.003, 0.007),
              p(-0.045, 0.001, 0.016 + k * 0.003, 0.031),
              p(-0.04, -0.008, 0.015 + k * 0.003, 0.008),
            ]),
            0x864738,
            K.SKIN,
            { res: 3, sides: 4 },
          );
        }
      }
      digits?.push([first, b.ids.length]);
    }
    b.profile(
      [
        [-0.161, 0.02, 0.027, 0.036 * side, 0.007],
        [-0.139, 0.033, 0.041, 0.045 * side, 0.008],
        [-0.11, 0.036, 0.049, 0.049 * side, 0.007],
        [-0.073, 0.03, 0.046, 0.047 * side, 0.004],
        [-0.054, 0.028, 0.038, 0.042 * side, 0],
        [-0.044, 0.021, 0.023, 0.039 * side, 0],
      ],
      brown,
      K.LEATHER,
      { sides: detail ? 22 : 10, res: 2 },
    );
    b.oval(
      [0.052 * side, -0.124, 0.044],
      [0.052, 0.045, 0.042],
      leather,
      K.LEATHER,
      [0.21, -side * 0.32, -side * 0.64],
      detail ? 22 : 10,
    );
    b.strand(
      handPoints([
        [0.065, -0.118, 0.043, 0.027],
        [0.044, -0.082, 0.052, 0.029],
        [0.024, -0.061, 0.048, 0.022],
        [0.018, -0.054, 0.044, 0.02],
      ]),
      brown,
      K.LEATHER,
      { sides: detail ? 18 : 8, res: 4, guide: [0, 0, 1] },
    );
    const thumb = b.ids.length;
    b.strand(
      handPoints([
        [0.028, -0.065, 0.046, 0.015],
        [0.013, -0.052, 0.047, 0.0185],
        [-0.007, -0.045, 0.046, 0.018],
        [-0.025, -0.049, 0.043, 0.0165],
        [-0.034, -0.061, 0.037, 0.014],
        [-0.036, -0.069, 0.034, 0.002],
      ]),
      skin,
      K.SKIN,
      { sides: detail ? 18 : 8, res: detail ? 4 : 2, ratio: 0.89 },
    );
    if (detail) {
      b.oval(
        [-0.034 * side, -0.056, 0.05],
        [0.01, 0.008, 0.0026],
        0xd58c75,
        K.SKIN,
        [-0.25, -0.59 * side, 0.43 * side],
        16,
        6,
      );
      digits?.push([thumb, b.ids.length]);
      b.strand(
        handPoints([
          [0.026, -0.057, 0.062, 0.0006],
          [0.031, -0.074, 0.072, 0.0013],
          [0.047, -0.103, 0.085, 0.0004],
        ]),
        0x91533b,
        K.LEATHER,
      );
      for (let i = 0; i < 4; i++)
        b.oval(
          [side * 0.071, -0.062 - i * 0.022, 0.018],
          [0.014, 0.013, 0.03],
          steel,
          K.STEEL,
          [0, 0.2, 0],
          12,
          6,
        );
    }
  }
  // Deform a private copy of the supporting glove. The complete rings,
  // nails and linen wraps are in the same digit ranges as their fingers.
  // Cache the open hand once; interpolate only while reaching and letting go.
  function supportingHand(mesh, ranges) {
    const template = mesh.geometry;
    const fingers = (template.userData.digits ??= ranges);
    const shape = (mesh.geometry = template.clone());
    const pos = shape.attributes.position,
      norm = shape.attributes.normal;
    const closed = pos.array.slice(),
      pressed = norm.array.slice();
    const open = closed.slice(),
      loose = pressed.slice();
    for (let index = 0; index < fingers.length; index++) {
      const [start, end] = fingers[index];
      for (let i = start; i < end; i++) {
        const k = i * 3;
        let x = closed[k],
          z = closed[k + 2],
          turn = 0;
        const hinge = (ox, oz, a) => {
          const dx = x - ox,
            dz = z - oz,
            c = cos(a),
            s = sin(a);
          x = ox + c * dx + s * dz;
          z = oz - s * dx + c * dz;
          turn += a;
        };
        if (index === 4) {
          hinge(-0.024, 0.04, -0.62 * THREE.MathUtils.smoothstep(x, -0.043, 0.025));
        } else {
          // Open from the last phalanx towards the palm.
          const tip = THREE.MathUtils.smoothstep(z, 0.009, 0.026);
          const middle = THREE.MathUtils.smoothstep(z, -0.031, -0.009);
          hinge(0.033, 0.011, 0.735 * tip);
          hinge(0.032, -0.022, 0.826 * middle);
          hinge(0.0, -0.032, 0.28);
          open[k + 1] += (1.37 - index) * 0.005 * middle;
        }
        open[k] = x;
        open[k + 2] = z;
        loose[k] = pressed[k] * cos(turn) + pressed[k + 2] * sin(turn);
        loose[k + 2] = pressed[k + 2] * cos(turn) - pressed[k] * sin(turn);
      }
    }
    let previous = -1;
    return (reach) => {
      if (abs(reach - previous) < 0.0001) return;
      previous = reach;
      for (let index = 0; index < fingers.length; index++) {
        const [start, end] = fingers[index];
        const curl = Chord.Motion.ease((reach - 0.49 - index * 0.032) / 0.38);
        for (let k = start * 3; k < end * 3; k++) {
          pos.array[k] = THREE.MathUtils.lerp(open[k], closed[k], curl);
          norm.array[k] = THREE.MathUtils.lerp(loose[k], pressed[k], curl);
        }
      }
      pos.needsUpdate = norm.needsUpdate = true;
    };
  }
  function bracer(b) {
    b.profile(
      [
        [-0.038, 0.029, 0.034],
        [0, 0.045, 0.045],
        [0.032, 0.049, 0.047],
        [0.102, 0.062, 0.061],
        [0.17, 0.074, 0.066],
        [0.29, 0.087, 0.083],
        [0.4, 0.088, 0.084],
      ],
      0x291a29,
      K.LEATHER,
      { res: 3 },
    );
    for (let i = 0; i < 8; i++) {
      const w = 0.0465 + i * 0.00178;
      b.profile(
        [
          [-0.008, w - 0.001, w * 0.96],
          [0.001, w + 0.0007, w * 0.988],
          [0.006, w, w * 0.98],
        ],
        i % 4 === 0 ? 0x594333 : 0x93765a,
        K.SILK,
        {
          at: vec(0, 0.008 + i * 0.01, 0),
          pose: q().setFromAxisAngle(vec(0, 0, 1), sin(i) * 0.079),
          sides: 22,
        },
      );
    }
    for (let i = 0; i < 4; i++) {
      const y = 0.108 + i * 0.037,
        w = 0.069 + 0.006 * i;
      b.belt(y, w, w * 0.96, 0.042, i % 2 ? 0x151521 : 0x201927, K.STEEL, 0, 0, 24);
      b.belt(y - 0.018, w + 0.001, w * 0.96 + 0.001, 0.0039, brass);
      b.belt(y - 0.014, w + 0.001, w * 0.96 + 0.001, 0.002, 0x653423);
      for (let j = 0; j < 10; j++) {
        const point = (u, y, r) => [
          r * sin(((j + u) * TAU) / 10),
          y,
          0.96 * r * cos(((j + u) * TAU) / 10),
          0.0024,
        ];
        b.strand(
          [point(0, y - 0.013, w + 0.001), point(0.35, y, w + 0.006), point(0.7, y + 0.013, w + 0.004)],
          red,
          K.CORD,
          { res: 2, sides: 6 },
        );
        b.strand(
          [point(0.7, y - 0.013, w + 0.001), point(0.35, y, w + 0.003), point(0, y + 0.013, w + 0.004)],
          red,
          K.CORD,
          { res: 2, sides: 6 },
        );
        b.oval(
          point(0, y + 0.014, w + 0.004).slice(0, 3),
          [0.0033, 0.0033, 0.0033],
          lightGold,
          K.GOLD,
          [0, 0, 0],
          7,
          4,
        );
      }
    }
    // Woven binding just under the wrist. Crossings and the small
    // brass clasp stay attached as the wrist rolls into a two-hand parry.
    for (let i = 0; i < 3; i++)
      b.profile(
        [
          [-0.005, 0.052 + i * 0.003, 0.051 + i * 0.003],
          [0, 0.054 + i * 0.003, 0.052 + i * 0.003],
          [0.005, 0.053 + i * 0.003, 0.052 + i * 0.003],
        ],
        i === 1 ? 0xc88541 : 0x5b1a22,
        K.CORD,
        {
          at: vec(0, 0.039 + i * 0.008, 0),
          sides: 26,
          pose: q().setFromAxisAngle(vec(0, 0, 1), 0.12),
        },
      );
    for (let i = 0; i < 15; i++) {
      const a = (TAU * i) / 15;
      b.oval(
        [0.061 * sin(a), 0.058 + 0.004 * sin(3 * a), 0.06 * cos(a)],
        [0.0048, 0.0045, 0.0048],
        i % 3 === 0 ? brass : ink,
        K.STEEL,
        [0, 0, 0],
        7,
        5,
      );
    }
    b.profile(
      [
        [0.225, 0.089, 0.089],
        [0.254, 0.114, 0.105],
        [0.274, 0.12, 0.117],
        [0.318, 0.105, 0.108],
        [0.425, 0.136, 0.13],
        [0.71, 0.16, 0.157],
      ],
      0x221125,
      K.BROCADE,
      { res: 3, sides: 32, bend: (p, a, t) => p.multiplyScalar(1 + 0.029 * sin(8 * a + t * 3)) },
    );
    b.belt(0.254, 0.116, 0.109, 0.007, 0x8f251a, K.CORD);
  }
  // Reconstruct the edge between displayed poses. Each strip samples
  // at most 1/110 s apart, so it remains curved at a 30 Hz display rate.
  function edgeWake(parent) {
    const rows = 10,
      cols = 13,
      samples = Array.from({ length: cols }, (_, i) => edge(i / (cols - 1)));
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.Float32BufferAttribute(new Float32Array(rows * cols * 3), 3);
    const uv = new THREE.Float32BufferAttribute(new Float32Array(rows * cols * 2), 2);
    const index = [];
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < cols; i++) {
        const k = r * cols + i;
        if (i && r) index.push(k - 1, k - cols - 1, k, k, k - cols - 1, k - cols);
      }
    geo.setIndex(index);
    geo.setAttribute("position", pos);
    geo.setAttribute("uv", uv);
    const ink = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { force: { value: 0 }, warm: { value: 0 } },
      vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 st;
      uniform float force,warm;
      void main(){
        float t=max(0.,1.-st.y);
        float blade=smoothstep(.06,.52,st.x);
        float line=1.-smoothstep(.003,.018,abs(st.x-.968));
        float thread=pow(.5+.5*cos(st.x*83.+sin(st.y*6.)),8.);
        float strength=t*t*force*blade*(.103+.29*line+.081*thread);
        gl_FragColor=vec4(mix(vec3(.5,.786,1.),vec3(1.,.473,.181),warm),strength);
      }`,
    });
    const trail = new THREE.Mesh(geo, ink);
    trail.frustumCulled = false;
    trail.visible = false;
    parent.add(trail);
    const frames = Array.from({ length: rows }, () => ({ p: vec(), r: q(), age: 0 }));
    const last = vec(),
      turn = q(),
      p = vec();
    let used = 0;
    function wipe() {
      used = 0;
      trail.visible = false;
      ink.uniforms.force.value = 0;
    }
    function update(sword, dt, heat, hide) {
      if (hide || dt < 0 || dt > 0.076) {
        wipe();
        return;
      }
      if (dt === 0) return;
      const rot = sword.quaternion;
      if (used) {
        const speed = rot.angleTo(turn) / dt + (last.distanceTo(sword.position) / dt) * 0.67;
        ink.uniforms.force.value = max(
          ink.uniforms.force.value * Math.exp(-dt * 32),
          THREE.MathUtils.smoothstep(speed, 3.65, 13),
        );
      }
      ink.uniforms.warm.value = heat ? 1 : 0;
      const steps = used ? min(6, Math.ceil(dt * 110)) : 1;
      for (let i = 0; i < used; i++) frames[i].age += dt;
      while (used && frames[used - 1].age > 0.065) used--;
      for (let i = 1; i <= steps; i++) {
        const cell = frames.pop();
        cell.p.lerpVectors(last, sword.position, i / steps);
        cell.r.copy(turn).slerp(rot, i / steps);
        cell.age = dt * (1 - i / steps);
        frames.unshift(cell);
        used = min(used + 1, rows);
      }
      last.copy(sword.position);
      turn.copy(rot);
      trail.visible = used > 1 && ink.uniforms.force.value > 0.095;
      if (!trail.visible) return;
      for (let r = 0; r < used; r++) {
        const frame = frames[r];
        for (let i = 0; i < cols; i++) {
          const k = r * cols + i;
          p.copy(samples[i]).applyQuaternion(frame.r).add(frame.p);
          pos.setXYZ(k, p.x, p.y, p.z);
          uv.setXY(k, i / (cols - 1), frame.age / 0.057);
        }
      }
      geo.setDrawRange(0, 6 * (used - 1) * (cols - 1));
      pos.needsUpdate = uv.needsUpdate = true;
    }
    return { update, wipe };
  }
  function create(hands, light) {
    const material = light.material(true);
    // The signed bevel is local +X. The palm seats on the spine side.
    // Roll the entire mounted weapon into the resting guard; the hand
    // does not slide around the handle while moving into a cutting pose.
    const mount = q().setFromAxisAngle(up, 2.66);
    const sword = group(hands),
      grasp = group(sword),
      sleeve = group(hands),
      offhand = group(hands),
      left = group(hands);
    grasp.quaternion.copy(mount).invert();
    const weapon = mesh(sword, "tsuba", material, (b) => steelwork(b, true));
    mesh(grasp, "fist-R", material, (b) => fingers(b, 1, 0xa76753, true));
    mesh(sleeve, "sleeve", material, bracer);
    const digits = [];
    const fist = mesh(offhand, "fist-L", material, (b) => fingers(b, -1, 0xac6855, true, digits));
    const closeHand = supportingHand(fist, digits);
    mesh(left, "sleeve", material, bracer);

    const wake = edgeWake(hands);
    const { Track, Weight, Spring, Joint, ease } = Chord.Motion;
    const { clamp } = THREE.MathUtils;
    const smooth = (a, b, x) => ease((x - a) / (b - a));
    const frame = (x, y, z) =>
      q()
        .setFromEuler(new THREE.Euler(x, y, z, "YXZ"))
        .multiply(mount);
    const restLeft = frame(-0.21, 0.26, -1.22).multiply(grasp.quaternion);
    const guardFrame = q()
      .setFromUnitVectors(up, vec(0.694, 0.552, -0.462).normalize())
      .multiply(mount);
    const horizontal = q()
      .setFromUnitVectors(up, vec(0.815, 0.338, -0.471).normalize())
      .multiply(mount);
    const vertical = q()
      .setFromUnitVectors(up, vec(0.373, 0.817, -0.44).normalize())
      .multiply(mount);
    const ready = () => guardFrame.clone().slerp(horizontal, highGuard.value).slerp(vertical, lowGuard.value);
    const guardGrip = (narrow) => vec(-0.148 * narrow, -0.151, -0.533 - 0.067 * (1 - narrow));
    const armAxis = new Joint(up),
      spareAxis = new Joint(up);
    const state = { action: "rest", bound: false, support: 0 };
    const track = new Track(),
      offTrack = new Track(),
      gripLayer = new Weight(),
      impact = new Spring(),
      lead = new Spring(),
      lift = new Spring();
    const near = new Spring(),
      sway = new Spring(),
      tilt = new Spring();
    const highGuard = new Spring(),
      lowGuard = new Spring();
    const elbowAim = vec(0.43, -0.47, -0.113),
      supportAim = vec(-0.47, -0.52, -0.08);
    const scaleFor = (narrow) => 0.96 * (0.75 + 0.25 * narrow);
    // Find the closest pair on the two *current* edges, in camera space.
    // Keep the chosen vertex for the whole bind, even across screen centre.
    // This avoids guessing a catch side from the sign of one coordinate.
    const samples = Array.from({ length: 30 }, (_, i) => edge((i + 10) / 68));
    function intercept(incoming, camera, arm) {
      const narrow = min(1, camera.aspect / 1.31),
        scale = scaleFor(narrow);
      const guardPose = ready();
      const root = guardGrip(narrow);
      root.x -= narrow * (0.131 * highGuard.value + 0.151 * lowGuard.value);
      root.y += 0.075 * highGuard.value - 0.119 * lowGuard.value;
      root.z -= 0.054 * highGuard.value + 0.067 * lowGuard.value;
      const span = samples.map((p) => p.clone().applyQuaternion(guardPose).add(root).multiplyScalar(scale));
      const a = incoming.a.clone().applyMatrix4(camera.matrixWorldInverse);
      const line = incoming.b.clone().applyMatrix4(camera.matrixWorldInverse).sub(a);
      const length = max(1e-8, line.lengthSq()),
        pt = vec(),
        p = vec();
      // Use the intact rings of the curved enemy edge. A claw instead
      // presents a short line segment from wrist to fingertip.
      const steel = incoming.steel && arm?.blade;
      const count = steel ? max(1, Math.floor(26 * clamp(Chord.Cast.lengthOf(arm) / 1.026, 0, 1) + 1e-5)) : 1;
      const best = { point: vec(), vertex: 0, guardPose };
      let cost = Infinity;
      for (let k = 1; k <= count; k++) {
        const world = steel ? edge(k / 26).applyMatrix4(arm.blade.matrixWorld) : null;
        if (steel) pt.copy(world).applyMatrix4(camera.matrixWorldInverse);
        for (let i = 0; i < samples.length; i++) {
          p.copy(span[i]);
          let u;
          if (!steel) {
            u = clamp(pt.subVectors(p, a).dot(line) / length, 0.035, 0.98);
            pt.copy(a).addScaledVector(line, u);
          }
          const score = pt.distanceToSquared(p) + 0.000029 * (i - 8) ** 2 + 0.7 * max(0, pt.z + 0.36) ** 2;
          if (score >= cost) continue;
          cost = score;
          if (steel) best.point.copy(world);
          else best.point.lerpVectors(incoming.a, incoming.b, u);
          best.vertex = i + 10;
        }
      }
      return best;
    }
    function attach(arm, axis, wrist, rotation, offset, elbow, dt) {
      arm.position.copy(offset).applyQuaternion(rotation).add(wrist);
      const d = elbow.clone().sub(arm.position);
      arm.scale.y = clamp(d.length() / 0.56, 0.9, 1.5);
      arm.quaternion.copy(axis.aim(d, dt));
    }
    // The right wrist follows the blade. The left arm has its own reach /
    // close / release envelope in view space, not in the moving blade frame.
    function arms(dt, narrow, support, bob, stride, guardTarget) {
      const grip = q().copy(sword.quaternion).multiply(grasp.quaternion);
      const p = sword.position;
      const sink = lift.step(p.y, dt, 26),
        across = lead.step(p.x, dt, 19);
      elbowAim.set(
        0.382 * narrow + 0.21 * across,
        -0.47 + 0.28 * (sink + 0.12) + bob * 0.017 * sin(stride),
        -0.103 - 0.051 * gripLayer.value,
      );
      attach(sleeve, armAxis, p, grip, vec(0.054, -0.124, 0.058), elbowAim, dt);
      // Reach for the *destination* grip during a large turn. Following
      // the rolling pommel too early makes the free wrist spin around it.
      const waiting = guardTarget && track.age < track.span && gripLayer.value < 0.999;
      const seat = waiting ? guardTarget.rotation.clone().multiply(grasp.quaternion) : grip;
      const goal = vec(0, -0.132, 0)
        .applyQuaternion(seat)
        .add(waiting ? guardTarget.hilt : p);
      const rise = waiting ? max(track.span, 0.139) : 0.139;
      const reach = gripLayer.step(support, dt, rise, 0.17);
      const arc = 4 * reach * (1 - reach);
      const loose = vec(-0.39 * narrow, -0.604, -0.436);
      const wrist = offTrack.sample(
        support,
        dt,
        support ? rise : 0.17,
        support ? goal : loose,
        support ? seat : restLeft,
      );
      offhand.position.copy(wrist.position);
      offhand.position.x -= arc * 0.078;
      offhand.position.y += arc * 0.075;
      offhand.position.z -= arc * 0.061;
      offhand.quaternion.copy(wrist.rotation);
      // Cull only when the hand and vambrace are entirely below the frustum.
      offhand.visible = left.visible = reach > 0;
      if (reach > 0) closeHand(reach);
      const sweep = THREE.MathUtils.smoothstep(across, 0.03, 0.41) * reach;
      supportAim.set(
        -0.453 * narrow + 0.363 * across,
        -0.601 + 0.121 * reach + 0.065 * sink - 0.365 * sweep,
        -0.108 - 0.067 * reach - 0.099 * sweep,
      );
      attach(
        left,
        spareAxis,
        offhand.position,
        offhand.quaternion,
        vec(-0.051, -0.12, 0.056),
        supportAim,
        dt,
      );
      state.support = reach;
    }
    // Reserve enough lead time to turn the wrist into an unplanned
    // direction without compromising the 75 ms planar contact interval.
    function entryTime(stroke) {
      if (!track.ready) return 0;
      const { hilt, rotation } = stroke.pose(0.04);
      return 0.075 + max(sword.position.distanceTo(hilt) / 4.74, sword.quaternion.angleTo(rotation) / 16.3);
    }
    function update(options) {
      const { time, run, stride, aspect, guard, charge, stroke, age, hitTime, recovery, shock } = options;
      // A negative interval is a non-sequential sample (seek/pose preview).
      let dt = options.dt ?? -1;
      const narrow = min(1, aspect / 1.31),
        bob = near.step(min(1, run), dt, 21);
      const walk = sway.step(bob * sin(stride * 0.5), dt, 20),
        breath = sin(time * 2.13);
      const roll = tilt.step(bob * cos(stride), dt, 30);
      const base = vec(
        narrow * (0.247 + 0.021 * walk),
        -0.122 + 0.004 * breath + 0.014 * roll,
        -0.569 - 0.016 * bob - 0.101 * (1 - narrow),
      );
      const rest = frame(
        -0.746 + bob * 0.053 * sin(stride),
        -0.11 + 0.025 * cos(time * 1.1) - 0.026 * walk,
        -0.222 * narrow + 0.023 * sin(time * 1.9) + 0.016 * roll,
      );
      const scale = scaleFor(narrow);
      hands.scale.setScalar(scale);
      // Read the attacker's line during wind-up. Prepare high for the
      // cleave and low/outside for the sweep, keeping the contact solve exact.
      const read = options.read || 0;
      const high = highGuard.step(max(0, read), dt, 24),
        low = lowGuard.step(max(0, -read), dt, 24);
      if (charge > 0) {
        base.lerp(vec(0.333 * narrow, -0.224, -0.506), charge);
        rest.slerp(frame(-0.12, 0.11, -0.81), charge);
      }
      let key = "rest",
        action = "rest",
        fade = 0.208,
        support = 0;
      let target = base.clone(),
        attitude = rest.clone();
      if (stroke && age <= recovery) {
        key = options.action || stroke;
        const after = age - hitTime,
          pull = stroke.pull;
        const committed = options.heavy || stroke.riposte;
        if (committed) support = after < (options.rebound ? 0.075 : 0.125) ? 1 : 0;
        const bounce = options.rebound === "repel" ? 0.356 : options.rebound === "block" ? 0.189 : 0;
        // Blend in from the actual outgoing wrist. Take up the cut in a
        // shallow arc first. Neither windup nor recovery restarts at idle.
        fade = max(0.03, hitTime - 0.075);
        // Hold the tip behind the hand for the preparation. The wrist
        // uncoils in the centre of the arc and coasts past the cut.
        const width = stroke.riposte ? 0.092 : committed ? 0.107 : 0.102;
        const phase = THREE.MathUtils.smootherstep(after, -width, width);
        const travel = bounce && after > 0 ? 0.5 - bounce * smooth(0, 0.127, after) : phase;
        const { hilt, rotation } = stroke.pose(travel);
        const coil = sin(PI * clamp(age / fade, 0, 1)) ** 2;
        target.copy(hilt);
        attitude.copy(rotation);
        target.x += (stroke.riposte ? -0.045 : 0.037) * coil * narrow;
        target.z += coil * (stroke.wave ? 0.113 : committed ? 0.091 : 0.068);
        target.y += coil * (pull ? -0.019 : 0.026);
        if (bounce && after > 0) target.z += bounce * 0.192 * sin(PI * smooth(0, 0.196, after));
        const link = options.link;
        const settle = smooth(0.075, recovery - hitTime + (link ? 0.112 : 0.091), after);
        // Pass the momentum through a low outside guard. When the next
        // input arrives its pose track takes over this exact moving frame.
        if (settle > 0) {
          const sweep = 4 * settle * (1 - settle);
          target.lerp(link?.hilt || base, settle);
          target.x += sweep * (stroke.riposte ? 0.023 : bounce ? 0.052 : pull ? 0.029 : -0.068);
          target.y -= sweep * (stroke.riposte ? 0.011 : bounce ? 0.037 : 0.072);
          target.z += sweep * (link ? 0.032 : 0.063);
          attitude.slerp(link?.rotation || rest, settle);
        }
        action =
          after < -0.075
            ? "coil"
            : after < 0.001
              ? "cut"
              : bounce
                ? "rebound"
                : after < 0.106
                  ? "pass"
                  : "recover";
      } else if (options.broken > 0) {
        key = action = "broken";
        fade = 0.178;
        target.set(0.38 * narrow, -0.418, -0.474);
        attitude.copy(frame(-0.811, 0.27, -1.906));
      } else if (guard > 0 || options.catchAt) {
        key = action = "guard";
        fade = 0.12;
        support = 1;
        target.copy(guardGrip(narrow));
        target.x -= narrow * (0.131 * high + 0.151 * low);
        target.y += 0.075 * high - 0.119 * low;
        target.z -= 0.054 * high + 0.067 * low;
        attitude.copy(options.bind?.guardPose || ready());
        const at = options.catchAt;
        if (at) {
          key = options.bind || "bind";
          action = "bind";
          const point = at.clone().divideScalar(scale);
          const vertex =
            options.bind?.vertex ??
            clamp(Math.round(((point.distanceTo(target) - 0.056) * 68) / 1.026), 8, 48);
          const grip = point.sub(edge(vertex / 68).applyQuaternion(attitude));
          const weight = smooth(0.012, 0.144, options.catchTime);
          target.lerp(grip, weight);
          const give = sin(PI * weight);
          // A held block gives towards the shoulder. A deflect rolls
          // outward so the counterstroke is already wound.
          const plain = options.bind?.kind === "guard";
          target.x += give * (plain ? 0.029 : -0.046) * narrow;
          target.z += (plain ? 0.095 : 0.054) * give;
          target.y += (plain ? -0.046 : 0.032) * give;
          attitude.slerp(frame(-0.48, 0.17, -1.18), 0.37 * give);
          fade = options.bind?.blend ?? 0.046;
          // Finish a late guard during the impact pause; never snap to
          // an arbitrary point on the incoming blade in one rendered frame.
          dt = options.contactDt ?? dt;
        } else {
          const pulse = sin(time * 3.02);
          target.y += 0.004 * pulse;
          target.z += 0.005 * roll;
        }
      }
      const flinch = impact.step(
        options.feedback === "injury" ? clamp(options.jolt / 0.245, 0, 1) : 0,
        dt,
        38,
      );
      if (key === "rest" && flinch > 0) {
        target.y -= 0.11 * flinch;
        target.x += 0.07 * flinch * (options.side || 1);
        target.z += 0.087 * flinch;
        attitude.slerp(frame(-0.42, 0.26, -1.08), flinch);
      }
      if (key === "guard" || key === "rest" || key === "broken") {
        fade = max(fade, sword.quaternion.angleTo(attitude) / 15.4, sword.position.distanceTo(target) / 4.51);
      }
      const pose = track.sample(key, dt, fade, target, attitude);
      state.action = action;
      state.bound = action === "bind" && track.age >= track.span;
      sword.position.copy(pose.position);
      sword.quaternion.copy(pose.rotation);
      let seat = key === "guard" ? { hilt: target, rotation: attitude } : null;
      if (support && options.heavy && gripLayer.value < 0.825) {
        const prepared = stroke.pose(0.313);
        const catchUp = smooth(0.42, 0.815, gripLayer.value);
        prepared.hilt.lerp(pose.position, catchUp);
        prepared.rotation.slerp(pose.rotation, catchUp);
        seat = prepared;
      }
      arms(dt, narrow, support, bob, stride, seat);
      wake.update(sword, dt, options.action?.fire, options.reduced || charge > 0.1 || !!options.catchAt);
      material.uniforms.accent.value = charge;
      material.uniforms.flash.value = 0.19 * shock;
    }
    function reset() {
      Object.assign(state, { action: "rest", bound: false, support: 0 });
      track.reset();
      wake.wipe();
      offTrack.reset();
      gripLayer.step(0, -1, 0);
      impact.step(0, -1, 0);
      for (const spring of [lead, lift, near, sway, tilt, lowGuard, highGuard]) spring.step(0, -1, 0);
      armAxis.last = spareAxis.last = null;
    }
    return { sword, weapon, update, reset, intercept, state, entryTime };
  }
  return { edge, steelwork, fingers, create };
})();
