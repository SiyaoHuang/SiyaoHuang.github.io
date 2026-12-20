const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const env = vm.createContext({ console, AbortController });
for (const f of [
  "three.min",
  "section",
  "atelier",
  "motion",
  "faces",
  "lacquer",
  "weapon",
  "visages",
  "duel",
  "silk",
  "wave",
  "sword-motion",
  "performance",
  "cast",
  "fracture",
])
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f + ".js"), "utf8"), env);
const { THREE: T, Chord: C } = env,
  vec = C.Atelier.vec;
const world = new T.Scene(),
  camera = new T.PerspectiveCamera(67, 16 / 10, 0.045, 268);
const light = {
  material: () =>
    new T.ShaderMaterial({ uniforms: { accent: { value: 0 }, flash: { value: 0 } }, side: T.DoubleSide }),
};
const W = 1440,
  H = 900;
function setup(rank = 0) {
  camera.position.set(-26.32, 1.62, 72);
  camera.rotation.set(-0.091, Math.PI / 2, 0, "YXZ");
  camera.updateMatrixWorld();
  const e = C.Cast.make(world, rank, light);
  Object.assign(e, {
    walk: 1.44,
    phase: "chase",
    timer: 0,
    leg: 0.27,
    stun: 0,
    recoil: 0,
    turn: 1,
    duration: 0.78,
  });
  e.root.position.set(-28.91, 0, 72);
  e.root.rotation.y = 1.571;
  C.Cast.pose(e, 1.34);
  e.root.updateMatrixWorld(true);
  return e;
}
function blade(angle, offset = 0, along = 0) {
  const a = Math.cos(angle),
    b = Math.sin(angle),
    x = W / 2 + along * a - offset * b,
    y = H / 2 + along * b + offset * a;
  return new C.Section.Stroke(
    camera,
    W,
    H,
    { x: x - a * 230, y: y - b * 230 },
    { x: x + a * 230, y: y + b * 230 },
    true,
  );
}
test("the actual katana and its declared edge coincide, for displaced cuts as well as central cuts", () => {
  const e = setup(0),
    g = new T.Group(),
    w = C.Weapon.create(g, light);
  let worst = 0,
    projected = 0;
  for (let i = 0; i < 64; i++) {
    const line = blade((2 * Math.PI * i) / 64, ((i % 5) - 2) * 107, ((i % 7) - 3) * 105);
    for (let stage = 0; stage <= 10; stage++) {
      w.update({
        time: 0.5,
        run: 0.4,
        stride: 2,
        aspect: 1.6,
        guard: 0,
        charge: 1,
        stroke: line,
        age: 0.061 + stage * 0.015,
        hitTime: 0.136,
        recovery: 0.352,
        shock: 0,
      });
      g.updateMatrixWorld(true);
      const localToWorld = new T.Matrix4().multiplyMatrices(camera.matrixWorld, w.weapon.matrixWorld);
      let low = Infinity,
        high = -Infinity;
      const buffer = w.weapon.geometry.attributes.position;
      for (let k = 0; k <= 68; k++) {
        const point = vec().fromBufferAttribute(buffer, k * 16);
        assert.ok(point.distanceTo(C.Weapon.edge(k / 68)) < 1e-6);
        point.applyMatrix4(localToWorld);
        if (point.clone().sub(line.eye).dot(line.view) < 0.08) continue;
        const pixel = line.pixel(point).sub(line.mid).dot(line.dir);
        low = Math.min(low, pixel);
        high = Math.max(high, pixel);
        worst = Math.max(worst, line.error(point));
        projected++;
      }
      if (stage === 5) assert.ok(low <= 0 && high >= 0, "the contact frame should span the target");
    }
  }
  console.log({ projected, worst });
  assert.ok(worst < 0.001);
  C.Cast.release(e);
});
test("sloped cuts across a moving, armed rig create caps only on the selected plane", () => {
  let worst = 0,
    vertices = 0,
    tests = 0;
  for (const rank of [0, 1, 2]) {
    const e = setup(rank);
    for (let i = 0; i < 9; i++) {
      e.phase = ["chase", "wind", "strike"][i % 3];
      e.timer = 0.167;
      e.walk = i * 0.8;
      e.root.rotation.y = 1.57 + 0.32 * Math.sin(i * 0.8);
      C.Cast.pose(e, i * 0.25);
      const line = blade((i * Math.PI) / 9, ((i % 5) - 2) * 53);
      const hit = C.Section.trace(e.root, line, 4);
      assert.ok(hit);
      worst = Math.max(worst, line.error(hit.point));
      const result = C.Fracture.partition(e.root, line);
      assert.equal(result.sides.length, 2);
      assert.ok(result.sectionArea > 0.0001);
      for (let side = 0; side < 2; side++)
        for (const { geo, matrix } of result.sides[side]) {
          const { position, surface } = geo.attributes;
          const local = line.plane.clone().applyMatrix4(matrix.clone().invert());
          for (let j = 0; j < position.count; j++) {
            const a = vec().fromBufferAttribute(position, j);
            assert.ok((side ? 1 : -1) * local.distanceToPoint(a) >= -2e-6);
            if (surface.getX(j) !== C.Atelier.K.CUT) continue;
            worst = Math.max(worst, line.error(a.applyMatrix4(matrix)));
            vertices++;
          }
        }
      C.Fracture.discardSplit(result);
      tests++;
    }
    C.Cast.release(e);
  }
  console.log({ tests, vertices, worst });
  assert.ok(vertices > 100 && worst < 0.001);
});
test("a short drag across the weapon shortens reach without marking the face on its extension", () => {
  const e = setup(),
    arm = e.armList[0],
    head = e.pieces.find((m) => m.name.startsWith("mask-"));
  const first = arm.blade.geometry,
    mask = head.geometry,
    edge = C.Cast.attackEdge(arm);
  const p = edge.a.clone().lerp(edge.b, 0.63).project(camera);
  const line = blade(0, (-p.y * H) / 2, (p.x * W) / 2);
  const short = new C.Section.Stroke(
    camera,
    W,
    H,
    { x: line.mid.x - 47, y: line.mid.y },
    { x: line.mid.x + 47, y: line.mid.y },
    true,
  );
  const touched = new Set();
  const hit = C.Section.trace(e.root, short, 4, undefined, touched);
  assert.ok(hit);
  assert.deepEqual(
    [...touched].map((m) => m.name),
    ["nagamaki"],
  );
  const split = C.Fracture.detach(e, short, touched);
  assert.ok(split.blade && !split.arm);
  assert.notEqual(arm.blade.geometry, first);
  assert.equal(head.geometry, mask);
  assert.ok(C.Cast.lengthOf(arm) < 0.76 && C.Cast.lengthOf(arm) > 0.5);
  const tip = C.Cast.attackEdge(arm).b;
  assert.ok(tip.distanceTo(edge.b) > 0.2);
  arm.lost = true;
  assert.equal(C.Cast.attackEdge(arm), null);
  C.Cast.release(e);
});
test("swept weapon contact respects blade length, lateral dodge, height and gaps between frames", () => {
  const p = vec(0, 1.62, 0),
    sword = (x, y, length) => ({ a: vec(x, y, -1.1), b: vec(x, y, -1.1 + length), steel: true });
  assert.ok(C.Cast.contactOf(null, sword(0, 1.25, 0.98), p, 1.62));
  assert.equal(C.Cast.contactOf(null, sword(0, 1.25, 0.5), p, 1.62), null);
  assert.equal(C.Cast.contactOf(null, sword(0.42, 1.25, 1.3), p, 1.62), null);
  assert.equal(C.Cast.contactOf(null, sword(0, 2, 1.3), p, 1.62), null);
  assert.equal(C.Cast.contactOf(null, null, p, 1.62), null);
  assert.ok(C.Cast.contactOf(sword(-0.78, 0.9, 1.1), sword(0.97, 0.9, 1.1), p, 1.62));
});
test("the viewmodel really meets each world-space bind point during the parry freeze", () => {
  const holder = new T.Group(),
    sword = C.Weapon.create(holder, light);
  let bound = 0,
    worst = 0;
  for (const aspect of [0.48, 1.333, 1.6, 2.17])
    for (const x of [-0.26, -0.115, 0.132, 0.308]) {
      const target = vec(x, 0.178, -0.644);
      sword.update({
        time: 1,
        run: 0,
        stride: 0,
        aspect,
        guard: 0.31,
        charge: 0,
        shock: 0,
        catchAt: target,
        catchTime: 0.175,
      });
      holder.updateMatrixWorld(true);
      let nearest = Infinity;
      for (let j = 0; j <= 68; j++) {
        const v = vec().fromBufferAttribute(sword.weapon.geometry.attributes.position, j * 16);
        nearest = Math.min(nearest, v.applyMatrix4(sword.weapon.matrixWorld).distanceTo(target));
      }
      worst = Math.max(worst, nearest);
      bound++;
    }
  assert.equal(bound, 16);
  assert.ok(worst < 0.000001);
});
test("cutting through the upper arm releases its bent forearm, hand and sword without a phantom hit", () => {
  const e = setup(),
    arm = e.armList[0];
  const from = arm.shoulderJoint.getWorldPosition(vec()),
    end = arm.elbow.getWorldPosition(vec());
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(
    end.clone().sub(from).normalize(),
    from.clone().lerp(end, 0.56),
  );
  const split = C.Fracture.detach(e, { plane }, new Set([arm.shoulder]));
  assert.ok(split.arm);
  assert.equal(arm.lost, true);
  assert.equal(arm.blade.visible, false);
  assert.equal(C.Cast.attackEdge(arm), null);
  assert.ok(split.sides.flat().some((part) => part.name === "nagamaki"));
  assert.ok(C.Cast.attackEdge(e.armList[1]));
  C.Cast.release(e);
});
test("a rotating beam emits splinters on the new cut, never the old cap", () => {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "debris.js"), "utf8"), env);
  const root = new T.Group(),
    box = new T.BoxGeometry(4, 5, 0.9);
  const horizontal = new T.Plane(vec(0, 1, 0), -0.131);
  const top = C.Section.split(box, horizontal, [28, 0, 0])[1];
  const mesh = new T.Mesh(top);
  root.add(mesh);
  root.rotation.set(0.57, 0.4, 0.28);
  root.position.set(-74, 8, 101);
  root.updateMatrixWorld(true);
  const p = vec(0.208, 1.002, 0.011).applyMatrix4(mesh.matrixWorld);
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(vec(0.8, 0.3, -0.32).normalize(), p);
  const local = C.Section.inLocal(mesh, plane);
  const pieces = C.Section.split(top, local, [28, 0, 0]);
  assert.ok(pieces);
  mesh.geometry = pieces[0];
  const points = C.Debris.boundary(root, plane);
  assert.ok(points.length > 5);
  for (const p of points) assert.ok(Math.abs(plane.distanceToPoint(p)) < 0.000003);
});

