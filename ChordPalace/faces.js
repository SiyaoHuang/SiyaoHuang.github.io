/* Original stage fighters. Sculpt dimensions in mm, origin between the
   temples. Every feature has a closed mesh; no portrait or eye texture. */
Chord.Faces = (() => {
  "use strict";
  const { vec, K, Loom, spline, mesh } = Chord.Atelier;
  const { abs, PI, sin, cos, exp, min, max, sqrt } = Math;
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const pt = (x, y, z) => vec(x * 0.001, y * 0.001, z * 0.001);
  const outline = 0x180e23,
    gold = 0xe7ab57;
  // Store local coordinates on the bare skin. These stay
  // attached to both sides of a cut, including a detached head.
  function coordinates(b) {
    for (let i = 0; i < b.ids.length; i++) {
      const kind = b.surface[3 * i];
      if (kind !== K.LID && kind !== K.CEL) continue;
      b.uv[2 * i] = 0.5 + b.pos[3 * i] / 0.32;
      b.uv[2 * i + 1] = 0.5 + b.pos[3 * i + 1] / 0.36;
    }
  }
  const profile = [
    [-161, 8, 11, 72],
    [-151, 29, 40, 58],
    [-125, 58, 82, 25],
    [-95, 86, 99, 14],
    [-63, 104, 112, 6],
    [-34, 118, 122, 2],
    [-8, 126, 131, -4],
    [18, 124, 132, -7],
    [47, 126, 136, -7],
    [79, 122, 132, -10],
    [125, 97, 105, -14],
    [158, 51, 52, -19],
    [166, 5, 8, -20],
  ];
  function section(y) {
    let j = 0;
    while (j + 2 < profile.length && profile[j + 1][0] < y) j++;
    const u = clamp((y - profile[j][0]) / (profile[j + 1][0] - profile[j][0]), 0, 1);
    return spline(profile, (j + u) / (profile.length - 1));
  }
  const bump = (x, y, w, h) => exp(-((x / w) ** 2 + (y / h) ** 2));
  function anatomy(frost) {
    const skin = frost ? 0xffdfcc : 0xffc4a1;
    function radius(y) {
      const [, w, d, z] = section(y);
      return [w * (frost ? 0.979 - 0.082 * smoothstep(-y, 35, 137) : 1), d, z];
    }
    function relief(x, y) {
      const a = abs(x);
      return (
        (frost ? 4 : 7) * bump(a - 57, y - 34, 47, 17) - // brow
        9.2 * bump(a - 53, y - 2, 45, 24) + // eye socket
        6.6 * bump(a - 68, y + 22, 37, 28) + // zygoma
        (frost ? 16 : 20) * bump(a, y + 9, 14, 37) +
        (frost ? 17 : 22) * bump(a, y + 42, 17, 14) +
        6 * bump(a, y + 86, 38, 21)
      );
    }
    function zAt(x, y, raw = false) {
      const [w, d, z] = radius(y),
        c = sqrt(max(0, 1 - (x / w) ** 2));
      return z + d * c ** 0.7 + (raw ? 0 : relief(x, y) * c);
    }
    const surface = (x, y, lift = 0) => pt(x, y, zAt(x, y) + lift);
    function skull(b) {
      b.loft(72, 88, skin, K.CEL, (u, t) => {
        const y = 327 * t - 161,
          [w, d, z] = radius(y),
          a = (u - 0.5) * 2 * PI,
          x = w * sin(a),
          c = cos(a);
        return c >= 0 ? surface(x, y) : pt(x, y, z + d * c);
      });
    }
    return { skin, zAt, surface, skull, radius };
  }
  // Tapered ribbon laid along a curved surface. Width follows the local
  // perpendicular, including the calligraphic points at either end.
  function ribbon(b, placement, knots, tone, kind = K.INK, lift = 1, steps = 18) {
    b.panel(
      3,
      steps,
      tone,
      kind,
      (u, t) => {
        const [x, y, w] = spline(knots, t);
        const a = spline(knots, max(0, t - 0.003)),
          z = spline(knots, min(1, t + 0.003));
        const dx = z[0] - a[0],
          dy = z[1] - a[1],
          k = ((u - 0.5) * max(0.1, w)) / Math.max(0.0001, Math.hypot(dx, dy));
        return placement(x - k * dy, y + k * dx, lift);
      },
      0.00039,
    );
  }
  // A convex eye sits inside each socket. Eyelids ride in front of the
  // cornea, physically occluding the iris. All iris rings and lashes are
  // independent solids, including the two asymmetric catch lights.
  function eyes(b, rank, blink = 0, focus = 0, lookX = 0, lookY = 0, hurt = 0, shock = 0) {
    const frost = rank === 1,
      { skin, zAt } = anatomy(frost);
    const X = frost ? 53 : 54,
      W = frost ? 73.4 : 73.6,
      Y = frost ? 2 : 1.8;
    for (const side of [-1, 1]) {
      const surface = (x, y, h = 1) => pt(x * side, y, zAt(x, y) + h);
      // The brows follow the frontal bone. The cap of the eyeball has a
      // larger sagittal radius than its silhouette, for a readable profile.
      const globeZ = (x, y) =>
        zAt(x, y, true) +
        2.68 -
        0.00475 * (x - X) ** 2 -
        0.0067 * (y - Y) ** 2 -
        2.24 * smoothstep(x, 68, 92);
      const globe = (x, y, h = 0) => pt(x * side, y, globeZ(x, y) + h);
      const at = (u) => X + W * (u - 0.5);
      const bow = (u) => max(0.0001, sin(PI * u)) ** (frost ? 0.683 : 0.745);
      const centre = (u) => (frost ? -6.7 : -7.7) + (frost ? 12.4 : 18.4) * u;
      const upper = (u, effort = 0) =>
        centre(u) +
        bow(u) *
          ((frost ? 16.6 : 11.4) +
            (frost ? 0.45 : 1.63) * sin((u - 0.36) * PI * 1.96) -
            effort * (7.2 - 4.82 * u) +
            shock * (9.8 - 3.8 * u) -
            hurt * 3.78);
      const lower = (u) =>
        centre(u) - bow(u) * ((frost ? 15.96 : 12.62) + 4.61 * shock - 3.31 * hurt) + 1.82 * sin(2 * PI * u);
      const closed = (u) => lerp(lower(u), upper(u), 0.331) - 2 * sin(PI * u);
      const top = (u) => lerp(upper(u, focus), closed(u), blink);
      const bottom = (u) => lerp(lower(u) + focus * 2.36 * bow(u), closed(u), blink);
      // The edge of the white extends beneath the lids. A real backing
      // depth keeps it enclosed when looking across the nose.
      b.panel(
        38,
        12,
        0xfff6ed,
        K.WHITE,
        (u, v) => globe(at(u), lerp(lower(u) - 1.1, upper(u) + 0.56, v)),
        0.003,
      );
      const irisX = X - (frost ? 4.29 : 2.79) + side * lookX * 7.2,
        irisY = Y + (frost ? 0.88 : 1.53) + lookY * 4.9;
      // Inset coloured lens, raised dark rim, pupil and brilliant accents.
      const disc = (x, y, w, h, depth, col, kind = K.INK, n = 32) => {
        b.loft(n < 16 ? 4 : 6, n, col, kind, (u, v) => {
          const az = u * 2 * PI,
            rad = max(0.001, sin(v * PI));
          return globe(x + w * rad * cos(az), y + h * rad * sin(az), depth - 0.27 * cos(PI * v));
        });
      };
      const r = (frost ? 20.2 : 15.54) * (1 - 0.183 * shock),
        tall = (frost ? 21.08 : 17.67) * (1 - 0.138 * shock);
      const startIris = b.ids.length;
      disc(irisX, irisY, r, tall, 2.1, frost ? 0x0a1029 : 0x220a1c);
      disc(irisX, irisY, r - 2.2, tall - 2.6, 2.78, frost ? 0x18245c : 0x691427, K.IRIS);
      const crescent = (limit, inside, outside, z, c) => {
        b.panel(
          30,
          4,
          c,
          K.IRIS,
          (u, t) => {
            const angle = PI * 1.5 + (u - 0.5) * limit;
            const radius = lerp(inside, outside, t);
            return globe(
              irisX + (r - 2.24) * radius * cos(angle),
              irisY + (tall - 2.68) * radius * sin(angle),
              z,
            );
          },
          0.00024,
        );
      };
      crescent(PI * 1.13, 0.34, 0.99, 3.22, frost ? 0x156292 : 0xc9281a);
      crescent(PI * 0.708, 0.61, 0.966, 3.71, frost ? 0x29e7e8 : 0xff9326);
      crescent(PI * 0.495, 0.792, 0.962, 3.865, frost ? 0xadffff : 0xffd873);
      for (let i = 0; i < 9; i++) {
        const theta = PI * (1.13 + i * 0.093);
        const dx = cos(theta),
          dy = sin(theta);
        ribbon(
          b,
          globe,
          [
            [irisX + dx * r * 0.48, irisY + dy * tall * 0.48, 0.5],
            [irisX + dx * r * 0.73, irisY + dy * tall * 0.76, 1.03],
            [irisX + dx * r * 0.85, irisY + dy * tall * 0.82, 0.11],
          ],
          frost ? 0xc3fffa : 0xffdc83,
          K.IRIS,
          4,
          4,
        );
      }
      disc(irisX, irisY + 1.2, r * (frost ? 0.593 : 0.474), tall * (frost ? 0.64 : 0.575), 4.55, 0x170921);
      disc(irisX, irisY + 4.3, r * 0.36, tall * 0.37, 5.14, 0x0a0817);
      for (let i = startIris; i < b.ids.length; i++) {
        b.uv[i * 2] = 0.5 + (b.pos[3 * i] * 1000 - side * irisX) / (r * 2);
        b.uv[i * 2 + 1] = 0.5 + (b.pos[3 * i + 1] * 1000 - irisY) / (tall * 2);
      }
      disc(
        irisX - (frost ? 7.1 : 4.2) * side,
        irisY + 3.28,
        frost ? 4.46 : 2.42,
        frost ? 3.79 : 2.39,
        5.72,
        0xfff9ed,
        K.GLOW,
        16,
      );
      disc(irisX + 7.11 * side, irisY - 6.19, 1.43, 1.23, 5.73, 0xf9ffff, K.GLOW, 10);
      if (frost) disc(irisX + 10.3 * side, irisY - 4.12, 0.96, 0.91, 5.45, 0xe6ffff, K.GLOW, 8);
      // The upper and lower lids have separate moving edges and fixed
      // attachment to the skin beyond the visible opening.
      const lid = (u, v, above, h = 0) => {
        const x = at(u),
          start = above ? top(u) : bottom(u);
        const end = above ? 42.3 : -34.3;
        const y = lerp(start, end, v);
        const lip = globeZ(x, y) + 7.41;
        const cheek = zAt(x, y) + 0.02;
        const cap = smoothstep(abs(y - Y), 26.6, 37.9);
        const corner = smoothstep(abs(x - X), W * 0.443, W * 0.499);
        return pt(x * side, y, h + lerp(lip, cheek, max(cap, corner)));
      };
      for (const above of [true, false]) b.panel(38, 8, skin, K.LID, (u, v) => lid(u, v, above), 0.00066);
      // Taper under the lower lashes, form a clean ink line over the rim.
      const liner = (f, upper, width, col, z) => {
        b.panel(
          38,
          3,
          col,
          K.INK,
          (u, v) => {
            const y = f(u) + (upper ? 1 : -1) * ((v - 0.22) * max(0.2, width(u)));
            return globe(at(u), y, z);
          },
          0.00062,
        );
      };
      liner(bottom, false, (u) => (0.86 + 1.9 * smoothstep(u, 0.3, 0.98)) * bow(u) + 0.56, 0x3b1924, 7.9);
      liner(top, true, (u) => (frost ? 5.9 : 4.42) * bow(u) + 1.68 * u + 0.486, outline, 8.82);
      // Corner flicks, drawn as closed tapered solids. The corners are
      // stable as the eyelids shut; there is no painted eye underneath.
      const outer = centre(1);
      ribbon(
        b,
        globe,
        [
          [at(0.762), top(0.762) + 1.5, 0.2],
          [at(0.88), top(0.88) + 1, 5.6],
          [at(1), outer + 1.3, 5.4],
          [at(1) + 9, outer + 8, 0.2],
        ],
        outline,
        K.INK,
        9.36,
      );
      if (frost) {
        for (let i = 0; i < 2; i++)
          ribbon(
            b,
            globe,
            [
              [at(0.85 + i * 0.055), top(0.85 + i * 0.055), 3.9],
              [at(0.92 + i * 0.032), top(0.85 + i * 0.055) + 4, 2.29],
              [at(0.951 + i * 0.05), top(0.85 + i * 0.055) + 10 - i * 2, 0.1],
            ],
            outline,
            K.INK,
            9.44,
            7,
          );
      }
      // Fold above the lid and a hint of line at the tear duct.
      b.panel(
        26,
        2,
        frost ? 0x8e4a57 : 0x763337,
        K.INK,
        (u, v) => {
          const f = 0.103 + u * 0.761;
          return lid(f, 0.41 + (v - 0.5) * 0.071 * bow(u), true, 0.94);
        },
        0.00032,
      );
      const tension = focus * (frost ? 9.48 : 8.9) - shock * 8.12 - hurt * 4.4;
      const flare = focus * 4.11 - shock * 2.7 - hurt * 6.73;
      const brow = frost
        ? [
            [14, 29 - tension, 0.42],
            [31, 37 - tension * 0.69, 4.91],
            [57, 44 + flare * 0.56, 5.72],
            [78, 46 + flare, 3.67],
            [101, 39 + flare * 1.11, 0.17],
          ]
        : [
            [10, 21 - tension, 1.52],
            [26, 26 - tension * 0.93, 7.1],
            [63, 38 + flare * 0.37, 8.93],
            [81, 43 + flare, 5.91],
            [105, 38 + flare * 1.13, 0.21],
          ];
      ribbon(b, surface, brow, frost ? 0x482c50 : 0x241022, K.INK, 7.2, 26);
      // Tapered lid folds are anchored to the mobile skin.
      for (let j = 0; j < (frost ? 1 : 3); j++) {
        const k = 0.46 + 0.124 * j;
        b.panel(
          18,
          2,
          frost ? 0x894354 : 0x993f3b,
          K.INK,
          (u, v) => {
            const x = k + u * (frost ? 0.344 : 0.218);
            return lid(x, 0.135 + 0.084 * j + 0.046 * bow(u) * (v - 0.5), false, 0.75);
          },
          0.00021,
        );
      }
      if (frost && side === -1) {
        const p = surface(74, -19, 1.75);
        b.oval(p.toArray(), [0.0016, 0.00147, 0.00129], 0x2d1730, K.INK, [0, 0, 0], 9, 5);
      }
      if (!frost)
        ribbon(
          b,
          surface,
          [
            [12, 24 - tension, 0.32],
            [22, 31 - tension * 0.81, 3.2],
            [50, 39 + flare * 0.31, 1.47],
            [76, 43 + flare * 0.87, 0.18],
          ],
          outline,
          K.INK,
          8.5,
          13,
        );
    }
  }
  // The half-mask wraps from one ear to the other and folds over the
  // bridge of the nose. Three longitudinal planes carry the highlights.
  function halfMask(b, rank) {
    const frost = rank === 1;
    const tone = frost ? 0xe6eeff : 0x21182b;
    const paint = frost ? 0x125e71 : 0xa41925;
    const shadow = frost ? 0x102343 : 0x120e1f;
    const glaze = frost ? K.PORCELAIN : K.URUSHI;
    function grid(s, t, d = 0) {
      const u = abs(s),
        a = 1.68 * s;
      const top = -55 + 29 * exp(-((u / 0.159) ** 2)) + 46 * u ** 2;
      const bottom = -164 + 12 * u + 68 * u ** 2;
      const y = lerp(top, bottom, t);
      const w = 124 + 3 * sin(PI * t) - 70 * t ** 2.48;
      const x = w * sin(a);
      const start = 138 - 32 * t + 4.9 * sin(PI * t);
      const bridge = (frost ? 28 : 34) * (1 - 0.73 * t) * max(0, 1 - abs(x) / 61);
      const fold = 6.4 * (1 - 0.33 * t) * max(0, 1 - abs(u - 0.518) * 6.7);
      const z = cos(a) * start + bridge + fold - 3 + 5 * t;
      return pt(x + d * sin(a), y, z + d * cos(a));
    }
    // Black cloth inside the rim, visible under the jaw and at the temples.
    b.panel(72, 26, shadow, K.SILK, (u, t) => grid(2 * u - 1, t, -4), 0.009);
    b.panel(80, 32, tone, glaze, (u, t) => grid(2 * u - 1, t), 0.005);
    // Inlaid crest, layered cheek plates, gold seam and an actual stitched
    // edge running around the nose. Curves follow the armour in (s,t).
    const wire = (route, tone, r, kind = K.FOIL, n = 21, lift = 3.7) => {
      const path = Array.from({ length: n + 1 }, (_, j) => {
        const [u, t, w = 1] = spline(route, j / n);
        return [...grid(u, t, lift).toArray(), max(0.0001, r * w * 0.001)];
      });
      b.strand(path, tone, kind, { res: 1, sides: 6 });
    };
    for (const s of [-1, 1]) {
      const trim = (knots, col, r, material = K.FOIL, n = 18, height = 4.8) =>
        wire(
          knots.map(([x, y, w = 1]) => [x * s, y, w]),
          col,
          r,
          material,
          n,
          height,
        );
      trim(
        [
          [0, 0.003],
          [0.15, 0.003],
          [0.4, 0.003],
          [0.72, 0.003],
          [0.99, 0.003],
        ],
        shadow,
        3,
        K.INK,
        38,
        2,
      );
      trim(
        [
          [0, 0.026],
          [0.15, 0.026],
          [0.44, 0.026],
          [0.72, 0.026],
          [0.994, 0.026],
        ],
        gold,
        1.19,
        K.FOIL,
        40,
      );
      trim(
        [
          [0, 0.974],
          [0.33, 0.974],
          [0.69, 0.974],
          [0.982, 0.974],
        ],
        gold,
        1.7,
      );
      trim(
        [
          [0, 0.919],
          [0.41, 0.919],
          [0.64, 0.919],
          [0.979, 0.919],
        ],
        paint,
        2.31,
        K.ENAMEL,
      );
      // Overlapping wing-shaped cheek guards.
      b.panel(
        30,
        7,
        frost ? 0x365776 : 0x4d1427,
        glaze,
        (u, t) => {
          const a = 0.21 + 0.714 * u;
          return grid(
            s * a,
            0.758 - 0.49 * u + (t - 0.5) * 0.394 * max(0.015, sin(PI * 0.83 * u)),
            4 + 0.96 * sin(PI * t),
          );
        },
        0.0026,
      );
      const wing = Array.from({ length: 12 }, (_, j) => {
        const u = j / 11;
        return [0.21 + 0.714 * u, 0.758 - 0.49 * u - 0.197 * sin(PI * 0.83 * u), 1.15 - 0.28 * u];
      });
      trim(wing, gold, 1.14, K.FOIL, 27, 6.9);
      trim(
        [
          [0.069, 0.198, 0.1],
          [0.168, 0.279, 1],
          [0.395, 0.231, 1.08],
          [0.707, 0.111, 0.08],
        ],
        paint,
        3.34,
        K.ENAMEL,
        27,
        7.5,
      );
      trim(
        [
          [0.12, 0.216, 0.13],
          [0.26, 0.263, 1],
          [0.451, 0.221, 0.09],
        ],
        gold,
        0.89,
        K.FOIL,
        18,
        7.92,
      );
      if (frost) {
        trim(
          [
            [0.029, 0.58, 0.12],
            [0.17, 0.482, 1],
            [0.321, 0.421, 0.2],
          ],
          0x129caa,
          1.68,
          K.ENAMEL,
          18,
          8.78,
        );
        for (let j = 0; j < 3; j++) {
          const x = 0.276 + j * 0.12,
            y = 0.669 - j * 0.082;
          if (s < 0) continue;
          const p = grid(s * x, y, 10);
          b.oval(
            p.toArray(),
            [0.0034, 0.0068, 0.0023],
            j === 1 ? 0x39bace : gold,
            j === 1 ? K.IRIS : K.FOIL,
            [0, -s * 0.26, -s * 0.72],
            10,
            5,
          );
        }
      } else {
        for (let j = 0; j < 3; j++) {
          const x = j * 0.052,
            y = j * 0.088;
          trim(
            [
              [0.092 + x, 0.44 + y, 0.22],
              [0.238 + x, 0.419 + y * 0.79, 1.2],
              [0.43 + x, 0.338 + y * 0.49, 0.13],
            ],
            0x10091c,
            2.63,
            K.INK,
            15,
            9.7,
          );
          trim(
            [
              [0.104 + x, 0.454 + y, 0.14],
              [0.225 + x, 0.441 + y * 0.79, 0.8],
              [0.388 + x, 0.372 + y * 0.49, 0.08],
            ],
            0xcc7342,
            0.85,
            K.FOIL,
            15,
            10.3,
          );
        }
      }
      for (let i = 0; i < 3; i++) {
        const p = grid(s * (0.534 + i * 0.123), 0.476 - i * 0.108, 10);
        b.oval(p.toArray(), [0.0039, 0.0039, 0.0039], gold, K.FOIL, [0, 0, 0], 10, 6);
      }
      const origin = grid(0.845 * s, 0.203, 7);
      const lace = [
        [...origin.toArray(), 0.004],
        [0.141 * s, -0.018, 0.016, 0.005],
        [0.14 * s, 0.006, -0.057, 0.004],
        [0.111 * s, -0.008, -0.122, 0.004],
        [0, -0.016, -0.148, 0.005],
      ];
      b.strand(lace, paint, K.CORD, { res: 4, sides: 8 });
    }
    if (frost) {
      // A single cold-glazed shell. The inlay is intentionally asymmetric:
      // a trail of gilt plum blossom follows the left cheek toward the rim.
      wire(
        [
          [0, 0.01, 0.2],
          [0, 0.18, 0.82],
          [0, 0.48, 0.57],
          [0, 0.73, 0.12],
        ],
        0x6894bd,
        1.26,
        K.ENAMEL,
      );
      for (const s of [-1, 1]) {
        wire(
          [
            [0, 0.836, 0.2],
            [0.166 * s, 0.743, 1],
            [0.41 * s, 0.571, 1],
            [0.649 * s, 0.438, 0.06],
          ],
          0x378498,
          1.97,
          K.ENAMEL,
          24,
          4,
        );
        wire(
          [
            [0.03 * s, 0.858, 0.2],
            [0.201 * s, 0.768, 1],
            [0.476 * s, 0.566, 0.21],
          ],
          gold,
          0.94,
          K.FOIL,
          24,
          5,
        );
      }
      for (const [x, y, r] of [
        [-0.228, 0.476, 1],
        [-0.422, 0.367, 0.57],
        [-0.151, 0.648, 0.49],
      ]) {
        for (let i = 0; i < 5; i++) {
          const a = i * 0.4 * PI + 0.36;
          const path = Array.from({ length: 6 }, (_, j) => {
            const f = j / 5;
            const p = grid(x + sin(a) * 0.081 * r * f, y + cos(a) * 0.111 * r * f, 7.11);
            return [...p.toArray(), [0.42, 2.92, 3.79, 4.15, 3.19, 0.1][j] * 0.001 * r];
          });
          b.strand(path, i % 2 ? 0x176680 : 0x2b8f9b, K.ENAMEL, { res: 2, sides: 7, ratio: 0.63 });
        }
        const p = grid(x, y, 9.45);
        b.oval(p.toArray(), [0.0035 * r, 0.0035 * r, 0.0031 * r], gold, K.FOIL, [0, 0, 0], 10, 5);
      }
      return;
    }
    // An inset collar and raised central keel give the guard a readable
    // silhouette even when perpendicular to the viewer. A separate field
    // of overlapping lamellae catches light from below during a clash.
    for (let j = 0; j < 3; j++) {
      const start = 0.31 + j * 0.178;
      const step = 0.225 - j * 0.014;
      const tint = [0x351837, 0x361725, 0x29162b][j];
      const locus = (u, v) => {
        const a = 2 * u - 1,
          x = a * (0.63 - j * 0.077);
        return [x, start - 0.124 * abs(a) + step * v * (1 - 0.29 * abs(a))];
      };
      b.panel(
        34,
        5,
        tint,
        glaze,
        (u, t) => {
          const [x, y] = locus(u, t);
          return grid(x, y, 3.46 + 3.8 * (1 - t) - j * 0.62);
        },
        0.0021,
      );
      const seam = Array.from({ length: 27 }, (_, k) => [
        ...locus(k / 26, 0.99),
        0.39 + 0.61 * sin((PI * k) / 26),
      ]);
      wire(seam, shadow, 1.81, K.INK, 32, 7.4 - j * 0.55);
      wire(
        seam.map(([x, y, w]) => [x, y - 0.018, w]),
        j === 2 ? gold : frost ? 0xbde4ed : 0xb14841,
        0.917,
        K.FOIL,
        32,
        7.52 - j * 0.55,
      );
    }
    const plate = (u, t) => {
      const width = 0.077 * (1 - 0.862 * t);
      const x = (u * 2 - 1) * width;
      return grid(
        x,
        0.037 + 0.599 * t + 0.089 * abs(u * 2 - 1),
        7.8 + 8.6 * (1 - abs(u * 2 - 1)) * sin(PI * t),
      );
    };
    b.panel(8, 16, 0x361b32, glaze, plate, 0.003);
    for (const s of [-1, 1]) {
      const lip = Array.from({ length: 21 }, (_, j) => {
        const p = plate(s < 0 ? 0 : 1, j / 20);
        p.z += 0.0025;
        return [...p.toArray(), 0.00015 + 0.0011 * sin((PI * j) / 20)];
      });
      b.strand(lip, gold, K.FOIL, { sides: 6, res: 1 });
    }
  }
  // Each expression is another sample of the exact same topology.
  // Bake the deltas once for the two schools and deform a private eye mesh
  // per actor. Posing and cutting therefore read the same live vertices.
  const library = new WeakMap();
  function rig(parent, rank, material) {
    const eye = mesh(parent, "sight-" + rank, material, (b) => {
      eyes(b, rank);
      coordinates(b);
    });
    const template = eye.geometry;
    if (!library.has(template)) {
      const basis = template.attributes.position.array;
      const target = (...controls) => {
        const b = new Loom();
        eyes(b, rank, ...controls);
        if (b.pos.length !== basis.length) throw Error("Eyelid topology changed");
        const delta = new Float32Array(basis.length);
        for (let k = 0; k < delta.length; k++) delta[k] = b.pos[k] - basis[k];
        return delta;
      };
      library.set(template, {
        basis,
        shut: target(1),
        effort: target(0, 1),
        side: target(0, 0, 1),
        up: target(0, 0, 0, 1),
        wince: target(0, 0, 0, 0, 1),
        startled: target(0, 0, 0, 0, 0, 1),
      });
    }
    const { basis, shut, effort, side, up, wince, startled } = library.get(template);
    const g = (eye.geometry = template.clone());
    Chord.Section.indexSolids(g);
    eye.userData.authored = g.userData.authored = false;
    g.boundingBox.expandByScalar(0.022);
    g.boundingSphere.radius += 0.022;
    const p = g.attributes.position;
    // Mesh assembly is left to right. Split the two ranges once, so each
    // half can close and recover independently without per-vertex branching.
    let split = 0;
    while (split < basis.length && basis[split] < 0) split += 3;
    const last = new Float32Array(7).fill(-3);
    return (blink, focus, u, v, hurt = 0, shock = 0, skew = 0) => {
      if (eye.geometry !== g || !eye.visible) return;
      const weights = [blink, focus, u, v, hurt, shock, skew];
      if (weights.every((w, k) => abs(w - last[k]) < 0.0026)) return;
      last.set(weights);
      for (const s of [-1, 1]) {
        const start = s < 0 ? 0 : split,
          end = s < 0 ? split : basis.length;
        const close = clamp(blink + (1 - blink) * max(0, s * skew) * hurt * 0.82, 0, 1);
        const pain = clamp(hurt * (1 - 0.6 * s * skew), 0, 1);
        const surprise = shock * (1 - close);
        const tension = clamp(focus * (1 - 0.42 * shock) + s * skew * 0.4, 0, 1) * (1 - close);
        for (let k = start; k < end; k++) {
          p.array[k] =
            basis[k] +
            shut[k] * close +
            effort[k] * tension +
            side[k] * u +
            up[k] * v +
            wince[k] * pain * (1 - close) +
            startled[k] * surprise;
        }
      }
      p.needsUpdate = true;
    };
  }
  return {
    sculpt(b, rank) {
      anatomy(rank === 1).skull(b);
      coordinates(b);
      halfMask(b, rank);
    },
    rig,
  };
})();
