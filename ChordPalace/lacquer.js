/* Cloth embroidery, fittings and hair for the two bridge fighters. */
Chord.Lacquer = (() => {
  const { vec, K, seeded, spline } = Chord.Atelier;
  const { sin, cos, max, min, abs, PI, exp } = Math;
  function paint() {
    const sheet = document.createElement("canvas");
    sheet.width = 2048;
    sheet.height = 1024;
    const c = sheet.getContext("2d", { alpha: false });
    c.lineCap = c.lineJoin = "round";
    const fill = (d, col) => {
      c.fillStyle = col;
      c.fill(typeof d === "string" ? new Path2D(d) : d);
    };
    const stroke = (d, col, w = 1) => {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.stroke(typeof d === "string" ? new Path2D(d) : d);
    };
    const oval = (x, y, w, h, col, tilt = 0) => {
      c.beginPath();
      c.ellipse(x, y, w, h, tilt, 0, PI * 2);
      c.fillStyle = col;
      c.fill();
    };
    fabric(c, fill, stroke, oval);
    const texture = new THREE.CanvasTexture(sheet);
    texture.anisotropy = 8;
    return texture;
  }
  function fabric(c, fill, stroke, oval) {
    const rng = seeded(97713);
    c.save();
    c.beginPath();
    c.rect(0, 0, 2048, 1024);
    c.clip();
    c.fillStyle = "#140e32";
    c.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 2; i++) {
      c.save();
      c.translate(1024 * i, 0);
      c.beginPath();
      c.rect(0, 0, 1024, 1024);
      c.clip();
      const threads = i ? ["#22497a", "#447699", "#79d8d4"] : ["#692033", "#93202f", "#cf4632"];
      for (let row = 0; row < 18; row++)
        for (let col = -1; col < 9; col++) {
          c.strokeStyle = threads[0];
          c.lineWidth = 2.6;
          for (let ring = 10; ring < 65; ring += 9) {
            c.beginPath();
            c.arc(128 * col + 64 * (row % 2), 64 * row, ring, PI, 2 * PI);
            c.stroke();
          }
        }
      // Curving branches and foil flowers woven into the lower atlas.
      function blossom(x, y, r) {
        c.save();
        c.translate(x, y);
        c.rotate(0.9 * rng());
        c.scale(r / 100, r / 100);
        for (let k = 0; k < 5; k++) {
          c.rotate(PI * 0.4);
          const petal = "M0 2 C-17 -5 -73 -65 -14 -99 L0 -84 14 -99 C69 -73 25 -9 0 2Z";
          fill(petal, threads[2]);
          stroke(petal, "#ffcf77", 5);
          stroke("M0 0L-22 -57M0 -12L0 -77M3 -13L23 -63", threads[1], 3);
          stroke("M0 7Q-12 -15 0 -49", "#ffe7a6", 3.3);
          oval(0, -48, 4.5, 4.5, "#ffeaab");
        }
        oval(0, 0, 13, 13, "#f0ba54");
        c.restore();
      }
      for (let k = 0; k < 3; k++) {
        c.save();
        c.translate(162 + 398 * k, 1170 - 130 * k);
        c.rotate((k % 2 === 0 ? 1 : -1) * 0.31);
        const stem = "M0 0 Q-228 -340 6 -530 T35 -1221";
        stroke(stem, "#cf8537", 7);
        stroke(stem, "#ffe09b", 1.8);
        for (let j = 0; j < 10; j++) {
          const y = -85 - j * 103,
            x = -104 * sin(j * 0.68);
          const dir = j % 2 === 0 ? 1 : -1;
          c.save();
          c.translate(x, y);
          c.scale(dir, 1);
          stroke("M0 0 Q91 -2 172 -118", "#e6ac50", 3.7);
          fill("M15 -3Q48 -56 69 -62 Q70 -22 15 -3Z", threads[1]);
          stroke("M32 -17L66 -59", "#f2cb80", 2.4);
          if (j % 3 === 1) blossom(137, -88, 37 + rng() * 24);
          else if (j % 3 === 0) blossom(0, 0, 59 + rng() * 42);
          else for (let p = 0; p < 6; p++) oval(94 + rng() * 62, -92 - rng() * 51, 5, 10, "#f0b967", 0.8);
          c.restore();
        }
        c.restore();
      }
      for (let y of [12, 35, 991, 1014]) {
        c.fillStyle = "#f8bf59";
        c.fillRect(0, y, 1024, 6);
        for (let x = 0; x < 1024; x += 21) oval(x, y + 7, 3, 3, "#f6e9aa");
      }
      c.restore();
    }
    c.restore();
  }
  function sculpt(b, rank) {
    const frost = rank === 1;
    Chord.Faces.sculpt(b, rank);
    for (let s of [-1, 1]) {
      // Pinna, ear cuff, a split hoop, suspended lacquer and an inlay.
      b.oval(
        [s * 0.129, -0.021, -0.009],
        [0.024, 0.052, 0.016],
        frost ? 0xf9d9c5 : 0xfbb19b,
        K.SKIN,
        [0.12, 0, -0.24 * s],
        24,
        11,
      );
      b.strand(
        [
          [0.136 * s, -0.029, 0.004, 0.003],
          [0.142 * s, 0.002, 0.01, 0.004],
          [0.123 * s, 0.017, 0.008, 0.003],
        ],
        0xa45856,
        K.SKIN,
        { sides: 7, res: 5 },
      );
      b.oval([s * 0.14, -0.062, 0.013], [0.011, 0.011, 0.008], 0xf6c361, K.GOLD);
      b.strand(
        [
          [0.14 * s, -0.06, 0.012, 0.003],
          [0.153 * s, -0.09, 0.026, 0.004],
          [0.153 * s, -0.127, 0.052, 0.002],
        ],
        0xfec068,
        K.GOLD,
      );
      b.profile(
        [
          [-0.207, 0.001, 0.001],
          [-0.176, 0.015, 0.008],
          [-0.151, 0.01, 0.009],
          [-0.127, 0.001, 0.001],
        ],
        frost ? 0x057c9f : 0xc81720,
        K.EYE,
        { at: vec(0.153 * s, 0, 0.058), sides: 6 },
      );
      b.line([0.153 * s, -0.155, 0.069], [0.153 * s, -0.19, 0.066], 0.00155, 0xffe692, K.GOLD);
      const horn = frost
        ? [
            [0.105 * s, 0.079, 0.062, 0.022],
            [0.162 * s, 0.112, 0.038, 0.029],
            [0.205 * s, 0.196, 0.016, 0.016],
            [0.234 * s, 0.269, -0.046, 0.0002],
          ]
        : [
            [0.091 * s, 0.089, 0.082, 0.028],
            [0.123 * s, 0.131, 0.112, 0.028],
            [0.147 * s, 0.205, 0.114, 0.02],
            [0.153 * s, 0.258, 0.086, 0.009],
            [0.155 * s, 0.298, 0.042, 0.00024],
          ];
      if (frost) {
        const ear = (u, t, d = 0) =>
          vec(
            s * (0.073 + 0.114 * u * (1 - t) + t * 0.137),
            0.083 + 0.225 * t + 0.021 * sin(PI * u),
            0.005 + 0.047 * sin(u * PI) * (1 - t) - 0.048 * t + d,
          );
        b.panel(14, 16, 0xdfd5e1, K.SILK, ear, 0.018);
        b.panel(13, 12, 0x24426b, K.SILK, (u, t) => ear(0.17 + 0.7 * u, 0.04 + 0.775 * t, 0.017), 0.006);
        b.panel(8, 9, 0x137f9e, K.SILK, (u, t) => ear(0.32 + 0.34 * u, 0.043 + 0.44 * t, 0.023), 0.003);
      }
      if (!frost) b.strand(horn, 0xc94a2a, K.HORN, { res: 6, sides: 20 });
      if (!frost)
        for (let t of [0.061, 0.123, 0.184, 0.27]) {
          const span = [spline(horn, t), spline(horn, t + 0.02)];
          for (const p of span) p[3] *= 1.066;
          b.strand(span, 0xe89c48, K.GOLD, { sides: 14, res: 1 });
        }
    }
  }
  // Distinct hair silhouettes, from pointed locks rather than alpha cards.
  // The ends and the edge accents are separate, closed pieces of geometry.
  function comb(b, frost) {
    const rng = seeded(frost ? 471 : 903);
    const tone = frost ? [0xf1eef8, 0xbbc2e8, 0xe8e5fc, 0xbecce7] : [0x261525, 0x34101f, 0x291124, 0x491828];
    const clump = (path, idx, twist = 0, guide = [0, 0, 1]) => {
      b.strand(path, tone[idx % 4], K.HAIR, { res: 4, sides: 9, ratio: 0.36, twist, guide });
      if (idx % 2 === 0) {
        b.strand(
          path.map(([x, y, z, w], j) => [x + w * 0.68, y + w * 0.23, z + w * 0.221, 0.053 * w]),
          frost ? 0xffe8c9 : 0x7f3141,
          K.HAIR,
          { res: 4, sides: 6, ratio: 0.65 },
        );
      }
    };
    return { clump, rng, tone };
  }
  // Hinged at the forehead, independent of the hair at the nape.
  function fringeMesh(b, frost) {
    const { clump, rng } = comb(b, frost);
    // Separate locks start at different roots near the crown. Sweep the
    // red fighter's fringe away from the eyes, part the other to one side.
    const fringe = frost
      ? [
          [-102, -143, -39, 29],
          [-91, -105, -75, 25],
          [-76, -127, -11, 29],
          [-62, -98, -8, 32],
          [-49, -85, 31, 30],
          [-27, -57, 36, 35],
          [-12, -38, 25, 25],
          [7, -33, 2, 18],
          [18, 14, 35, 23],
          [35, 10, 12, 12],
          [47, 81, 38, 27],
          [68, 104, -28, 34],
          [87, 129, -45, 24],
          [99, 112, -24, 21],
        ]
      : [
          [-103, -139, -58, 27],
          [-87, -102, -53, 25],
          [-73, -123, 4, 33],
          [-52, -83, 34, 32],
          [-46, -105, 8, 21],
          [-23, -52, 42, 25],
          [-14, -26, 66, 31],
          [2, 13, 72, 24],
          [19, 84, 58, 33],
          [33, 97, 12, 35],
          [54, 144, -28, 30],
          [72, 111, -4, 24],
          [95, 135, -46, 29],
          [-3, -24, -6, 15],
          [3, -5, 26, 11],
          [26, 67, 19, 14],
        ];
    for (let j = 0; j < fringe.length; j++) {
      const [X, T, Y, W] = fringe[j],
        x = X * 0.001,
        w = W * 0.001,
        tx = T * 0.001,
        ty = Y * 0.001;
      const s = Math.sign(x),
        f = abs(x) / 0.114;
      const part = frost ? 0.041 : -0.012,
        offset = frost ? 0.022 : 0.006;
      const z = 0.151 - 0.05 * f * f + 0.006 * sin(j * 3);
      const bump = frost ? 0.02 : 0.044;
      const path = [
        [x * 0.49, 0.121, -0.119, w * 0.75],
        [x * 0.76, 0.197 + bump * (1 - f) + 0.02 * rng(), -0.043, w * 1.46],
        [part * 0.57 + x * 0.86, 0.184 + bump * 0.68 - 0.022 * f, 0.056 - 0.035 * f, w * 1.33],
        [x + offset, 0.131 + 0.024 * (1 - f), z - 0.034, w * 1.125],
        [x + offset * 0.81, 0.095 + 0.023 * (1 - f), z - 0.005, w * 0.868],
        [x * 0.45 + tx * 0.55 + offset * 0.63, 0.049 + ty * 0.48, z + 0.006, w * 0.48],
        [tx, ty, z + 0.013 - 0.019 * f, 0.00021],
      ];
      if (T === -24) {
        path[4][0] = 0.007;
        path[5][0] = 0.005;
        path[5][1] = 0.051;
        path[5][2] = 0.171;
        path[6][2] = 0.173;
      }
      clump(path, j, -0.27 * s);
      if (j % 3 !== 2 && abs(T) < 93) {
        // Flyaway hairs just above the solid contours.
        const strand = path
          .slice(2)
          .map(([xx, y, zz, r], k) => [
            xx - s * r * 0.7 + 0.0017 * k * k,
            y + 0.003 * sin(k + j * 1.2),
            zz + r * 0.31 + 0.003,
            [0.0007, 0.0017, 0.0012, 0.00066, 0.00008][k],
          ]);
        b.strand(strand, frost ? 0x4b416b : 0x251021, K.INK, { res: 4, sides: 5 });
      }
    }

    // A pair of cut-paper points and a fine loose strand leave a broken
    // shadow over the brow without obscuring the pupil.
    const fore = frost
      ? [
          [0.043, 0.162, 0.091, 0.019],
          [0.04, 0.119, 0.152, 0.021],
          [0.025, 0.063, 0.166, 0.014],
          [0.006, 0.012, 0.169, 0.00013],
        ]
      : [
          [-0.062, 0.146, 0.092, 0.017],
          [-0.064, 0.118, 0.152, 0.015],
          [-0.074, 0.06, 0.164, 0.012],
          [-0.099, -0.005, 0.146, 0.00015],
        ];
    clump(fore, 3, 0.28);
    b.strand(
      fore.map(([x, y, z, r]) => [x - 0.008, y - 0.005, z + r * 0.32, r * 0.069]),
      frost ? 0x47406a : 0x210f26,
      K.INK,
      { sides: 5, res: 6 },
    );
  }
  function locks(b, frost) {
    const { clump, rng, tone } = comb(b, frost);
    const bronze = 0xe7a048;
    b.oval([0, 0.052, -0.057], [0.15, 0.166, 0.144], tone[1], K.HAIR, [0, 0, 0], 36, 22);
    for (let j = 0; j < 28; j++) {
      const a = 2.4 * j,
        s = sin(a) > 0 ? 1 : -1;
      const x = sin(a),
        z = cos(a);
      const k = rng(),
        h = rng(),
        w = 0.033 + 0.023 * rng();
      if (frost) {
        clump(
          [
            [0, 0.151, -0.055, w],
            [x * 0.082, 0.202 + k * 0.022, z * 0.057 - 0.043, w * 0.91],
            [s * (0.106 + 0.045 * h), 0.123, -0.083 + z * 0.071, w * 0.8],
            [s * (0.144 + 0.019 * h), -0.003, -0.092 + z * 0.103, w * 0.623],
            [s * (0.152 + 0.026 * k), -0.153, -0.146 + z * 0.103, w * 0.52],
            [s * (0.134 + 0.047 * k), -0.338 - h * 0.13, -0.199 + z * 0.114, 0.00014],
          ],
          j,
          s * 0.41,
        );
      } else {
        const lift = 0.187 + 0.04 * k;
        clump(
          [
            [x * 0.036, 0.12, -0.031, 0.042],
            [0.117 * x, 0.187 + 0.013 * h, -0.063 + z * 0.077, w],
            [s * (0.095 + 0.055 * h), lift - 0.012, -0.119 + z * 0.106, w * 0.931],
            [s * (0.123 + 0.069 * k), lift - 0.08 + z * 0.117, -0.167 + z * 0.123, w * 0.56],
            [s * (0.176 + 0.146 * h), lift - 0.093 + z * 0.179, -0.238 + z * 0.139, 0.00013],
          ],
          j,
          s * 0.86,
        );
      }
    }
    if (!frost) {
      for (let j = 0; j < 14; j++) {
        const s = j % 2 === 0 ? 1 : -1,
          f = j / 15,
          w = 0.022 + 0.026 * rng();
        const path = [
          [s * 0.019, 0.13, -0.01, w],
          [s * 0.059, 0.173, 0.003, w * 1.13],
          [s * (0.065 + 0.089 * f), 0.208 - 0.014 * f, 0.022 - 0.145 * f, w * 0.73],
          [s * (0.091 + 0.105 * f), 0.217 - 0.062 * f, -0.027 - 0.146 * f, 0.48 * w],
          [s * (0.082 + 0.16 * f), 0.288 - 0.094 * f + 0.071 * rng(), -0.087 - 0.241 * f, 0.0001],
        ];
        clump(path, j, s * 0.44);
      }
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const n = j / 7,
          x = 0.132 + 0.011 * rng(),
          h = 0.06 * rng(),
          w = 0.02 + 0.021 * rng();
        const strands = frost
          ? [
              [s * 0.067, 0.168, -0.043, w],
              [s * x, 0.118, 0.042 - n * 0.044, w * 1.058],
              [s * (x - 0.01), 0.014, 0.077 - 0.065 * n, w],
              [s * (0.111 + 0.033 * n), -0.102, 0.091 - 0.083 * n, 0.766 * w],
              [s * (0.092 + 0.084 * n), -0.185 - h, 0.081 - 0.097 * n, w * 0.5],
              [s * (0.139 + 0.105 * n), -0.28 - h * 1.71, 0.12 - 0.139 * n, 0.00023],
            ]
          : [
              [s * 0.064, 0.157, -0.031, w],
              [s * x, 0.107, 0.022 - n * 0.047, w * 1.22],
              [s * (x + 0.057 * n), 0.019 + n * 0.058, 0.075 - 0.073 * n, w * 0.83],
              [s * (x + 0.056 * n), -0.039 - h + 0.09 * n, 0.092 - 0.089 * n, 0.426 * w],
              [s * (0.133 + 0.14 * n), -0.145 + 0.182 * n + 0.026 * sin(7 * j), 0.109 - 0.13 * n, 0.00023],
            ];
        clump(strands, j, -s * 0.412);
      }
      if (frost && s > 0) {
        b.strand(
          [
            [0.118, 0.038, 0.101, 0.003],
            [0.155, 0.042, 0.093, 0.005],
            [0.232, 0.093, 0.047, 0.001],
          ],
          bronze,
          K.GOLD,
          { sides: 9 },
        );
        for (let j = 0; j < 7; j++) {
          const a = (j * PI) / 3.5;
          b.oval(
            [0.162 + sin(a) * 0.022, 0.047 + cos(a) * 0.022, 0.102],
            [0.009, 0.021, 0.006],
            j % 2 ? 0xeea768 : 0xf9f1ef,
            K.GOLD,
            [0.039, 0.07, -a],
            12,
            6,
          );
        }
        b.oval([0.162, 0.047, 0.114], [0.013, 0.013, 0.009], 0x0cbbc6, K.IRIS, [0, 0, 0], 15, 6);
        for (let i = 0; i < 3; i++)
          b.strand(
            [
              [0.159 + 0.013 * i, 0.04, 0.104, 0.002],
              [0.169 + 0.018 * i, -0.021, 0.111, 0.002],
              [0.18 + 0.015 * i, -0.053 - 0.018 * i, 0.109, 0.004],
            ],
            bronze,
            K.GOLD,
            { sides: 7 },
          );
      }
    }
  }
  return { paint, sculpt, locks, fringeMesh };
})();