test("the mounted sharp side faces forward and inward through idle, sprint and drawn poses", () => {
  const root = new T.Group(),
    blade = C.Weapon.create(root, light);
  const p = blade.weapon.geometry.attributes.position;
  for (const aspect of [0.45, 1.25, 1.6, 2.05])
    for (const charge of [0, 0.45, 1])
      for (let j = 0; j < 24; j++) {
        blade.update({
          time: j / 4,
          stride: j * 0.61,
          run: j % 2,
          guard: 0,
          charge,
          aspect,
          shock: 0,
          age: 1,
          recovery: 0,
        });
        root.updateMatrixWorld(true);
        const bevel = vec().fromBufferAttribute(p, 160).applyMatrix4(blade.weapon.matrixWorld);
        const spine = vec()
          .fromBufferAttribute(p, 167)
          .lerp(vec().fromBufferAttribute(p, 168), 0.5)
          .applyMatrix4(blade.weapon.matrixWorld);
        assert.ok(bevel.x < spine.x, "bevel cannot be on the outside of the right hand");
        assert.ok(bevel.z < spine.z, "the blade should face away from its wielder");
        assert.ok(bevel.distanceTo(spine) > 0.027);
      }
});
test("a fighter can only intercept a blade with a real, intact weapon on the attack plane", () => {
  const e = setup(),
    arm = e.armList[0],
    path = blade(0.02);
  path.focus = false;
  const attack = { path, hitTime: 0.136 };
  e.hp = 3;
  C.Duel.init(e);
  e.read = 1;
  C.Duel.anticipate(e, attack);
  C.Duel.relax(e, 0.12);
  C.Cast.pose(e, 0.15);
  e.root.updateMatrixWorld(true);
  const touched = new Set();
  C.Section.trace(e.root, path, 4, undefined, touched);
  const hit = C.Duel.intercept(e, path, touched);
  assert.equal(hit.mesh, arm.blade);
  assert.ok(path.error(hit.point) < 0.001);
  assert.equal(C.Duel.intercept(e, path, new Set()), null);
  arm.lost = true;
  assert.equal(C.Duel.intercept(e, path, touched), null);
  assert.ok(!C.Duel.armed(e));
  C.Cast.release(e);
});
test("a successful counter parry breaks a pressured guard and cancels a double response", () => {
  const e = setup(2);
  e.hp = 7;
  C.Duel.init(e);
  C.Duel.retort(e);
  assert.ok(e.countering && e.follow > 0);
  e.pressure = 0.76;
  assert.ok(C.Duel.playerDeflect(e));
  assert.equal(e.pressure, 1);
  assert.equal(e.follow, 0);
  assert.equal(e.countering, false);
  assert.ok(e.breakTime > 0.6);
  C.Duel.relax(e, e.breakTime + 0.04);
  assert.ok(e.pressure < 0.5);
  C.Cast.release(e);
});
test("a launched wave stays on its original plane after moving or looking away", () => {
  camera.position.set(8, 1.62, 2);
  camera.rotation.set(-0.08, 1.3, 0, "YXZ");
  camera.updateMatrixWorld();
  const paths = [0, 1, 2].map((n) => C.Wave.line(camera, W, H, n));
  const anchors = paths.map((line) => line.eye.clone().addScaledVector(line.aim, 39));
  camera.position.set(-10, 3, 7);
  camera.rotation.set(0.46, -0.39, 0.1);
  camera.updateMatrixWorld();
  paths.forEach((line, i) => {
    assert.ok(line.wave && !line.focus);
    for (const u of [-7, 0, 7]) {
      const point = anchors[i].clone().addScaledVector(line.axis, u);
      assert.ok(Math.abs(line.plane.distanceToPoint(point)) < 1e-7);
      assert.ok(line.error(point) < 0.001);
    }
  });
  assert.ok(Math.abs(paths[0].axis.dot(paths[1].axis)) < 0.08);
});
test("batched and ordinary cutters agree on the same frozen cloth, face and armour across 13 angles", () => {
  const e = setup();
  const other = new T.Group();
  for (const n of e.pieces) {
    const clone = new T.Mesh(n.geometry.clone(), n.material);
    clone.matrixAutoUpdate = false;
    clone.matrix.copy(n.matrixWorld);
    other.add(clone);
  }
  for (let i = 0; i < 13; i++) {
    const stroke = new C.Section.Stroke(
      camera,
      W,
      H,
      { x: 0.24 * W, y: (0.32 + Math.sin(i * 0.85) * 0.13) * H },
      { x: 0.76 * W, y: (0.59 + 0.29 * Math.cos(i * 1.3)) * H },
      true,
    );
    const plan = C.Fracture.preparePartition(e.root, stroke);
    while (!plan.ready) plan.next();
    const a = plan.result,
      b = C.Fracture.partition(other, stroke);
    assert.equal(a.events.filter((x) => x.halves).length, b.events.filter((x) => x.halves).length);
    assert.ok(Math.abs(a.sectionArea - b.sectionArea) < 1e-9);
    for (const k of [0, 1]) {
      assert.equal(a.sides[k].length, b.sides[k].length);
      for (let j = 0; j < a.sides[k].length; j++) {
        const p = a.sides[k][j].geo,
          r = b.sides[k][j].geo;
        assert.equal(p.index.count, r.index.count);
        if (!p.userData.section) continue;
        // Intact groups and normalized edge vertices may use different
        // indices. Compare every emitted triangle in actual draw order.
        const left = p.attributes.position.array,
          right = r.attributes.position.array;
        let worst = 0;
        for (let t = 0; t < p.index.count; t++) {
          const f = p.index.array[t] * 3,
            g = r.index.array[t] * 3;
          for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(left[f + c] - right[g + c]));
        }
        assert.ok(worst < 0.000002, "triangle positions differ by " + worst);
      }
    }
    C.Fracture.discardSplit(a);
    C.Fracture.discardSplit(b);
  }
  C.Cast.release(e);
});

