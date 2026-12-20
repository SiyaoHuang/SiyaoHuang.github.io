/* Optional route between the courts. The camera travels through a real
   moving timber shaft. The far pair of fusuma hides the room hand-off. */
Chord.Passage = (() => {
  "use strict";
  const {
    Scene,
    Group,
    PerspectiveCamera,
    InstancedMesh,
    Matrix4,
    Quaternion,
    Vector3,
    Color,
    ShaderMaterial,
  } = THREE;
  const { vec, seeded } = Chord.Atelier;
  const { sin, cos, PI } = Math,
    smooth = THREE.MathUtils.smoothstep;
  function create({ wood, box, lamp, move, audio }) {
    const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const scene = new Scene(),
      camera = new PerspectiveCamera(68, 1, 0.032, 78);
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(154, 154),
      new THREE.MeshBasicMaterial({ color: 0x130c1a }),
    );
    backing.position.z = -42;
    scene.add(backing);
    const lamps = Array.from({ length: 8 }, () => vec());
    const material = new ShaderMaterial({
      uniforms: { ...wood.uniforms, casts: { value: false }, lamps: { value: lamps } },
      side: THREE.DoubleSide,
      vertexShader: wood.vertexShader,
      fragmentShader: wood.fragmentShader,
    });
    const rng = seeded(7719),
      zAxis = vec(0, 0, 1);
    const rings = [],
      lanterns = [],
      doors = [];
    function assemble(parent, design) {
      const beams = [],
        lights = [];
      function piece(x, y, z, w, h, d, id = 0, a = 0, b = 0, rotation = 0) {
        const pose = new Matrix4().compose(
          vec(x, y, z),
          new Quaternion().setFromAxisAngle(zAxis, rotation),
          vec(w, h, d),
        );
        const record = { pose, tint: new Color().setRGB(id, a, b) };
        if (id === 6) {
          lights.push(record);
          lanterns.push({ parent, p: vec(x, y, z), world: vec() });
        } else beams.push(record);
      }
      design(piece);
      for (const [parts, shape] of [
        [beams, box],
        [lights, lamp],
      ]) {
        if (!parts.length) continue;
        const batch = new InstancedMesh(shape, material, parts.length);
        parts.forEach(({ pose, tint }, j) => {
          batch.setMatrixAt(j, pose);
          batch.setColorAt(j, tint);
        });
        batch.computeBoundingSphere();
        parent.add(batch);
      }
    }
    function door(z, index) {
      for (const side of [-1, 1]) {
        const g = new Group();
        scene.add(g);
        g.position.z = z;
        doors.push({ g, index, side });
        assemble(g, (part) => {
          part(side * 0.56, 0, 0, 1.12, 2.4, 0.045, 14);
          part(side * 2.22, 0, -0.012, 2.22, 2.4, 0.036, index ? 21 : 4, 20, 20);
          for (const x of [0.025, 1.128, 1.274, 1.763, 2.21, 2.56]) {
            part(side * x, 0, 0.042, 0.048, 2.42, 0.08, 2);
            part(side * (x + 0.026), 0, 0.083, 0.005, 2.4, 0.011, 3);
          }
          for (const y of [-0.921, -0.76, 0.76, 0.921]) {
            part(side * 1.65, y, 0.056, 3.29, 0.045, 0.074, 1);
            part(side * 1.65, y + 0.021, 0.095, 3.29, 0.007, 0.013, 3);
          }
          if (index) {
            for (const s of [-1, 1]) {
              part(2.89 * side, 2.71 * s, -0.05, 5.78, 3.11, 0.13, 4, 37, 26);
              part(2.89 * side, 1.22 * s, 0.03, 5.78, 0.19, 0.22, 1);
              part(2.89 * side, 1.15 * s, 0.15, 5.78, 0.017, 0.083, 3);
              for (let n = 0; n < 8; n++)
                part(side * (0.066 + n * 0.631), s * 2.37, 0.044, 0.125, 2.37, 0.2, 2);
            }
          }
          // Two halves of one circular boss slide apart at the join.
          for (let i = 0; i < 24; i++) {
            const a = ((i + 0.5) * PI) / 24;
            for (const r of [0.104, 0.128]) {
              part(r * side * sin(a), r * cos(a), 0.093, 0.019, 0.006, 0.014, 3, 0, 0, -a * side);
            }
          }
          for (let i = 0; i < 5; i++) {
            const a = ((i + 0.5) * PI) / 5;
            part(
              0.061 * side * sin(a),
              0.061 * cos(a),
              0.099,
              0.015,
              0.069,
              0.022,
              3,
              0,
              0,
              -a * side - 0.24,
            );
          }
        });
      }
    }
    door(-1.19, 0);
    door(-29.19, 1);
    for (let i = 0; i < 9; i++) {
      const g = new Group();
      g.position.z = -2.41 - i * 3.014;
      rings.push(g);
      scene.add(g);
      assemble(g, (part) => {
        for (let side = 0; side < 4; side++) {
          const angle = side * PI * 0.5;
          const beam = (x, y, z, w, h, d, id = 0, a = 0, b = 0, tilt = 0) =>
            part(
              x * cos(angle) - y * sin(angle),
              x * sin(angle) + y * cos(angle),
              z,
              w,
              h,
              d,
              id,
              a,
              b,
              angle + tilt,
            );
          beam(0, 2.63, -0.41, 5.1, 0.233, 3.41, 2);
          // The inner railing, paper screens and braces are staggered
          // along Z. They cross the binocular plane at different times.
          beam(0, 2.48, -0.48, 4.96, 0.13, 2.707, (side + i) % 4 === 0 ? 21 : 4, 20, 14);
          beam(0, 2.07, 0.04, 4.61, 0.26, 0.26, 1);
          beam(0, 1.911, 0.048, 4.53, 0.042, 0.29, 3);
          beam(0, 2.249, 0.069, 5.11, 0.112, 0.315, 2);
          beam(0, 1.873, -1.31, 4.17, 0.066, 0.071, 1);
          beam(0, 1.847, -1.31, 4.17, 0.014, 0.083, 3);
          for (let k = -6; k <= 6; k++) {
            beam(k * 0.301, 2.135, -1.31, 0.04, 0.48, 0.051, 1);
            if (k % 2 === 0) beam(k * 0.301, 2.28, 0.382, 0.21, 0.166, 0.81, 2);
          }
          for (const s of [-1, 1]) {
            beam(s * 1.769, 1.769, -0.07, 0.18, 0.99, 0.167, 1, 0, 0, -PI * s * 0.25);
            beam(s * 1.741, 1.741, 0.023, 0.049, 0.985, 0.074, 3, 0, 0, -PI * s * 0.25);
            beam(s * 2.117, 2.117, -0.28, 0.28, 0.29, 3.38, 2);
            if (side === 1 || side === 3) {
              beam(s * 1.31, 1.75, 0.33, 0.026, 0.71, 0.03, 2);
              beam(s * 1.31, 1.49, 0.33, 0.32, 0.392, 0.32, 6);
              for (const j of [-1, 1]) beam(s * 1.31, 1.49 + j * 0.19, 0.33, 0.241, 0.042, 0.241, 3);
            }
          }
          if (i % 3 === 0) beam(0, 1.908, 0.19, 1.056, 0.29, 0.052, 22, 9, 2);
        }
        for (let j = 0; j < 34; j++) {
          const a = 2 * PI * rng(),
            r = 0.4 + 1.62 * rng(),
            k = 0.004 + 0.023 * rng();
          part(
            r * cos(a),
            r * sin(a),
            rng() * 3 - 1.5,
            k * 1.6,
            k,
            0.003,
            rng() > 0.3 ? 10 : 3,
            0,
            0,
            rng() * PI,
          );
        }
      });
    }
    let age = 0,
      active = false,
      swapped = false,
      originOpened = false,
      exitShown = false,
      destination;
    function start(to) {
      if (active) return;
      active = true;
      destination = to;
      age = 0;
      swapped = originOpened = exitShown = false;
      document.body.classList.add("crossing");
      audio("focus");
      update(0);
    }
    function end() {
      active = false;
      age = 0;
      document.body.classList.remove("crossing");
    }
    function update(dt) {
      if (!active) return;
      age += dt;
      const t = Math.min(1, age / (reduced ? 0.59 : 2.08));
      if (!originOpened && t >= 0.146) {
        originOpened = true;
        audio("breath");
      }
      if (!swapped && t >= (reduced ? 0.5 : 0.712)) {
        swapped = true;
        move(destination);
      }
      if (!exitShown && t > 0.863) {
        exitShown = true;
        audio("landing", 0, 0.39);
      }
      if (t === 1) {
        end();
        return;
      }
      backing.visible = !reduced && t > 0.144 && t < 0.85;
      const flight = reduced ? 0 : smooth(t, 0.18, 0.826);
      const rush = sin(flight * PI);
      camera.position.set(0.113 * rush * sin(flight * 7.4), rush * 0.231 * cos(flight * 6), -28 * flight);
      camera.rotation.set(0.061 * rush * cos(flight * 5.6), -0.029 * rush, 0.36 * rush * sin(flight * 3.71));
      camera.fov = 68 + 18 * rush;
      rings.forEach((g, i) => {
        g.visible = !reduced && t > 0.144 && t < 0.86;
        g.rotation.z = PI * (i / 8 - 0.5) * 0.839 + 0.388 * cos(i * 0.81 + 0.76 * t) - 0.84 * flight;
      });
      for (const { g, side, index } of doors) {
        const gap = reduced
          ? 1 - smooth(t, 0, 0.395) + smooth(t, 0.61, 1)
          : index
            ? smooth(t, 0.86, 1)
            : 1 - smooth(t, 0, 0.142) + smooth(t, 0.17, 0.307);
        g.visible = reduced ? index === 0 : index ? t > 0.14 : t < 0.35;
        g.position.x = side * gap * 3.52;
      }
      scene.updateMatrixWorld(true);
      for (const l of lanterns) l.world.copy(l.p).applyMatrix4(l.parent.matrixWorld);
      lanterns.sort(
        (a, b) => Math.abs(a.world.z - camera.position.z) - Math.abs(b.world.z - camera.position.z),
      );
      lamps.forEach((v, i) => v.copy(lanterns[i].world));
    }
    function render(renderer, aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.clearDepth();
      renderer.render(scene, camera);
    }
    return {
      start,
      end,
      update,
      render,
      get active() {
        return active;
      },
      get dip() {
        return active ? Math.min(1, Math.sin((PI * age) / (reduced ? 0.59 : 2.08)) * 3) : 0;
      },
    };
  }
  return { create };
})();
