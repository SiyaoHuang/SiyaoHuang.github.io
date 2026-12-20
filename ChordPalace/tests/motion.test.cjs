const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs"),
  vm = require("node:vm");
const ctx = vm.createContext({ console, AbortController });
for (const file of ["three.min", "section", "atelier", "motion"])
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file + ".js"), "utf8"), ctx);
const { Chord: C, THREE: T } = ctx,
  { vec } = C.Atelier;
const { Track, Weight, Spring, Joint } = C.Motion;
const q = () => new T.Quaternion(),
  up = vec(0, 1, 0);
const spin = (r) => q().setFromAxisAngle(up, r);

test("interrupted pose tracks preserve linear and angular velocity, settle exactly and pause in place", () => {
  const t = new Track(),
    p = vec(0.024, 0.016, 0),
    h = 0.016;
  t.sample("walk", -1, 0, vec(), q());
  t.sample("walk", h, 0, p, spin(h * 2));
  const tiny = 0.00001;
  t.sample("guard", tiny, 0.175, vec(0.7, 0.8, 0.4), spin(1.8));
  assert.ok(Math.abs((t.position.x - p.x) / tiny - 1.5) < 0.003);
  assert.ok(Math.abs(t.spin.y - 2) < 0.003);
  t.sample("guard", 0.038, 0.175, vec(0.7, 0.8, 0.4), spin(1.8));
  const position = t.position.clone(),
    rotation = t.rotation.clone(),
    v = t.velocity.clone(),
    w = t.spin.clone();
  for (let i = 0; i < 8; i++) t.sample("interrupt", 0, 0.131, vec(), spin(-1));
  assert.ok(position.equals(t.position) && rotation.equals(t.rotation));
  t.sample("interrupt", tiny, 0.131, vec(), spin(-1));
  assert.ok(t.velocity.distanceTo(v) < 0.005);
  assert.ok(t.spin.distanceTo(w) < 0.005);
  const goal = vec(0.37, 0.15, 0.36);
  t.sample("interrupt", 0.136, 0.131, goal, spin(-1));
  assert.ok(goal.equals(t.position));
  assert.ok(t.rotation.angleTo(spin(-1)) < 1e-6);
});
test("a moving target can cross a half-turn without reversing the wrist", () => {
  const t = new Track();
  t.sample("idle", -1, 0, vec(), q());
  let angle = 0;
  for (let j = 1; j <= 24; j++) {
    const last = t.rotation.clone();
    t.sample("bind", 1 / 120, 0.2, vec(), spin(Math.PI - 0.24 + 0.02 * j));
    assert.ok(t.rotation.angleTo(last) < 0.24);
    assert.ok(t.spin.y > -0.0001);
    angle += t.spin.y / 120;
  }
  assert.ok(Math.abs(angle - Math.PI - 0.24) < 1e-5);
});
test("arm frames pass continuously through the overhead pole and still aim at the wrist", () => {
  const axis = vec(0, -1, 0);
  const joint = new Joint(axis);
  for (let i = -40; i <= 40; i++) {
    const last = joint.pose.clone(),
      theta = i * 0.018;
    const direction = vec(Math.sin(theta), Math.cos(theta), 0.0000001).normalize();
    const next = joint.aim(direction, 1 / 60);
    assert.ok(axis.clone().applyQuaternion(next).distanceTo(direction) < 0.00001);
    if (i > -40) assert.ok(next.angleTo(last) < 0.09);
  }
});
test("layer envelopes and secondary motion agree across 30, 60 and 120 Hz", () => {
  const states = [];
  for (const fps of [30, 60, 120]) {
    const layer = new Weight(),
      spring = new Spring();
    for (let n = 0; n < fps / 10; n++) {
      layer.step(1, 1 / fps, 0.17);
      spring.step(1, 1 / fps, 19);
    }
    const a = layer.value,
      b = spring.value;
    for (let n = 0; n < fps / 10; n++) layer.step(0, 1 / fps, 0.17, 0.21);
    states.push([a, b, layer.value]);
    assert.equal(layer.step(0, 0.18, 0.17), 0);
  }
  for (const values of states)
    for (let j = 0; j < values.length; j++) assert.ok(Math.abs(values[j] - states[0][j]) < 1e-6);
});

test("restarting during a release cannot resume the discarded envelope on the next frame", () => {
  const grip = new Weight();
  grip.step(1, 0.2, 0.14, 0.17);
  grip.step(0, 1 / 60, 0.14, 0.17);
  assert.ok(grip.value > 0.8);
  grip.step(0, -1, 0);
  assert.equal(grip.step(0, 1 / 60, 0.14, 0.17), 0);
  grip.step(1, -1, 0.14, 0.17);
  assert.equal(grip.step(1, 1 / 60, 0.14, 0.17), 1);
  assert.equal(grip.velocity, 0);
});