test("a guard can interrupt the coil, catch the actual curved steel, and return-cut without releasing the left hand", () => {
  const e = setup(),
    arm = e.armList[0];
  const target = new T.Group(),
    w = C.Weapon.create(target, light);
  const basic = {
    time: 1,
    run: 0,
    stride: 0,
    aspect: camera.aspect,
    guard: 0,
    charge: 0,
    shock: 0,
    dt: 1 / 60,
  };
  const update = (fields) => {
    w.update({ ...basic, ...fields });
    target.updateMatrixWorld(true);
  };
  update({});
  const stroke = blade(Math.PI - 0.51);
  for (let j = 1; j <= 3; j++) update({ stroke, age: j / 60, hitTime: 0.176, recovery: 0.367 });
  const off = target.getObjectByName("fist-L").parent;
  let worst = 0;
  for (let n = 0; n < 15; n++) {
    const before = w.sword.quaternion.clone();
    update({ guard: 0.38 });
    worst = Math.max(worst, before.angleTo(w.sword.quaternion));
    if (n === 1) assert.ok(w.state.support > 0 && w.state.support < 0.5);
  }
  assert.ok(worst < 0.42);
  assert.equal(w.state.support, 1);
  // Place a second blade in front of the camera. The actual vertex
  // selected on its curved edge must coincide with a real player vertex.
  arm.blade.updateWorldMatrix(true, false);
  const aim = vec(0.02, 0.07, -0.7).applyMatrix4(camera.matrixWorld);
  const center = C.Weapon.edge(0.5).applyMatrix4(arm.blade.matrixWorld);
  e.root.position.add(aim.sub(center));
  e.root.updateMatrixWorld(true);
  const bind = { ...w.intercept(C.Cast.attackEdge(arm), camera, arm), blend: 0.043 };
  const catchAt = bind.point.clone().applyMatrix4(camera.matrixWorldInverse);
  for (let n = 0; n < 4; n++) {
    update({ guard: 0.24, dt: 0, contactDt: 1 / 60, catchAt, catchTime: 0.19, bind });
    if (!n) assert.ok(!w.state.bound);
  }
  assert.ok(w.state.bound);
  const pos = w.weapon.geometry.attributes.position;
  const at = vec()
    .fromBufferAttribute(pos, 16 * bind.vertex)
    .applyMatrix4(w.weapon.matrixWorld);
  assert.ok(at.distanceTo(catchAt) < 1e-6);
  let closest = Infinity;
  for (let j = 0; j <= 26; j++) {
    const p = vec()
      .fromBufferAttribute(arm.blade.geometry.attributes.position, j * 16)
      .applyMatrix4(arm.blade.matrixWorld);
    closest = Math.min(closest, p.distanceTo(bind.point));
  }
  assert.ok(closest < 1e-6);
  stroke.riposte = true;
  const hitTime = Math.max(0.158, w.entryTime(stroke));
  const action = {};
  for (let age = 1 / 60; age < hitTime + 1 / 60; age += 1 / 60) {
    update({ stroke, action, age: Math.min(age, hitTime), hitTime, recovery: hitTime + 0.19 });
    const pommel = vec(0, -0.132, 0).applyMatrix4(w.sword.matrixWorld);
    assert.ok(pommel.distanceTo(off.getWorldPosition(vec())) < 1e-6);
  }
  const worldMatrix = camera.matrixWorld.clone().multiply(w.weapon.matrixWorld);
  for (let j = 0; j <= 68; j++) {
    const p = vec()
      .fromBufferAttribute(pos, j * 16)
      .applyMatrix4(worldMatrix);
    assert.ok(Math.abs(stroke.plane.distanceToPoint(p)) < 1e-6);
  }
  C.Cast.release(e);
});
test("a weapon ward does not reset the support foot, breathing or independent lead arm", () => {
  const plain = setup(),
    guard = setup();
  for (const e of [plain, guard]) {
    e.hp = 3;
    C.Duel.init(e);
  }
  guard.read = 1;
  const path = blade(0.02);
  path.focus = false;
  C.Duel.anticipate(guard, { path, hitTime: 0.18 });
  for (let j = 1; j <= 11; j++) {
    for (const e of [plain, guard]) {
      e.walk += 0.077;
      e.leg = 0.82;
      C.Duel.relax(e, 1 / 60);
      C.Cast.pose(e, 1.34 + j / 60);
      e.root.updateMatrixWorld(true);
    }
    for (let k = 1; k < 3; k++) {
      const a = plain.shadow.children[k],
        b = guard.shadow.children[k];
      assert.ok(a.position.distanceTo(b.position) < 1e-7);
    }
  }
  const p = (e, n) => e.armList[n].wrist.getWorldPosition(vec());
  assert.ok(p(plain, 0).distanceTo(p(guard, 0)) > 0.12);
  assert.ok(p(plain, 1).distanceTo(p(guard, 1)) < 0.11);
  assert.ok(guard.motion.weights.stride > 0.65);
  assert.ok(guard.motion.weights.brace > 0.9);
  for (const e of [plain, guard]) C.Cast.release(e);
});
test("guard break blends out a committed lunge at 30, 60 and 120 Hz", () => {
  for (const hz of [30, 60, 120]) {
    const e = setup(0);
    e.hp = 3;
    C.Duel.init(e);
    const dt = 1 / hz;
    let clock = 1.34;
    const frame = () => {
      C.Duel.relax(e, dt);
      clock += dt;
      e.recoil = Math.max(0, e.recoil - dt);
      e.stun = Math.max(0, e.stun - dt);
      C.Cast.pose(e, clock);
      e.root.updateMatrixWorld(true);
    };
    Object.assign(e, { phase: "wind", duration: 0.5, attackNo: 2, pattern: "cleave", lunge: 0.64 });
    for (let n = 0; n <= hz / 2; n++) {
      e.timer = 0.5 - n * dt;
      frame();
    }
    e.phase = "strike";
    for (let n = 1; n <= Math.round(hz * 0.134); n++) {
      e.timer = 0.3 - n * dt;
      frame();
    }
    const joints = [e.head, e.legsList[0].calf, ...e.armList.map((a) => a.wrist)];
    e.pressure = 0.91;
    assert.ok(C.Duel.playerDeflect(e));
    let peak = 0,
      twist = 0;
    for (let j = 0; j < hz * 0.36; j++) {
      const old = joints.map((j) => [j.getWorldPosition(vec()), j.getWorldQuaternion(new T.Quaternion())]);
      frame();
      for (let i = 0; i < joints.length; i++) {
        peak = Math.max(peak, old[i][0].distanceTo(joints[i].getWorldPosition(vec())) * hz);
        twist = Math.max(twist, old[i][1].angleTo(joints[i].getWorldQuaternion(new T.Quaternion())) * hz);
      }
    }
    assert.ok(peak < 14, hz + " Hz joint speed " + peak);
    assert.ok(twist < 22, hz + " Hz angular speed " + twist);
    assert.ok(e.motion.weights.broken > 0.99 && e.hips.position.y < 0.72);
    C.Cast.release(e);
  }
});
test("a normal block unwinds from its contact angle; a dual attack changes hands and respects a lost blade", () => {
  const e = setup(2);
  e.hp = 7;
  C.Duel.init(e);
  Object.assign(e, { phase: "strike", timer: 0.164, attackNo: 1, pattern: "cleave", follow: 1, lunge: 0.66 });
  const [rear, lead] = e.armList;
  assert.ok(C.Duel.attacks(e, lead) && !C.Duel.attacks(e, rear));
  C.Cast.pose(e, 2);
  e.root.updateMatrixWorld(true);
  const before = C.Cast.attackEdge(lead);
  C.Duel.deflectIntoGuard(e);
  assert.equal(e.phase, "rebound");
  assert.equal(e.follow, 1);
  e.timer -= 0.001;
  C.Cast.pose(e, 2.001);
  e.root.updateMatrixWorld(true);
  assert.ok(C.Cast.attackEdge(lead).b.distanceTo(before.b) < 0.005);
  e.attackNo++;
  assert.ok(!C.Duel.attacks(e, lead) && C.Duel.attacks(e, rear));
  rear.lost = true;
  assert.ok(C.Duel.attacks(e, lead) && !C.Duel.attacks(e, rear));
  C.Cast.release(e);
});

