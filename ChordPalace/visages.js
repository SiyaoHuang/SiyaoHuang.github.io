/* A carved kiln mask. All strokes are fitted to the sculpt, including
   the narrow grooves along the lids and the seams in the glaze. */
Chord.Visages = (() => {
  "use strict";
  const { vec, mesh, group, K, spline, seeded } = Chord.Atelier;
  const { sin, cos, PI, exp, abs, sqrt, min, max, pow } = Math;
  const black = 0x110e19,
    bone = 0xe1c8ab,
    enamel = 0xffe9c4,
    gold = 0xc79651,
    scarlet = 0xb8181f;
  const profile = [
    [-0.171, 0.009, 0.016, 0.08],
    [-0.164, 0.054, 0.056, 0.054],
    [-0.137, 0.083, 0.093, 0.033],
    [-0.106, 0.102, 0.112, 0.013],
    [-0.074, 0.114, 0.122, 0.004],
    [-0.046, 0.131, 0.131, -0.002],
    [-0.008, 0.135, 0.133, -0.004],
    [0.033, 0.131, 0.133, -0.005],
    [0.069, 0.128, 0.137, -0.009],
    [0.103, 0.116, 0.123, -0.012],
    [0.138, 0.077, 0.094, -0.015],
    [0.157, 0.003, 0.004, -0.018],
  ];
  function bump(dx, dy, w, h) {
    return exp(-((dx * dx) / (w * w) + (dy * dy) / (h * h)));
  }
  function detail(x, y) {
    const a = abs(x);
    return (
      0.019 * bump(a - 0.061, y - 0.016 - 0.43 * a, 0.061, 0.021) -
      0.026 * bump(a - 0.058, y + 0.006 - 0.34 * a, 0.048, 0.019) +
      0.017 * bump(a - 0.091, y + 0.032 - 0.22 * a, 0.035, 0.019) +
      0.023 * bump(a - 0.003, y + 0.003, 0.016, 0.062) +
      0.035 * bump(a - 0.002, y + 0.039, 0.024, 0.019) +
      0.015 * bump(a - 0.026, y + 0.049, 0.013, 0.011) -
      0.009 * bump(a - 0.032, y - 0.062, 0.009, 0.026) +
      0.016 * bump(a - 0.056, y + 0.063, 0.021, 0.025) -
      0.018 * bump(a - 0.012, y + 0.102, 0.062, 0.021) +
      0.024 * bump(a - 0.002, y + 0.142, 0.045, 0.018)
    );
  }
  function headRow(y) {
    let i = 0;
    while (i + 2 < profile.length && profile[i + 1][0] < y) i++;
    const t = THREE.MathUtils.clamp((y - profile[i][0]) / (profile[i + 1][0] - profile[i][0]), 0, 1);
    const row = spline(profile, (i + t) / (profile.length - 1));
    row[0] = y;
    return row;
  }
  function surface(x, y, d = 0.001) {
    const [, w, r, z] = headRow(y);
    const c = sqrt(max(0, 1 - (x / w) ** 2));
    return vec(x, y, z + r * c + detail(x, y) * c * c + d);
  }
  function sculpt(b, rank) {
    const ivory = rank === 2 ? 0x33243a : bone;
    const mask = rank === 2 ? 0x211833 : rank === 1 ? 0xd7d8d3 : 0xf2dbb7;
    const paint = rank === 1 ? 0x184045 : rank === 2 ? 0xe79032 : scarlet;
    const eye = rank === 1 ? 0x00eaf4 : rank === 2 ? 0xf63911 : 0xff7806;
    const rows = Array.from({ length: 75 }, (_, i) => headRow(-0.171 + (i * 0.328) / 74));
    b.loft(rows.length - 1, 88, mask, K.BONE, (u, t, i) => {
      const [y, w, r, z] = rows[i],
        a = (u - 0.5) * PI * 2,
        x = w * sin(a);
      return vec(x, y, z + r * cos(a) + detail(x, y) * max(0, cos(a)) ** 2);
    });
    // A painted ribbon is resampled on the shaped face. Width is in metres.
    function brush(path, color, kind = K.INK, depth = 0.002, steps = 18) {
      b.panel(
        2,
        steps,
        color,
        kind,
        (u, t) => {
          const [x, y, width] = spline(path, t);
          const a = spline(path, max(0, t - 0.002)),
            c = spline(path, min(1, t + 0.002));
          const slope = Math.atan2(c[1] - a[1], c[0] - a[0]),
            k = (u - 0.5) * max(0.00012, width);
          return surface(x - k * sin(slope), y + k * cos(slope), depth);
        },
        0.00042,
      );
    }
    for (const s of [-1, 1]) {
      const line = (path, col, kind, depth, res) =>
        brush(
          path.map(([x, y, w]) => [x * s, y, w]),
          col,
          kind,
          depth,
          res,
        );
      // A tapered almond cut into the recess, an enamel eye inside.
      const lid = (t) => 0.0005 + 0.032 * t - 0.0028 * sin(t * PI);
      for (let layer = 0; layer < 2; layer++) {
        b.panel(
          22,
          6,
          layer ? (rank === 1 ? 0x154458 : 0x62120b) : black,
          layer ? K.SILK : K.INK,
          (u, v) => {
            const a = layer ? 0.087 : 0.1;
            const x = (layer ? 0.019 : 0.012) + a * u;
            const y = lid(u) + (v - 0.5) * (layer ? 0.022 : 0.035) * pow(max(0, sin(PI * u)), 0.66);
            return surface(s * x, y, layer ? 0.0035 : 0.0021);
          },
          0.00064,
        );
      }
      const ix = s * 0.055,
        iy = 0.012,
        z = surface(ix, iy).z;
      b.oval([ix, iy, z + 0.004], [0.0135, 0.013, 0.0044], eye, K.EYE, [0, 0, s * 0.26], 20, 10);
      b.oval([ix, iy, z + 0.008], [0.0031, 0.012, 0.0019], black, K.INK, [0, 0, s * 0.16], 10, 6);
      b.oval(
        [ix - 0.004, iy + 0.004, z + 0.011],
        [0.0028, 0.0035, 0.0014],
        0xfff9cb,
        K.GLOW,
        [0, 0, 0],
        8,
        5,
      );
      line(
        [
          [0.011, 0.006, 0.001],
          [0.039, 0.018, 0.012],
          [0.079, 0.038, 0.01],
          [0.114, 0.077, 0.001],
        ],
        black,
        K.INK,
        0.005,
      );
      line(
        [
          [0.003, 0.034, 0.0005],
          [0.019, 0.027, 0.006],
          [0.063, 0.052, 0.014],
          [0.096, 0.084, 0.009],
          [0.097, 0.106, 0.0002],
        ],
        paint,
        K.BONE,
        0.003,
      );
      line(
        [
          [0.029, 0.034, 0.001],
          [0.043, 0.046, 0.002],
          [0.076, 0.07, 0.005],
          [0.086, 0.094, 0.0004],
        ],
        gold,
        K.GOLD,
        0.0045,
      );
      line(
        [
          [0.012, 0.008, 0.0005],
          [0.039, -0.005, 0.004],
          [0.083, 0.006, 0.005],
          [0.119, 0.031, 0.0001],
        ],
        black,
        K.INK,
        0.004,
      );
      line(
        [
          [0.022, -0.005, 0.001],
          [0.052, -0.016, 0.007],
          [0.084, -0.013, 0.018],
          [0.121, 0.011, 0.001],
        ],
        paint,
        K.BONE,
        0.0025,
      );
      line(
        [
          [0.063, -0.007, 0.001],
          [0.086, -0.032, 0.009],
          [0.107, -0.071, 0.001],
        ],
        paint,
        K.BONE,
        0.003,
      );
      line(
        [
          [0.033, -0.023, 0.0001],
          [0.052, -0.041, 0.0025],
          [0.095, -0.055, 0.002],
        ],
        0x3e2023,
        K.INK,
        0.0024,
      );
      line(
        [
          [0.005, -0.056, 0.001],
          [0.016, -0.049, 0.008],
          [0.029, -0.05, 0.003],
          [0.036, -0.057, 0.0005],
        ],
        black,
        K.INK,
        0.003,
      );
      line(
        [
          [0.011, -0.038, 0.001],
          [0.028, -0.026, 0.0015],
          [0.023, 0.009, 0.001],
        ],
        0x874337,
        K.BONE,
        0.0023,
      );
      line(
        [
          [0.009, -0.129, 0.0004],
          [0.038, -0.139, 0.007],
          [0.065, -0.121, 0.002],
        ],
        paint,
        K.BONE,
        0.0028,
      );
      line(
        [
          [0.021, -0.124, 0.001],
          [0.049, -0.125, 0.003],
          [0.088, -0.088, 0.008],
          [0.108, -0.064, 0.0001],
        ],
        black,
        K.INK,
        0.0026,
      );
      line(
        [
          [0.077, 0.041, 0.001],
          [0.105, 0.062, 0.002],
          [0.115, 0.093, 0.001],
        ],
        black,
        K.INK,
        0.003,
      );
      // Horns taper and turn back into the hair. Each has a gilded socket.
      const horn = [
        [s * 0.092, 0.093, 0.061, 0.031],
        [s * 0.114, 0.142, 0.083, 0.03],
        [s * 0.133, 0.201, 0.099, 0.021],
        [s * 0.162, 0.266, 0.086, 0.009],
        [s * 0.162, 0.314, 0.046, 0.00015],
      ];
      if (rank === 2 || (s > 0 && rank === 1))
        for (const q of horn) {
          q[1] *= 1.16;
          q[0] *= 1.18;
        }
      if (rank !== 1) b.strand(horn, rank === 2 ? 0xe6a543 : 0xe6d3a9, K.HORN, { sides: 18, res: 6 });
      if (rank !== 1)
        for (const t of [0.04, 0.101, 0.14, 0.23]) {
          const pt = spline(horn, t),
            p2 = spline(horn, t + 0.013);
          pt[3] *= 1.065;
          p2[3] *= 1.065;
          b.strand([pt, p2], gold, K.GOLD, { sides: 16, res: 1 });
        }
      // Gold repairs deliberately break the symmetry.
      if (s < 0) {
        line(
          [
            [0.033, 0.125, 0.002],
            [0.045, 0.078, 0.003],
            [0.033, 0.052, 0.002],
            [0.06, 0.042, 0.0008],
          ],
          gold,
          K.GOLD,
          0.0048,
          27,
        );
        line(
          [
            [0.043, 0.081, 0.0003],
            [0.023, 0.079, 0.002],
            [0.019, 0.064, 0.0003],
          ],
          gold,
          K.GOLD,
          0.005,
        );
        line(
          [
            [0.046, 0.0, 0.0001],
            [0.041, -0.025, 0.003],
            [0.065, -0.042, 0.002],
            [0.044, -0.072, 0.001],
          ],
          gold,
          K.GOLD,
          0.005,
        );
      }
      const ear = [
        [s * 0.103, -0.043, -0.011, 0.034],
        [s * 0.15, -0.012, -0.026, 0.026],
        [s * 0.194, 0.047, -0.057, 0.0006],
      ];
      b.strand(ear, ivory, K.BONE, { sides: 9, res: 4, ratio: 0.55 });
      b.strand(
        [
          [s * 0.121, -0.042, -0.011, 0.005],
          [s * 0.141, -0.071, 0.002, 0.004],
          [s * 0.152, -0.113, 0.006, 0.005],
        ],
        gold,
        K.GOLD,
        { res: 3, sides: 6 },
      );
      b.oval([s * 0.153, -0.112, 0.008], [0.011, 0.016, 0.008], gold, K.GOLD);
      b.strand(
        [
          [s * 0.153, -0.117, 0.007, 0.008],
          [s * 0.159, -0.163, 0.006, 0.017],
          [s * 0.173, -0.224, -0.005, 0.002],
        ],
        paint,
        K.CORD,
      );
    }
    // The three masks come from different courts. The frost mask has
    // lacquered fox ears and a cut-out muzzle, the war mask a barred jaw.
    const ridge = (s, path, tint, kind = K.INK, depth = 0.004, steps = 20) =>
      brush(
        path.map(([x, y, w]) => [x * s, y, w]),
        tint,
        kind,
        depth,
        steps,
      );
    if (rank === 1) {
      for (const s of [-1, 1]) {
        const ear = (u, t, h = 0) =>
          vec(
            s * (0.067 + 0.101 * u * (1 - t) + t * 0.114),
            0.072 + 0.247 * t + 0.03 * sin(PI * u),
            0.028 + 0.056 * sin(u * PI) * (1 - t) - 0.095 * t * t + h,
          );
        b.panel(12, 14, 0xede5ce, K.BONE, ear, 0.014);
        b.panel(10, 11, 0x12283c, K.INK, (u, t) => ear(0.15 + 0.69 * u, 0.065 + 0.773 * t, 0.014), 0.003);
        b.panel(9, 10, 0x4aa0ac, K.STEEL, (u, t) => ear(0.32 + 0.42 * u, 0.084 + 0.54 * t, 0.021), 0.001);
        ridge(
          s,
          [
            [0.009, -0.016, 0.002],
            [0.037, -0.057, 0.011],
            [0.089, -0.098, 0.006],
            [0.106, -0.061, 0.001],
          ],
          paint,
          K.INK,
        );
        for (let j = 0; j < 3; j++)
          ridge(
            s,
            [
              [0.043, -0.057 - j * 0.012, 0.001],
              [0.062, -0.056 - j * 0.011, 0.004],
              [0.102, -0.036 - j * 0.014, 0.0003],
            ],
            paint,
          );
        ridge(
          s,
          [
            [0, -0.088, 0.002],
            [0.023, -0.098, 0.006],
            [0.049, -0.095, 0.003],
            [0.082, -0.072, 0.0005],
          ],
          black,
        );
        ridge(
          s,
          [
            [0.004, -0.096, 0.003],
            [0.026, -0.105, 0.003],
            [0.043, -0.102, 0.001],
          ],
          gold,
          K.GOLD,
        );
      }
      b.oval([0, -0.05, 0.176], [0.018, 0.009, 0.008], black, K.INK);
    } else if (rank === 2) {
      for (const s of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          ridge(
            s,
            [
              [0.003, -0.066 - j * 0.019, 0.011],
              [0.034, -0.073 - j * 0.019, 0.015],
              [0.085 - j * 0.009, -0.062 - j * 0.016, 0.011],
              [0.112 - j * 0.014, -0.049 - j * 0.014, 0.001],
            ],
            0x9c4920,
            K.GOLD,
            0.008,
          );
          ridge(
            s,
            [
              [0.006, -0.067 - j * 0.019, 0.002],
              [0.036, -0.073 - j * 0.019, 0.003],
              [0.089 - j * 0.009, -0.064 - j * 0.016, 0.001],
            ],
            0xffc458,
            K.EYE,
            0.009,
          );
        }
        b.strand(
          [
            [0.052 * s, -0.116, 0.109, 0.019],
            [0.076 * s, -0.097, 0.14, 0.017],
            [0.094 * s, -0.066, 0.161, 0.011],
            [0.1 * s, -0.028, 0.16, 0.0005],
          ],
          0xe3ae64,
          K.GOLD,
          { res: 6, sides: 15 },
        );
        b.strand(
          [
            [0.076 * s, 0.082, 0.056, 0.027],
            [0.21 * s, 0.13, 0.044, 0.042],
            [0.293 * s, 0.242, 0.069, 0.019],
            [0.272 * s, 0.333, 0.081, 0.0002],
          ],
          0x8e4320,
          K.GOLD,
          { sides: 16, res: 5, ratio: 0.68 },
        );
      }
    } else {
      // Carved mouth, irregular teeth and two pairs of projecting fangs.
      function smile(u) {
        return -0.09 + 0.013 * abs(u) ** 1.75 + 0.003 * sin(u * 3.2);
      }
      b.panel(
        40,
        9,
        0x260814,
        K.INK,
        (u, v) => {
          const f = 2 * u - 1;
          return surface(0.089 * f, smile(f) + (0.5 - v) * (0.032 * (1 - f * f) + 0.004), 0.0048);
        },
        0.0013,
      );
      for (const s of [-1, 1]) {
        ridge(
          s,
          [
            [0.003, -0.064, 0.001],
            [0.02, -0.063, 0.005],
            [0.045, -0.064, 0.004],
            [0.078, -0.072, 0.001],
          ],
          0x751a19,
          K.INK,
        );
        ridge(
          s,
          [
            [0.002, -0.109, 0.003],
            [0.017, -0.113, 0.005],
            [0.042, -0.108, 0.004],
            [0.082, -0.084, 0.0001],
          ],
          scarlet,
          K.INK,
        );
        ridge(
          s,
          [
            [0.002, -0.066, 0.002],
            [0.026, -0.067, 0.003],
            [0.041, -0.072, 0.001],
          ],
          gold,
          K.GOLD,
          0.0047,
        );
        ridge(
          s,
          [
            [0.047, -0.028, 0.0001],
            [0.072, -0.035, 0.008],
            [0.108, -0.043, 0.016],
            [0.119, -0.03, 0.001],
          ],
          scarlet,
          K.INK,
        );
        for (let j = 0; j < 3; j++) {
          const x = s * (0.007 + 0.014 * j),
            y = smile(x / 0.089) + 0.013;
          const p = surface(x, y, 0.008);
          b.strand(
            [
              [x, y, p.z, 0.007],
              [x * 0.95, y - 0.006, p.z + 0.004, 0.0069],
              [x * 0.96, y - 0.011 - (j === 0 ? 0.003 : 0), p.z + 0.006, 0.0015],
            ],
            ivory,
            K.BONE,
            { res: 3, sides: 8, ratio: 0.61 },
          );
        }
        // Crowded dark gums and two long, asymmetrical canines.
        const p = surface(0.052 * s, -0.073, 0.005);
        b.strand(
          [
            [p.x, p.y, p.z, 0.011],
            [0.057 * s, -0.085, p.z + 0.018, 0.011],
            [0.055 * s, -0.109, p.z + 0.027, 0.006],
            [0.046 * s, -0.129, p.z + 0.025, 0.0003],
          ],
          enamel,
          K.BONE,
          { sides: 14, res: 5 },
        );
        const l = surface(0.074 * s, -0.099, 0.007);
        b.strand(
          [
            [l.x, l.y, l.z, 0.008],
            [0.079 * s, -0.087, l.z + 0.012, 0.007],
            [0.084 * s, -0.063, l.z + 0.015, 0.0004],
          ],
          ivory,
          K.BONE,
          { sides: 12, res: 4 },
        );
        ridge(
          s,
          [
            [0.028, -0.017, 0.001],
            [0.049, -0.025, 0.004],
            [0.09, -0.025, 0.003],
            [0.111, -0.01, 0.0002],
          ],
          0x522020,
          K.INK,
          0.006,
        );
        ridge(
          s,
          [
            [0.044, -0.019, 0.0003],
            [0.074, -0.021, 0.0017],
            [0.101, -0.016, 0.0002],
          ],
          gold,
          K.GOLD,
          0.005,
        );
      }
    }
    brush(
      [
        [0, 0.143, 0.001],
        [0, 0.103, 0.013],
        [0, 0.075, 0.006],
        [0, 0.054, 0.001],
      ],
      paint,
      K.BONE,
      0.0017,
    );
    brush(
      [
        [0, -0.133, 0.011],
        [0, -0.153, 0.006],
        [0, -0.169, 0.0001],
      ],
      black,
      K.INK,
      0.002,
    );
  }
  function mane(b, rank) {
    const rng = seeded(321 + rank);
    const hair =
      rank === 1 ? [0xbeb5bb, 0x857f92, 0xaea5b2, 0xe8d5bd] : [0x160f1f, 0x211c2c, 0x251c27, 0x31172b];
    b.oval([0, 0.041, -0.069], [0.158, 0.181, 0.146], hair[1], K.HAIR, [0, 0, 0], 20, 14);
    for (let i = 0; i < 47; i++) {
      const a = i * 2.3999,
        side = sin(a) > 0 ? 1 : -1,
        sz = 0.027 + 0.027 * rng(),
        length = 0.16 + 0.19 * rng();
      const c = hair[i % 4],
        lean = 0.12 * rng();
      const x = 0.08 * sin(a),
        z = -0.082 + 0.062 * cos(a);
      const path = [
        [x * 0.25, 0.124, z, 0.042],
        [x, 0.191 + 0.041 * rng(), z - 0.022, sz],
        [side * (0.088 + 0.054 * rng()), 0.137 + lean, -0.101 + 0.053 * cos(a), sz * 0.93],
        [side * (0.14 + lean), 0.015 + 0.26 * rng(), z - 0.128, sz * 0.72],
        [side * (0.17 + lean), 0.05 + 0.19 * cos(a), z - length, 0.0003],
      ];
      b.strand(path, c, K.HAIR, { sides: 6, res: 4, ratio: 0.39, twist: side * 1.02 });
    }
    for (let side of [-1, 1]) {
      for (let j = 0; j < 10; j++) {
        const width = 0.019 + 0.017 * rng();
        b.strand(
          [
            [side * (0.07 + rng() * 0.08), 0.143, -0.071, 0.025],
            [side * (0.146 + 0.018 * rng()), 0.076, 0.024 - j * 0.012, width],
            [side * (0.127 + 0.069 * rng()), -0.033, 0.059 - j * 0.013, width * 0.7],
            [side * (0.16 + 0.1 * rng()), -0.105, 0.032 - j * 0.016, width * 0.35],
            [side * (0.142 + 0.13 * rng()), -0.164 - rng() * 0.121, -0.046 - j * 0.012, 0.0004],
          ],
          hair[j % 4],
          K.HAIR,
          { sides: 7, res: 3, ratio: 0.41 },
        );
      }
    }
    // Stagger the part and let the short strands cross the brows.
    for (let j = 0; j < 16; j++) {
      const f = (j - 7) / 8,
        drop = rng() * 0.086 + (j === 4 || j === 9 ? 0.056 : 0);
      const w = 0.014 + 0.018 * rng(),
        side = f < 0 ? -1 : 1;
      const fringe = [
        [(f - 0.45) * 0.044, 0.139, -0.137, 0.029],
        [(f - 0.21) * 0.11, 0.199 + 0.04 * rng(), -0.017, w * 1.4],
        [f * 0.087 - 0.016, 0.167 + 0.019 * rng(), 0.096, w],
        [f * 0.113 - 0.018, 0.105 - drop * 0.26, 0.132 - 0.034 * abs(f), w * 0.53],
        [f * 0.163 - 0.002, 0.095 - drop, 0.161 - 0.057 * abs(f), 0.0002],
      ];
      b.strand(fringe, hair[j % 4], K.HAIR, { sides: 6, res: 5, ratio: 0.34, twist: side * 0.8 });
      b.strand(
        fringe.map(([x, y, z, r], i) => [x - 0.015 + sin(j + i) * 0.008, y + 0.004, z + 0.01, r * 0.061]),
        hair[(j + 1) % 4],
        K.HAIR,
        { sides: 4, res: 4 },
      );
    }
  }
  function create(head, rank, material) {
    mesh(head, "mask-" + rank, material, (b) =>
      rank === 2 ? sculpt(b, rank) : Chord.Lacquer.sculpt(b, rank),
    );
    mesh(head, "mane-" + rank, material, (b) =>
      rank === 2 ? mane(b, rank) : Chord.Lacquer.locks(b, rank === 1),
    );
    const ties = [];
    for (const s of [-1, 1]) {
      const g = group(head, s * 0.126, 0.037, -0.084);
      ties.push(g);
      mesh(g, "mane-tail-" + s + "-" + rank, material, (b) => {
        const rng = seeded(s + 45);
        for (let j = 0; j < (rank === 1 ? 12 : rank === 0 ? 8 : 21); j++) {
          const f = rng() - 0.38,
            l = 0.33 + 0.39 * rng(),
            t = 0.016 + 0.035 * rng();
          const w = j % 4 === 0 ? t * 0.14 : t;
          const lean = 0.067 * rng(),
            turn = 0.14 * rng();
          const path = [
            [0, 0.051, 0, 0.026],
            [s * (0.078 + lean), 0.075 + turn * 0.36, -0.106, w],
            [s * (0.121 + 0.13 * f), 0.012 + lean, -0.195 - turn, w * 1.2],
            [s * (0.184 + 0.123 * f), -0.117 + turn * 0.78, -0.243 - lean, w * 0.71],
            [s * (0.136 + turn * 0.75), -0.184 - 0.18 * f, -0.381 - turn, w * 0.4],
            [
              s * (0.13 + turn + 0.22 * f),
              -0.123 - l * (0.42 + f * 0.41),
              -0.42 - 0.2 * f - rng() * 0.32,
              0.00014,
            ],
          ];
          if (rank < 2)
            for (let k = 0; k < path.length; k++) {
              const t = k / (path.length - 1),
                p = path[k];
              p[0] *= rank === 0 ? 0.66 : 0.51;
              p[1] += (rank === 1 ? -0.303 : 0.28) * t;
              p[2] += rank === 1 ? 0.128 * t : -0.038 * t;
            }
          b.strand(path, rank === 1 ? 0xb2bfe9 : j % 3 ? 0x1b1322 : 0x341824, K.HAIR, {
            sides: 6,
            res: 4,
            ratio: 0.29,
            twist: 0.6 + 2.33 * f,
          });
          if (j % 2 === 1)
            b.strand(
              path.map(([x, y, z, r], k) => [
                x + s * 0.024 * sin(k + j),
                y + sin(j) * 0.035,
                z + 0.028,
                r * 0.09,
              ]),
              rank === 1 ? 0xdabca7 : 0x311326,
              K.HAIR,
              { sides: 4, res: 4, ratio: 0.55 },
            );
        }
      });
    }
    if (rank !== 2) {
      ties.eyes = Chord.Faces.rig(head, rank, material);
      const pivot = group(head, 0, 0.143, 0.08);
      const fringe = mesh(pivot, "forelock-" + rank, material, (b) =>
        Chord.Lacquer.fringeMesh(b, rank === 1),
      );
      fringe.position.copy(pivot.position).negate();
      ties.fringe = pivot;
    }
    return ties;
  }
  return { create };
})();
