/* Inertial shoulder sashes. Simulate the two hems in world space. Copy
   the pose into the closed render mesh before both ray and plane tests.
   The first cut detaches the affected strip from its live solver. */
Chord.Silk = (() => {
  const { vec, Loom } = Chord.Atelier;
  const { sin, cos, PI, sqrt, min, max, ceil } = Math;
  const rows = 18,
    columns = 5,
    stride = columns + 1,
    layer = (rows + 1) * stride;
  function make(anchor, side, rank, material, colour) {
    const width = rank === 2 ? 0.21 : rank === 1 ? 0.189 : 0.138,
      length = rank === 2 ? 1.14 : rank === 1 ? 1.34 : 1.05;
    const air = rank === 1 ? 0.36 : rank === 2 ? 0.22 : 0.294;
    function curve(u, t, clock, amount, out) {
      const phase = clock * 3.37 + side * 1.73 - t * 7.05;
      const a = sin(phase),
        wind = cos(phase * 1.13);
      const twist = 0.62 * sin(phase + 0.47) + 0.62 * side;
      const w = (u - 0.5) * width * (0.58 + t * 0.47);
      const thin = rank === 1 ? 0.068 : 0.024;
      return out.set(
        side * (0.044 + t * (0.587 + 0.135 * amount) + t * air * 0.39 * a) + w * sin(twist),
        0.057 * sin(t * 5.1) + 0.193 * a * t + w * cos(twist) - t * (air * 0.74) + t * amount * 0.177,
        -length * t - 0.036 * t * wind + sin(PI * u) * thin * t + side * w * 0.42,
      );
    }
    const loom = new Loom();
    loom.panel(columns, rows, colour, 59, (u, t) => curve(u, t, 0, 0, vec()), 0.004);
    const geometry = loom.finish(),
      mesh = new THREE.Mesh(geometry, material);
    mesh.name = "streamer-" + side + "-" + rank;
    mesh.userData.authored = false;
    anchor.add(mesh);
    const at = [],
      old = [],
      goal = [],
      constraint = [];
    for (let i = 0; i <= rows; i++)
      for (let k = 0; k < 2; k++) {
        const p = curve(k, i / rows, 0, 0, vec());
        const n = at.length;
        at.push(p);
        old.push(p.clone());
        goal.push(p.clone());
        if (k) constraint.push([n - 1, n, p.distanceTo(at[n - 1]), 0.86]);
        if (i) {
          constraint.push([n - 2, n, p.distanceTo(at[n - 2]), 0.9]);
          if (k) constraint.push([n - 3, n, p.distanceTo(at[n - 3]), 0.47]);
          if (i > 1) constraint.push([n - 4, n, p.distanceTo(at[n - 4]), 0.28]);
        }
      }
    const w = vec(),
      n = vec(),
      a = vec(),
      b = vec(),
      tmp = vec();
    const inverse = new THREE.Matrix4();
    let last = null;
    function relax(h, pass) {
      for (let j = 0; j < at.length; j++) {
        if (j < 2) {
          at[j].copy(goal[j]);
          continue;
        }
        const p = at[j],
          v = w.subVectors(p, old[j]).multiplyScalar(0.931);
        old[j].copy(p);
        p.add(v);
        p.y -= h * h * 2.47;
        p.lerp(goal[j], min(0.19, 94 * h * h));
      }
      for (let k = 0; k < pass; k++)
        for (const [i, j, d, c] of constraint) {
          if (j < 2) continue;
          const v = w.subVectors(at[j], at[i]),
            r = max(1e-6, v.length());
          v.multiplyScalar((1 - d / r) * c * (i < 2 ? 1 : 0.5));
          at[j].sub(v);
          if (i >= 2) at[i].add(v);
        }
    }
    function update(clock, swing, speed) {
      if (!mesh.visible || mesh.geometry !== geometry || clock === last) return;
      anchor.updateWorldMatrix(true, false);
      const m = anchor.matrixWorld;
      inverse.copy(m).invert();
      const dt = last === null ? 0 : Math.max(0, Math.min(0.055, clock - last));
      const count = max(1, ceil(dt * 95));
      for (let i = 0; i <= rows; i++)
        for (let k = 0; k < 2; k++) {
          const j = i * 2 + k;
          curve(k, i / rows, clock, 0.8 * swing + 0.28 * speed, goal[j]).applyMatrix4(m);
          if (!dt || at[j].distanceToSquared(goal[j]) > 2.4) {
            at[j].copy(goal[j]);
            old[j].copy(goal[j]);
          }
        }
      if (dt) for (let s = 0; s < count; s++) relax(dt / count, 4);
      last = clock;
      const p = geometry.attributes.position;
      for (let y = 0; y <= rows; y++) {
        const j = y * 2;
        a.copy(at[j]).applyMatrix4(inverse);
        b.copy(at[j + 1]).applyMatrix4(inverse);
        const next = y === rows ? j - 2 : j + 2;
        tmp.copy(at[next]).applyMatrix4(inverse).sub(a);
        n.crossVectors(w.subVectors(b, a), tmp)
          .normalize()
          .multiplyScalar(y === rows ? -0.002 : 0.002);
        for (let i = 0; i <= columns; i++) {
          const v = i / columns,
            k = y * stride + i;
          w.lerpVectors(a, b, v);
          w.z = min(0.026 - y * 0.011, w.z + (0.019 * sin(v * 2 * PI + clock * 4 - y * 0.24) * y) / rows);
          for (let s = 0; s < 2; s++) {
            const sign = s === 0 ? 1 : -1;
            p.setXYZ(k + s * layer, w.x + n.x * sign, w.y + n.y * sign, w.z + n.z * sign);
          }
        }
      }
      p.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
    return { mesh, update };
  }
  return { make };
})();