test("a hit drives the struck arm or the head without replacing the other arm's performance", () => {
  const a = setup(),
    b = setup(),
    c = setup();
  for (const e of [a, b, c]) {
    e.hp = 3;
    C.Duel.init(e);
  }
  const arm = b.armList[0];
  C.Performance.hit(b, arm.forearm, arm.wrist.getWorldPosition(vec()), vec(0, 0, -1));
  C.Performance.hit(
    c,
    c.pieces.find((p) => p.name === "mask-0"),
    c.head.getWorldPosition(vec()),
    vec(0, 0, -1),
  );
  const moment = (e, n) => e.armList[n].wrist.getWorldQuaternion(new T.Quaternion());
  for (let frame = 1; frame <= 4; frame++) {
    for (const e of [a, b, c]) {
      C.Cast.pose(e, 1.34 + frame / 60);
      e.root.updateMatrixWorld(true);
    }
  }
  assert.ok(moment(b, 0).angleTo(moment(a, 0)) > 0.12);
  assert.ok(moment(b, 1).angleTo(moment(a, 1)) < 1e-5);
  assert.ok(moment(c, 0).angleTo(moment(a, 0)) < 1e-5);
  const gaze = (e) => e.head.getWorldQuaternion(new T.Quaternion());
  assert.ok(gaze(c).angleTo(gaze(a)) > 0.15);
  for (const e of [a, b, c]) C.Cast.release(e);
});

