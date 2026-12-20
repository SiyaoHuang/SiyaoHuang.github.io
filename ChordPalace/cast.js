/* Dancers of the three courts. One indexed costume per joint and style.
   This is also the render geometry sampled by the cutting kernel. */
Chord.Cast = (() => {
  "use strict";
  const { PI, sin, cos, max, min, abs, pow } = Math,
    TAU = PI * 2;
  const { vec, group, mesh, K, spline, seeded } = Chord.Atelier;
  const indigo = 0x171522,
    midnight = 0x12111c,
    red = 0xb32a20,
    brass = 0xc68b39,
    bright = 0xfade94,
    ivory = 0xe7d5b6,
    iron = 0x2f3041;
  const schools = [
    {
      name: "绯翎",
      primary: 0x811322,
      edge: 0xca2c11,
      cloth: 0x241935,
      wrap: 0xb3221b,
      skin: 0xb3877a,
      glow: 0xff3d0b,
      scale: 1,
    },
    {
      name: "霜刃",
      primary: 0x123450,
      edge: 0x3c8385,
      cloth: 0x132531,
      wrap: 0x137970,
      skin: 0x9c8ba0,
      glow: 0x00d6eb,
      scale: 0.965,
    },
    {
      name: "烬将",
      primary: 0x381424,
      edge: 0x991b1f,
      cloth: 0x191020,
      wrap: 0x7e1127,
      skin: 0x5d4250,
      glow: 0xff3700,
      scale: 1.135,
    },
  ];
  const wave = (p, a, t, amp, rate) => {
    const x = a * rate + 1.6 * t + sin(t * 5 + a * 2);
    const dr = amp * (sin(x) + 0.42 * cos(x * 2.04) + 0.18 * sin(x * 3));
    p.x += sin(a) * dr;
    p.z += cos(a) * dr;
    return p;
  };
  function cords(b, path, width, colors, turns = 4) {
    for (let j = 0; j < colors.length; j++) {
      const t = (TAU * j) / colors.length;
      const chain = Array.from({ length: turns * 5 + 1 }, (_, i) => {
        const a = t + (TAU * i) / 5;
        const p = spline(path, i / (turns * 5));
        return [p[0], p[1] + sin(a) * width * 0.48, p[2] + cos(a) * width * 0.48, width * 0.55];
      });
      b.strand(chain, colors[j], K.CORD, { sides: 5, res: 1 });
    }
  }
  function cuirass(b, rank) {
    const { cloth, primary, edge, wrap, skin } = schools[rank];
    b.profile(
      [
        [-0.13, 0.167, 0.136],
        [0, 0.168, 0.138],
        [0.09, 0.189, 0.14],
        [0.196, 0.239, 0.166],
        [0.297, 0.29, 0.162],
        [0.343, 0.274, 0.142],
        [0.4, 0.127, 0.114],
        [0.434, 0.086, 0.089],
      ],
      cloth,
      K.SILK,
      { sides: 32, res: 3, bend: (p, a, t) => wave(p, a, t, 0.0085, 9) },
    );
    // A wrapped underkimono, white undercollar and two tailored front panels.
    b.profile(
      [
        [0.31, 0.149, 0.12],
        [0.394, 0.117, 0.104],
        [0.468, 0.088, 0.088],
        [0.575, 0.093, 0.093],
      ],
      skin,
      K.SKIN,
      { sides: 18, res: 2 },
    );
    // Raised, fitted collar covers the opening between neck and cuirass.
    b.profile(
      [
        [0.337, 0.15, 0.136],
        [0.389, 0.132, 0.12],
        [0.433, 0.114, 0.106],
        [0.457, 0.103, 0.098],
      ],
      midnight,
      K.SILK,
      { sides: 32, res: 3 },
    );
    b.belt(0.442, 0.112, 0.105, 0.016, primary, K.CORD);
    b.belt(0.45, 0.108, 0.102, 0.0038, brass, K.GOLD);
    for (const s of [1, -1]) {
      const depth = s === 1 ? 0 : 0.015;
      const pivot = (u, t, lift = 0) => {
        const x = s * (0.113 + 0.232 * u - 0.193 * t - 0.123 * t * u);
        const y = 0.401 - 0.502 * t - 0.155 * u + 0.062 * sin(t * PI);
        const z = 0.069 + 0.092 * sin(t * PI) + depth + 0.053 * (1 - u) + 0.036 * t - 0.098 * u * u;
        return vec(x, y, z + 0.009 * cos(t * 13 + u * 4) + 0.012 * sin(u * 13 + t * 2) + lift);
      };
      b.panel(12, 16, primary, K.BROCADE, pivot, 0.01);
      for (const [u, shade, w] of [
        [-0.044, ivory, 0.01],
        [0, midnight, 0.024],
        [0.093, brass, 0.0032],
        [0.119, edge, 0.0044],
      ]) {
        const chain = Array.from({ length: 13 }, (_, k) => [...pivot(u, k / 12, 0.013).toArray(), w]);
        b.strand(chain, shade, shade === brass ? K.GOLD : K.SILK, { res: 1, sides: 8, ratio: 0.72 });
      }
      // Collar curves over each shoulder and around the nape.
      b.strand(
        [
          [s * 0.109, 0.388, 0.092, 0.024],
          [s * 0.149, 0.406, 0.012, 0.059],
          [s * 0.128, 0.406, -0.119, 0.054],
          [s * 0.01, 0.405, -0.133, 0.042],
        ],
        primary,
        K.BROCADE,
        { ratio: 0.89, res: 5, sides: 16 },
      );
    }
    // Bound leather cuirass with riveted metal lames.
    for (let j = 0; j < 5; j++) {
      const y = -0.087 + 0.054 * j,
        w = 0.203 + j * 0.008,
        d = 0.185 + j * 0.009;
      b.profile(
        [
          [y, w, d],
          [y + 0.013, w + 0.004, d + 0.004],
          [y + 0.058, w - 0.002, d - 0.004],
        ],
        j % 2 ? iron : midnight,
        K.STEEL,
        {
          sides: 24,
          bend: (p, a) => {
            p.y += 0.028 * sin(a) ** 2 - 0.016 * cos(a * 2);
            return p;
          },
        },
      );
      for (const s of [-1, 1]) {
        const run = [];
        for (let k = 0; k <= 9; k++) {
          const angle = s * 0.142 * k;
          run.push([
            w * sin(angle),
            y + 0.028 * sin(angle) ** 2 - 0.016 * cos(angle * 2),
            (d + 0.003) * cos(angle),
            0.003,
          ]);
        }
        b.strand(run, j === 4 ? brass : 0x582635, K.GOLD, { res: 1, sides: 5 });
        for (const a of [0.45, 0.78, 1.11]) {
          const x = s * w * sin(a),
            z = (d + 0.005) * cos(a),
            l = y + 0.027;
          b.line([x - 0.008, l - 0.013, z], [x + 0.008, l + 0.017, z + 0.005], 0.0063, wrap);
          b.line([x + 0.008, l - 0.013, z], [x - 0.008, l + 0.017, z + 0.005], 0.006, wrap);
        }
      }
    }
    for (let j = 0; j < 2; j++) {
      const path = [
        [-0.17, 0.381, -0.03],
        [-0.217, 0.364, 0.132],
        [-0.139, 0.258, 0.243],
        [-0.044, 0.184, 0.291],
        [0.158, 0.206, 0.245],
        [0.26, 0.281, 0.136],
        [0.225, 0.339, -0.056],
      ];
      cords(
        b,
        path.map(([x, y, z]) => [x, y + 0.027 * j, z]),
        0.011,
        [brass, j ? edge : bright],
        9,
      );
    }
    const chain = [
      [-0.17, 0.391, 0.109],
      [-0.14, 0.287, 0.223],
      [-0.082, 0.213, 0.274],
      [0.026, 0.198, 0.283],
      [0.142, 0.231, 0.252],
      [0.213, 0.297, 0.126],
    ];
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      b.oval(
        spline(chain, t),
        [0.015, 0.016, 0.016],
        i % 4 === 0 ? bright : 0x33121a,
        i % 4 === 0 ? K.GOLD : K.STEEL,
        [0, 0, 0],
        8,
        5,
      );
    }
    crest(b, -0.033, 0.155, 0.294, 0.057, schools[rank].glow);
  }
  function crest(b, x, y, z, r, core) {
    b.oval([x, y, z], [r, r, 0.015], brass, K.GOLD, [0, 0, 0], 20, 7);
    b.oval([x, y, z + 0.006], [r * 0.86, r * 0.86, 0.015], midnight, K.STEEL, [0, 0, 0], 18, 7);
    for (let j = 0; j < 7; j++) {
      const a = (j * TAU) / 7;
      b.oval(
        [x + sin(a) * r * 0.55, y + cos(a) * r * 0.55, z + 0.019],
        [r * 0.094, r * 0.261, 0.0033],
        bright,
        K.GOLD,
        [0, 0, -a - 0.39],
        8,
        4,
      );
    }
    b.oval([x, y, z + 0.023], [r * 0.239, r * 0.239, 0.006], core, K.EYE, [0, 0, 0], 12, 6);
  }
  function sash(b, rank) {
    const { primary, cloth, wrap, edge } = schools[rank];
    b.profile(
      [
        [-0.273, 0.276, 0.172],
        [-0.12, 0.241, 0.17],
        [0.072, 0.206, 0.165],
        [0.128, 0.197, 0.167],
      ],
      cloth,
      K.SILK,
      { res: 3, sides: 30, bend: (p, a, t) => wave(p, a, t, 0.015 * (1 - t), 12) },
    );
    b.profile(
      [
        [-0.039, 0.246, 0.208],
        [0.017, 0.253, 0.215],
        [0.063, 0.245, 0.202],
        [0.107, 0.241, 0.196],
      ],
      edge,
      K.TRIM,
      {
        sides: 34,
        res: 2,
        bend: (p, a, t) => {
          p.y -= 0.034 * sin(a);
          return p;
        },
      },
    );
    for (let j = 0; j < 3; j++) {
      const y = 0.004 + 0.028 * j;
      b.profile(
        [
          [y, 0.257, 0.218],
          [y + 0.012, 0.259, 0.223],
          [y + 0.029, 0.251, 0.215],
        ],
        j === 1 ? primary : cloth,
        K.CORD,
        {
          sides: 36,
          bend: (p, a) => {
            p.y -= 0.036 * sin(a) - 0.008 * sin(4 * a + j);
            return p;
          },
        },
      );
    }
    for (let j = 0; j < 6; j++) {
      b.strand(
        [
          [0.127, 0.03, 0.183, 0.011],
          [0.058, 0.033, 0.229, 0.018],
          [0, 0.05, 0.24, 0.017],
          [0.06, 0.087, 0.237, 0.016],
          [0.072, 0.067, 0.211, 0.008],
        ].map(([x, y, z, r]) => [x + j * 0.005, y - j * 0.006, z + 0.002 * j, r]),
        wrap,
        K.CORD,
        { res: 2 },
      );
    }
    for (const s of [-1, 1]) {
      const path = [
        [0.082, 0.044, 0.205],
        [s * 0.144, -0.033, 0.25],
        [s * 0.172, -0.151, 0.257],
        [s * 0.213, -0.21, 0.268],
      ];
      cords(b, path, 0.011, [brass, wrap, edge], 7);
      b.belt(-0.211, 0.021, 0.021, 0.047, brass, K.GOLD, s * 0.213, 0.267);
      for (let j = -3; j <= 3; j++)
        b.strand(
          [
            [s * 0.213, -0.232, 0.269, 0.006],
            [s * 0.218 + j * 0.004, -0.322, 0.268, 0.006],
            [s * 0.23 + j * 0.008, -0.415 + 0.025 * sin(j * 4), 0.231, 0.001],
          ],
          j % 2 === 0 ? wrap : brass,
          K.CORD,
          { sides: 5, res: 2 },
        );
    }
    // An angled saya with horn fittings and a second cord behind the hip.
    const path = [
      [-0.244, 0.069, 0.122, 0.034],
      [-0.292, 0.018, -0.117, 0.031],
      [-0.354, -0.132, -0.44, 0.027],
      [-0.478, -0.192, -0.78, 0.024],
      [-0.552, -0.186, -0.952, 0.018],
    ];
    b.strand(path, primary, K.STEEL, { res: 5, sides: 14, ratio: 0.71, guide: [1, 0, 0] });
    for (const t of [0.004, 0.117, 0.17, 0.246, 0.93, 0.963])
      b.strand(
        [spline(path, t), spline(path, t + 0.018)].map(([x, y, z, r]) => [x, y, z, r + 0.003]),
        brass,
        K.GOLD,
        { sides: 12, res: 1 },
      );
  }
  function skirts(b, s, rank) {
    const { primary, edge, cloth } = schools[rank];
    // Split into forward and trailing panels. Each pleat is actual geometry,
    // including the gold selvage, so exposed hems keep their silhouette.
    const point = (u, t, lift = 0) => {
      const a = 0.15 + u * 2.98 + t * 0.057 * sin(PI * u);
      const r = 0.256 + 0.275 * t + 0.044 * sin(t * 3) + 0.027 * sin(u * 34 + 2 * t) + lift;
      const y = -0.007 - t * (0.483 + 0.24 * u + 0.088 * sin(PI * u) ** 2) + 0.06 * t * t * sin(6 * u + 1);
      return vec(
        s * (r * sin(a) + 0.086 * t * t + 0.092 * t * (1 - u)),
        y,
        r * 0.921 * cos(a) + 0.033 * (1 - u) - 0.428 * t * t + 0.035 * sin(7 * u + 3 * t),
      );
    };
    b.panel(34, 12, s < 0 ? primary : cloth, K.BROCADE, point, 0.007);
    for (let u of [0, 0.031, 0.983, 1]) {
      const path = Array.from({ length: 12 }, (_, k) => [
        ...point(u, k / 11, 0.007).toArray(),
        u === 0 ? 0.009 : 0.0038,
      ]);
      b.strand(path, u === 0 ? edge : brass, u === 0 ? K.SILK : K.GOLD, { res: 1, sides: 6 });
    }
    for (let t of [0.94, 0.989]) {
      const path = Array.from({ length: 39 }, (_, k) => [
        ...point(k / 38, t, 0.006).toArray(),
        t > 0.98 ? 0.008 : 0.0031,
      ]);
      b.strand(path, t > 0.98 ? edge : brass, t > 0.98 ? K.SILK : K.GOLD, { res: 1, sides: 6 });
    }
  }
  function shoulderArmor(b, s, rank) {
    const { primary, wrap, edge, cloth } = schools[rank];
    const armoured = (s === 1 && rank === 0) || rank === 2;
    b.profile(
      [
        [-0.357, 0.115, 0.117],
        [-0.325, 0.125, 0.129],
        [-0.268, 0.104, 0.117],
        [-0.167, 0.122, 0.125],
        [-0.104, 0.148, 0.151],
        [-0.021, 0.153, 0.144],
        [0.054, 0.115, 0.111],
        [0.089, 0.048, 0.05],
      ],
      armoured ? cloth : primary,
      armoured ? K.SILK : K.BROCADE,
      { res: 2, sides: 30, bend: (p, a, t) => wave(p, a, t, 0.009 + 0.006 * sin(6 * t), 7) },
    );
    if (armoured) {
      for (let j = 0; j < 5; j++) {
        const hw = 0.163 + j * 0.011;
        const y = 0.057 - j * 0.064;
        const point = (u, t, lift = 0) => {
          const a = u * PI * 1.21 - 0.24,
            r = hw + t * 0.026 + lift;
          return vec(
            s * (r * sin(a) + 0.018),
            y - 0.078 * t + 0.024 * sin(a) + 0.028 * cos(a) ** 2,
            r * cos(a) * 1.04,
          );
        };
        b.panel(18, 4, j % 2 ? 0x241826 : 0x301629, K.STEEL, point, 0.011);
        for (const t of [0, 0.85]) {
          const run = Array.from({ length: 19 }, (_, k) => [
            ...point(k / 18, t, 0.008).toArray(),
            t === 0 ? 0.006 : 0.003,
          ]);
          b.strand(run, t === 0 ? brass : edge, K.GOLD, { sides: 6, res: 1 });
        }
        for (let k = 0; k < 7; k++) {
          const u = (k + 0.63) / 7.7;
          b.line(
            point(u - 0.012, 0.16, 0.011).toArray(),
            point(u + 0.014, 0.78, 0.016).toArray(),
            0.007,
            wrap,
            K.CORD,
          );
          b.oval(point(u, 0.3, 0.018).toArray(), [0.009, 0.009, 0.009], bright, K.GOLD, [0, 0, 0], 6, 4);
        }
      }
    } else {
      const point = (u, t) => {
        const a = u * PI * 1.4 - 0.71,
          r = 0.148 + 0.083 * t + 0.012 * sin(28 * u + 9 * t);
        return vec(
          s * r * sin(a),
          -0.112 - t * (0.195 + 0.21 * u + 0.039 * sin(5 * u)),
          r * cos(a) - 0.234 * t * t,
        );
      };
      b.panel(24, 8, primary, K.BROCADE, point, 0.008);
      for (const t of [0.935, 0.99]) {
        b.strand(
          Array.from({ length: 26 }, (_, i) => [...point(i / 25, t).toArray(), 0.005]),
          t > 0.95 ? brass : edge,
          K.GOLD,
          { res: 1, sides: 5 },
        );
      }
    }
  }
  function glove(b, s, rank) {
    const { skin, wrap } = schools[rank];
    b.profile(
      [
        [-0.362, 0.048, 0.052],
        [-0.27, 0.054, 0.054],
        [-0.209, 0.061, 0.064],
        [-0.108, 0.081, 0.079],
        [-0.048, 0.087, 0.088],
        [0.02, 0.066, 0.064],
      ],
      midnight,
      K.LEATHER,
      { res: 3 },
    );
    for (let j = 0; j < 8; j++) {
      const r = 0.066 + 0.0051 * j;
      b.belt(
        -0.301 + j * 0.029,
        r,
        r,
        0.029,
        j === 0 || j === 7 ? brass : j % 2 ? iron : midnight,
        j === 0 || j === 7 ? K.GOLD : K.LEATHER,
      );
    }
    for (const side of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const r = 0.069 + 0.006 * j,
          y = -0.273 + 0.04 * j;
        b.strand(
          [
            [r * 0.65 * side, y, r * 0.8, 0.004],
            [0, y + 0.022, r + 0.012, 0.005],
            [-r * 0.71 * side, y + 0.044, r * 0.86, 0.004],
          ],
          wrap,
          K.CORD,
        );
      }
  }
  function legs(b, s, rank) {
    const { cloth, edge } = schools[rank];
    b.profile(
      [
        [-0.534, 0.078, 0.083],
        [-0.452, 0.12, 0.119],
        [-0.413, 0.128, 0.135],
        [-0.352, 0.137, 0.144],
        [-0.27, 0.158, 0.166],
        [-0.117, 0.133, 0.14],
        [0.024, 0.121, 0.124],
      ],
      cloth,
      K.SILK,
      { sides: 34, res: 3, bend: (p, a, t) => wave(p, a, t, 0.011, 9) },
    );
    b.belt(-0.455, 0.137, 0.139, 0.027, midnight, K.LEATHER);
    b.belt(-0.458, 0.138, 0.14, 0.008, brass, K.GOLD);
  }
  function boots(b, rank) {
    b.profile(
      [
        [-0.47, 0.065, 0.069],
        [-0.367, 0.072, 0.081],
        [-0.203, 0.094, 0.101],
        [-0.08, 0.088, 0.106],
        [0.032, 0.083, 0.09],
      ],
      midnight,
      K.LEATHER,
      { sides: 16, res: 2 },
    );
    for (let j = 0; j < 6; j++)
      b.belt(
        -0.371 + 0.041 * j,
        0.08 + 0.0037 * j,
        0.089 + 0.004 * j,
        0.034,
        j % 2 ? 0x493032 : iron,
        K.CORD,
      );
    b.oval([0, -0.051, 0.077], [0.103, 0.117, 0.071], schools[rank].primary, K.STEEL, [0, 0, 0], 14, 8);
    crest(b, 0, -0.043, 0.142, 0.044, brass);
    const knee = (u, t) => {
      const a = (u - 0.5) * 2.42;
      return vec(0.123 * sin(a) * (0.6 + 0.55 * t), -0.371 + 0.32 * t - 0.013 * cos(a * 2), 0.117 * cos(a));
    };
    b.panel(14, 6, iron, K.STEEL, knee, 0.009);
    for (const u of [0, 0.48, 0.96])
      b.strand(
        Array.from({ length: 6 }, (_, j) => [...knee(u, j / 5).toArray(), 0.005]),
        brass,
        K.GOLD,
        { res: 1 },
      );
    b.oval([0, -0.439, 0.074], [0.092, 0.079, 0.176], midnight, K.LEATHER, [0.08, 0, 0], 16, 7);
    b.oval([0, -0.493, 0.082], [0.099, 0.021, 0.18], 0x352233, K.LEATHER, [0, 0, 0], 16, 5);
    for (let j = 0; j < 4; j++) {
      const z = 0.072 + j * 0.037;
      b.strand(
        [
          [-0.09, -0.469, z, 0.006],
          [0, -0.37 - j * 0.008, z - 0.017, 0.009],
          [0.09, -0.469, z, 0.006],
        ],
        schools[rank].wrap,
        K.CORD,
      );
    }
  }
  // Reuse the same two GPU resources across every cast. Disposing the
  // only material between waves forces the next arrival to relink a
  // shadow program while it is already in view.
  const sole = new THREE.PlaneGeometry(1, 1);
  const shade = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;void main(){
        vec2 p=2.*st-1.;
        float f=1.-smoothstep(.25,1.,length(p));
        gl_FragColor=vec4(.028,.007,.029,.63*f*f);
      }`,
  });
  function makeShadow(world) {
    const disk = new THREE.Mesh(sole, shade);
    disk.rotation.x = -PI / 2;
    disk.userData.noCut = true;
    const group = new THREE.Group();
    for (let j = 0; j < 3; j++) group.add(disk.clone());
    world.add(group);
    return group;
  }
  // The free hand opens during the draw and folds back towards the ribs.
  // Rotate each fingertip with its claw, leaving the cuff on the wrist.
  // The mutable buffer is actor-local and gives up control after a cut.
  function animateClaw(node, spans) {
    const template = node.geometry;
    spans = template.userData.fingers ??= spans;
    const g = (node.geometry = template.clone());
    Chord.Section.indexSolids(g);
    g.userData.authored = node.userData.authored = false;
    const { position: p, normal: n } = g.attributes,
      rest = p.array.slice(),
      base = n.array.slice();
    const closed = p.array.slice(),
      normal = n.array.slice();
    for (let j = 0; j < spans.length; j++) {
      const [a, b] = spans[j],
        angle = 0.96 - 0.12 * j;
      for (let i = a; i < b; i++) {
        const k = i * 3;
        const extent = -rest[k + 1] - 0.108;
        const distal = THREE.MathUtils.smoothstep(extent, 0.024, 0.061);
        const joint = THREE.MathUtils.smoothstep(extent, -0.011, 0.019);
        let y = rest[k + 1],
          z = rest[k + 2],
          twist = 0;
        function flex(pivotY, pivotZ, radians) {
          const c = cos(radians),
            s = sin(radians),
            dy = y - pivotY,
            dz = z - pivotZ;
          y = pivotY + dy * c - dz * s;
          z = pivotZ + dy * s + dz * c;
          twist += radians;
        }
        flex(-0.149, 0.024, -distal * 0.692);
        flex(-0.112, 0.009, -joint * angle);
        closed[k] = rest[k] - (j - 1.5) * 0.009 * joint;
        closed[k + 1] = y;
        closed[k + 2] = z;
        normal[k + 1] = base[k + 1] * cos(twist) - base[k + 2] * sin(twist);
        normal[k + 2] = base[k + 1] * sin(twist) + base[k + 2] * cos(twist);
      }
    }
    g.boundingBox.expandByScalar(0.067);
    g.boundingSphere.radius += 0.067;
    let last = -1;
    return (value) => {
      if (node.geometry !== g || !node.visible || abs(last - value) < 0.004) return;
      last = value;
      for (let j = 0; j < spans.length; j++) {
        const [a, b] = spans[j],
          curl = THREE.MathUtils.smoothstep(value, 0.044 * j, 0.853 + 0.044 * j);
        for (let k = 3 * a; k < 3 * b; k++) {
          p.array[k] = rest[k] + curl * (closed[k] - rest[k]);
          n.array[k] = base[k] + curl * (normal[k] - base[k]);
        }
      }
      p.needsUpdate = n.needsUpdate = true;
    };
  }
  function make(scene, rank, lighting) {
    const root = group(scene),
      rig = group(root),
      hips = group(rig),
      chest = group(hips, 0, 0.128, 0),
      head = group(chest, 0, 0.581, 0);
    const legsList = [],
      armList = [],
      skirtsList = [],
      sashes = [],
      pieces = [];
    const settings = schools[rank],
      cloth = lighting.material(),
      put = (parent, label, fn) => mesh(parent, label + "-" + rank, cloth, fn);
    root.scale.setScalar(settings.scale);
    root.name = settings.name;
    const hair = Chord.Visages.create(head, rank, cloth);
    put(chest, "haori", (b) => cuirass(b, rank));
    put(hips, "sash", (b) => sash(b, rank));
    for (const side of [-1, 1]) {
      const thigh = group(hips, side * 0.121, 0, 0),
        calf = group(thigh, 0, -0.493, 0),
        skirt = group(hips);
      const upper = put(thigh, "leg-" + side, (b) => legs(b, side, rank));
      const lower = put(calf, "boot", (b) => boots(b, rank));
      put(skirt, "coat-" + side, (b) => skirts(b, side, rank));
      skirtsList.push({ side, skirt });
      legsList.push({ side, thigh, calf, upper, lower });
      const shoulderJoint = group(chest, side * 0.272, 0.287, 0),
        elbow = group(shoulderJoint, 0, -0.353, 0),
        wrist = group(elbow, 0, -0.331, 0);
      const grip = group(wrist, 0, 0.093, 0);
      const shoulder = put(shoulderJoint, "shoulder-" + side, (b) => shoulderArmor(b, side, rank));
      const forearm = put(elbow, "vambrace-" + side, (b) => glove(b, side, rank));
      const armed = side < 0 || rank === 2;
      let blade, handMesh, flex;
      if (armed) {
        const weapon = group(grip);
        weapon.scale.setScalar(rank === 2 ? 0.91 : 1.025);
        blade = mesh(weapon, "nagamaki", cloth, (b) => Chord.Weapon.steelwork(b, false));
        handMesh = put(grip, "armed-" + side, (b) => Chord.Weapon.fingers(b, side, settings.skin, false));
      } else {
        const spans = [];
        handMesh = put(wrist, "claw", (b) => {
          const skin = settings.skin;
          b.profile(
            [
              [-0.129, 0.031, 0.027, 0.003, 0.008],
              [-0.109, 0.061, 0.029, 0.002, 0.006],
              [-0.081, 0.067, 0.035, 0.001, 0.002],
              [-0.052, 0.056, 0.037, 0, 0.005],
              [-0.019, 0.045, 0.039],
              [0.017, 0.039, 0.036],
            ],
            0x251827,
            K.LEATHER,
            { sides: 17, res: 2 },
          );
          for (let j = 0; j < 4; j++) {
            const from = b.ids.length;
            const x = (j - 1.51) * 0.029,
              spread = (j - 1.41) * 0.014,
              l = [0.08, 0.107, 0.117, 0.099][j],
              bend = [0.074, 0.052, 0.029, 0.028][j];
            const path = [
              [x, -0.09, 0.002, 0.014],
              [x + 0.004, -0.116, 0.008, 0.014],
              [x + spread * 0.6, -0.118 - l * 0.34, 0.014, 0.0127],
              [x + spread * 0.93, -0.118 - l * 0.65, 0.014 + bend * 0.31, 0.011],
              [x + spread, -0.118 - l * 0.85, 0.027 + bend * 0.81, 0.009],
              [x + spread * 0.97, -0.118 - l * 0.91, 0.038 + bend * 0.99, 0.0061],
            ];
            b.strand(path, skin, K.SKIN, { sides: 9, res: 3, ratio: 0.95 });
            b.strand(
              [
                [x, -0.095, 0.002, 0.017],
                [x, -0.121, 0.009, 0.016],
                [x + spread * 0.21, -0.132, 0.011, 0.015],
              ],
              midnight,
              K.LEATHER,
              { sides: 9, res: 2 },
            );
            const [x2, y, z] = path.at(-1);
            b.strand(
              [
                [x2, y + 0.002, z - 0.007, 0.0072],
                [x2, y - 0.007, z + 0.016, 0.0055],
                [x2 * 0.94, y + 0.004, z + 0.047, 0.0002],
              ],
              indigo,
              K.HORN,
            );
            spans.push([from, b.ids.length]);
            b.line([x * 0.89, -0.042, -0.031], [x, -0.105, -0.022], 0.0044, brass, K.GOLD);
          }
          b.strand(
            [
              [0.035, -0.044, 0.007, 0.024],
              [0.056, -0.064, 0.024, 0.023],
              [0.078, -0.086, 0.051, 0.016],
              [0.098, -0.123, 0.071, 0.013],
              [0.09, -0.142, 0.093, 0.009],
            ],
            skin,
            K.SKIN,
            { sides: 10 },
          );
          b.strand(
            [
              [0.09, -0.142, 0.093, 0.009],
              [0.085, -0.148, 0.102, 0.006],
              [0.076, -0.161, 0.123, 0.0002],
            ],
            indigo,
            K.HORN,
          );
          b.belt(-0.04, 0.057, 0.044, 0.015, brass);
        });
        flex = animateClaw(handMesh, spans);
      }
      armList.push({
        side,
        shoulderJoint,
        elbow,
        wrist,
        grip,
        armed,
        shoulder,
        forearm,
        handMesh,
        blade,
        flex,
      });
      const streamer = group(chest, side * 0.093, 0.388, -0.106);
      const drape = Chord.Silk.make(streamer, side, rank, cloth, settings.wrap);
      sashes.push({ streamer, side, drape });
    }
    root.traverse((node) => {
      if (!node.isMesh) return;
      // The head already occludes the eye sockets in the light pass.
      if (!node.name.startsWith("sight-")) node.layers.enable(2);
      pieces.push(node);
    });
    // A socket is stored on its actual animated bone. At the instant of
    // separation it becomes a constraint between just the surviving parts.
    function socket(g, id, parent, offset, hinge = null) {
      const joint = { g, id, parent, offset, hinge };
      g.traverse((o) => {
        if (o.isMesh) o.userData.socket = joint;
      });
    }
    socket(head, "head", "core", vec(0, -0.128, 0));
    for (const { side, thigh, calf } of legsList) {
      socket(thigh, "hip" + side, "core", vec());
      socket(calf, "knee" + side, "hip" + side, vec(), [-1.15, 0.82]);
    }
    for (const { side, shoulderJoint, elbow } of armList) {
      socket(shoulderJoint, "arm" + side, "core", vec());
      socket(elbow, "elbow" + side, "arm" + side, vec(), [-0.92, 1.39]);
    }
    const shadow = makeShadow(scene);
    const figure = {
      name: settings.name,
      root,
      rig,
      hips,
      chest,
      head,
      rank,
      legsList,
      armList,
      skirtsList,
      sashes,
      hair,
      shadow,
      material: cloth,
      pieces,
    };
    return figure;
  }
  const pose = Chord.Performance.pose;
  // Keep reach tied to the mesh left in the attacker's hand. An amputated
  // branch contributes no threat. A broken sword is only a short blade.
  function lengthOf(arm) {
    if (arm.lost || !arm.handMesh.visible) return -1;
    if (!arm.blade?.visible) return 0;
    return Math.max(0, arm.blade.geometry.boundingBox.max.y - 0.056);
  }
  function attackEdge(arm) {
    const length = lengthOf(arm);
    if (length < 0) return null;
    if (length < 0.08) {
      const a = arm.wrist.getWorldPosition(vec());
      const b = arm.armed
        ? vec(0, -0.09, 0.041).applyMatrix4(arm.grip.matrixWorld)
        : vec(0, -0.218, 0.113).applyMatrix4(arm.wrist.matrixWorld);
      return { a, b, steel: false };
    }
    const a = Chord.Weapon.edge(0).applyMatrix4(arm.blade.matrixWorld);
    const b = Chord.Weapon.edge(Math.min(1, length / 1.026)).applyMatrix4(arm.blade.matrixWorld);
    return { a, b, steel: true };
  }
  // Sweep the blade between animation samples against the player's
  // body. Intersect the height interval first, then minimize distance
  // in XZ, so jumping over a low attack and stepping aside both work.
  function contactOf(before, edge, player, height, guarding = false) {
    if (!edge) return null;
    const { a, b } = edge;
    before ??= edge;
    const steps = Math.min(
      18,
      Math.max(1, Math.ceil(Math.max(before.a.distanceTo(a), before.b.distanceTo(b)) / 0.089)),
    );
    const p = vec(),
      v = vec();
    const radius = guarding ? 0.572 : edge.steel ? 0.255 : 0.312,
      low = player.y - height + 0.17,
      high = player.y + 0.14;
    for (let i = 0; i <= steps; i++) {
      p.lerpVectors(before.a, a, i / steps);
      v.lerpVectors(before.b, b, i / steps).sub(p);
      let lo = 0,
        hi = 1;
      if (Math.abs(v.y) < 1e-6) {
        if (p.y < low || p.y > high) continue;
      } else {
        const x = (low - p.y) / v.y,
          y = (high - p.y) / v.y;
        lo = Math.max(lo, Math.min(x, y));
        hi = Math.min(hi, Math.max(x, y));
        if (lo > hi) continue;
      }
      const u = ((player.x - p.x) * v.x + (player.z - p.z) * v.z) / (v.x * v.x + v.z * v.z + 1e-10);
      p.addScaledVector(v, THREE.MathUtils.clamp(u, lo, hi));
      if ((p.x - player.x) ** 2 + (p.z - player.z) ** 2 < radius * radius) return p;
    }
    return null;
  }
  function release(e) {
    e.root.removeFromParent();
    e.shadow.removeFromParent();
    for (const node of e.pieces) if (node.material !== e.material) node.material.dispose();
    e.material.dispose();
  }
  return { make, pose, release, schools, lengthOf, attackEdge, contactOf };
})();