test("sculpted eye and visor silhouettes survive a blink, while the real eyelid covers the pupil", () => {
  const { K } = C.Atelier;
  function foreground(mesh, x, y) {
    const {
      attributes: { position, surface },
      index,
    } = mesh.geometry;
    const a = vec(),
      b = vec(),
      c = vec(),
      point = vec();
    const ray = new T.Ray(vec(x, y, 0.5), vec(0, 0, -1));
    let close = -Infinity,
      kind = null;
    for (let i = 0; i < index.count; i += 3) {
      const j = index.getX(i);
      a.fromBufferAttribute(position, j);
      b.fromBufferAttribute(position, index.getX(i + 1));
      c.fromBufferAttribute(position, index.getX(i + 2));
      if (ray.intersectTriangle(a, b, c, false, point) && point.z > close) {
        kind = surface.getX(j);
        close = point.z;
      }
    }
    return kind;
  }
  for (const rank of [0, 1]) {
    const actor = setup(rank),
      other = setup(rank);
    const sight = actor.root.getObjectByName("sight-" + rank);
    const mask = actor.root.getObjectByName("mask-" + rank);
    const surface = mask.geometry.attributes.surface;
    const has = new Set();
    for (let i = 0; i < surface.count; i++) has.add(surface.getX(i));
    assert.ok(has.has(K.CEL) && has.has(rank ? K.PORCELAIN : K.URUSHI));
    assert.ok(sight.userData.socket === mask.userData.socket);
    const pos = sight.geometry.attributes.position;
    const solid = sight.geometry.attributes.solid;
    assert.ok(new Set(solid.array).size > 24);
    const depths = [];
    for (let i = 0; i < pos.count; i++) {
      if (sight.geometry.attributes.surface.getX(i) === K.WHITE) depths.push(pos.getZ(i));
    }
    assert.ok(Math.max(...depths) - Math.min(...depths) > 0.016, "the sclera follows a convex cap");
    const ext = other.root.getObjectByName("sight-" + rank).geometry.attributes.position.array;
    const sharedCopy = ext.slice();
    actor.hair.eyes(0, 0, 0, 0);
    const open = pos.array.slice();
    for (const sign of [1, -1]) {
      assert.equal(foreground(sight, 0.05 * sign, 0.004), K.INK);
      // The two schools have different pupil radii. Sample halfway
      // between the rim and the pupil on the temporal side of the iris.
      assert.equal(foreground(sight, (rank ? 0.063 : 0.062) * sign, 0.002), K.IRIS);
    }
    actor.hair.eyes(1, 0.5, 0.15, -0.3);
    for (const sign of [1, -1]) {
      // Sample the pupil and both catchlights, below the inked upper crease.
      for (const [x, y] of [
        [0.05 * sign, 0.004],
        [0.05 * sign, 0.009],
        [0.05 * sign - 0.005, 0.008],
        [0.05 * sign + 0.006, 0.002],
      ]) {
        assert.equal(foreground(sight, x, y), K.LID, "eyelid must cover iris and catch lights");
      }
    }
    assert.notDeepEqual(open, pos.array);
    assert.deepEqual(ext, sharedCopy);
    C.Cast.release(actor);
    C.Cast.release(other);
  }
});
test("a section across a moving eye uses its current vertices and stops the expression driver", () => {
  const e = setup(1),
    eye = e.root.getObjectByName("sight-1");
  e.hair.eyes(0.35, 0.8, 0.4, -0.5);
  const original = eye.geometry;
  const section = C.Section.split(original, new T.Plane(vec(0, 1, 0), -0.001), [C.Atelier.K.CUT, 0, 0]);
  assert.ok(section && section.every((part) => part.userData.section.area > 0));
  eye.geometry = section[0];
  const surviving = eye.geometry.attributes.position.array;
  const snapshot = surviving.slice();
  e.hair.eyes(0.88, 0.2, -0.5, 0.26);
  assert.deepEqual(surviving, snapshot);
  original.dispose();
  section.forEach((p) => p.dispose());
  C.Cast.release(e);
});

test("the pupils pick up the approaching weapon before the head follows and settle back on the opponent", () => {
  const actor = setup(1);
  actor.hp = 4;
  C.Duel.init(actor);
  const dt = 1 / 120;
  actor.attention = { body: vec(0, 1.63, 2.4), blade: vec(1.16, 1.91, 1.54), read: 0 };
  let t = 1.34;
  const frame = () => {
    t += dt;
    C.Cast.pose(actor, t);
    actor.root.updateMatrixWorld(true);
  };
  const yaw = () => new T.Euler().setFromQuaternion(actor.motion.gaze.rotation, "YXZ").y;
  for (let i = 0; i < 36; i++) frame();
  const base = yaw(),
    eye = actor.motion.expression.x;
  actor.attention.read = 1;
  for (let i = 0; i < 11; i++) frame();
  const snap = actor.motion.expression.x,
    early = yaw();
  assert.ok(snap - eye > 0.37, "wrist did not draw the gaze");
  assert.ok(early - base < 0.14, "head jumped to the weapon");
  for (let i = 0; i < 36; i++) frame();
  assert.ok(yaw() - early > 0.05);
  actor.attention.read = 0;
  for (let i = 0; i < 84; i++) frame();
  assert.ok(Math.abs(yaw() - base) < 0.11);
  assert.ok(Math.abs(actor.motion.expression.x - eye) < 0.35);
  C.Cast.release(actor);
});
test("expressions have independent lids and a moving brow, and both settle to the same neutral geometry", () => {
  const actor = setup(0),
    eye = actor.root.getObjectByName("sight-0");
  const { position, surface } = eye.geometry.attributes;
  const neutral = () => actor.hair.eyes(0, 0, 0, 0);
  neutral();
  const rest = position.array.slice();
  actor.hair.eyes(0, 0, 0, 0, 0.84, 0, 0.61);
  const sides = [0, 0];
  for (let i = 0; i < position.count; i++) {
    if (surface.getX(i) !== C.Atelier.K.LID) continue;
    sides[+(position.getX(i) > 0)] += Math.abs(position.getY(i) - rest[3 * i + 1]);
  }
  assert.ok(Math.abs(sides[0] - sides[1]) > 0.04 * Math.max(...sides));
  const wince = position.array.slice();
  actor.hair.eyes(0, 0.92, -0.55, 0.16);
  assert.notDeepEqual(position.array, wince);
  neutral();
  assert.deepEqual(position.array, rest);
  C.Cast.release(actor);
});
test("cleaves and lateral attacks rotate the guard into separate orientations without changing the active blade", () => {
  const holder = new T.Group(),
    sword = C.Weapon.create(holder, light);
  const options = { dt: 1 / 60, time: 0, guard: 0.2, charge: 0, run: 0, aspect: 1.6, stride: 0, shock: 0 };
  const pose = (read) => {
    for (let i = 0; i < 32; i++) sword.update({ ...options, read });
    return vec(0, 1, 0).applyQuaternion(sword.sword.quaternion);
  };
  const high = pose(1),
    low = pose(-1);
  assert.ok(high.x > low.x + 0.25 && high.y < low.y - 0.25);
  const strike = blade(0.35);
  const hitTime = Math.max(0.176, sword.entryTime(strike));
  const action = {};
  for (let age = 0; age < hitTime; age += 1 / 60)
    sword.update({ ...options, action, guard: 0, stroke: strike, age, hitTime, recovery: hitTime + 0.2 });
  sword.update({
    ...options,
    action,
    guard: 0,
    stroke: strike,
    age: hitTime,
    hitTime,
    recovery: hitTime + 0.2,
  });
  const at = strike.pose(0.5);
  assert.ok(at.hilt.distanceTo(sword.sword.position) < 1e-8);
  assert.ok(at.rotation.angleTo(sword.sword.quaternion) < 1e-6);
});
test("the retargeted cut leads from hips through shoulder to wrist, while the support hand recovers on its own", () => {
  const actor = setup(0);
  actor.hp = 3;
  C.Duel.init(actor);
  actor.attackNo = 1;
  actor.phase = "wind";
  actor.pattern = "cleave";
  actor.duration = 0.8;
  actor.leg = 0;
  const claw = actor.armList[1].handMesh.geometry.attributes.position;
  const initial = claw.array.slice();
  let t = 1.34;
  function frame() {
    C.Cast.pose(actor, (t += 1 / 60));
    actor.root.updateMatrixWorld(true);
  }
  for (let n = 0; n <= 48; n++) {
    actor.timer = 0.8 - n / 60;
    frame();
  }
  const start = actor.armList[0].shoulderJoint.getWorldPosition(vec()).x;
  assert.notDeepEqual(claw.array, initial);
  actor.phase = "strike";
  actor.lunge = 0.51;
  let top = -Infinity;
  for (let n = 1; n <= 18; n++) {
    actor.timer = 0.3 - n / 60;
    frame();
    const shoulder = actor.armList[0].shoulderJoint.getWorldPosition(vec());
    top = Math.max(top, shoulder.x);
    assert.ok(Number.isFinite(actor.motion.weights.attack));
  }
  assert.ok(top - start > 0.2, "striking shoulder should advance towards the player");
  C.Cast.release(actor);
});
