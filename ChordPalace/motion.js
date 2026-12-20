/* Local animation channels. Gameplay decides what can interrupt an action.
   These channels keep the outgoing pose and velocity, never a queue of clips. */
Chord.Motion = (() => {
  "use strict";
  const { Vector3, Quaternion, MathUtils } = THREE;
  const { sin, cos, exp, atan2, PI, max, min } = Math;
  const v = () => new Vector3(),
    q = () => new Quaternion();
  const saturate = (x) => MathUtils.clamp(x, 0, 1);
  const ease = (x) => {
    const t = saturate(x);
    return t * t * (3 - 2 * t);
  };
  // Rotation vectors make the outgoing angular velocity independent of
  // quaternion sign. Keep the winding across 180 degrees during a blend.
  function log(rotation, out, previous = null) {
    const { x, y, z, w } = rotation;
    const length = Math.hypot(x, y, z);
    if (length < 1e-7) return out.set(0, 0, 0);
    out.set(x, y, z).multiplyScalar(1 / length);
    let angle = 2 * atan2(length, w);
    if (angle > PI) angle -= 2 * PI;
    if (previous) angle += 2 * PI * Math.round((out.dot(previous) - angle) / (2 * PI));
    return out.multiplyScalar(angle);
  }
  function turn(out, rotation, amount) {
    const a = rotation.length(),
      h = a * amount * 0.5;
    if (a < 1e-7) return out.identity();
    const k = sin(h) / a;
    return out.set(rotation.x * k, rotation.y * k, rotation.z * k, cos(h));
  }
  // Finite-time inertial transition. Targets may keep moving throughout
  // the blend. At its end the IK constraint is exact, with no trailing lag.
  class Track {
    constructor() {
      this.position = v();
      this.rotation = q();
      this.velocity = v();
      this.spin = v();
      this.start = v();
      this.frame = q();
      this.linear = v();
      this.angular = v();
      this.arc = v();
      this.temp = v();
      this.delta = q();
      this.prior = q();
      this.reset();
    }
    reset() {
      this.ready = false;
      this.key = null;
      this.age = this.span = 0;
      this.velocity.setScalar(0);
      this.spin.setScalar(0);
    }
    sample(key, dt, span, position, rotation) {
      if (!this.ready || dt < 0 || dt > 0.2) {
        this.reset();
        this.ready = true;
        this.key = key;
        this.position.copy(position);
        this.rotation.copy(rotation);
        return this;
      }
      if (dt === 0) return this;
      if (key !== this.key) {
        this.key = key;
        this.age = 0;
        this.span = span;
        this.start.copy(this.position);
        this.frame.copy(this.rotation);
        this.linear.copy(this.velocity);
        this.angular.copy(this.spin);
        // Preserve the full tangent at the boundary. A faster outgoing
        // action sheds that speed sooner instead of clipping it on entry.
        this.brake = max(0, this.linear.length() / 4.2 - 1) * 3;
        this.drag = max(0, this.angular.length() / 12 - 1) * 3;
        this.arc.setScalar(0);
      }
      this.age += dt;
      this.prior.copy(this.rotation);
      this.velocity.copy(this.position);
      if (this.age < this.span) {
        const t = this.age / this.span,
          w = ease(t);
        // Hermite tangent at t=0, zero displacement and velocity at t=1.
        const carry = this.age * (1 - t) ** 2;
        this.position
          .lerpVectors(this.start, position, w)
          .addScaledVector(this.linear, carry / (1 + t * this.brake));
        this.delta.copy(this.frame).invert().premultiply(rotation);
        log(this.delta, this.temp, this.arc);
        this.arc.copy(this.temp);
        this.temp.multiplyScalar(w).addScaledVector(this.angular, carry / (1 + t * this.drag));
        turn(this.rotation, this.temp, 1).multiply(this.frame);
      } else {
        this.position.copy(position);
        this.rotation.copy(rotation);
      }
      this.velocity.subVectors(this.position, this.velocity).multiplyScalar(1 / dt);
      this.delta.copy(this.prior).invert().premultiply(this.rotation);
      log(this.delta, this.spin).multiplyScalar(1 / dt);
      return this;
    }
  }
  // Overriding masks (grip, guard, injury) have independent envelopes.
  // Reversing one while it is rising preserves its tangent.
  class Weight {
    constructor(initial = 0) {
      this.value = this.goal = this.start = initial;
      this.velocity = this.tangent = this.age = this.span = 0;
    }
    step(goal, dt, rise, fall = rise) {
      if (dt < 0) {
        // Seeking or spawning must discard an incomplete old transition,
        // including when both states happen to have the same destination.
        this.goal = this.start = this.value = goal;
        this.tangent = this.velocity = this.span = this.age = 0;
        return goal;
      }
      if (this.goal !== goal) {
        this.start = this.value;
        this.tangent = this.velocity;
        this.goal = goal;
        this.age = 0;
        this.span = goal > this.start ? rise : fall;
      }
      this.age += max(0, dt);
      if (this.age >= this.span) {
        this.velocity = 0;
        return (this.value = goal);
      }
      const t = this.age / this.span,
        diff = goal - this.start;
      this.velocity = (diff * 6 * t * (1 - t)) / this.span + this.tangent * (1 - t) * (1 - 3 * t);
      this.value = saturate(this.start + diff * ease(t) + this.tangent * this.age * (1 - t) ** 2);
      return this.value;
    }
  }
  // Exact critically damped step, for secondary movement and additive
  // muscle tension. omega is in s^-1 and dt is in simulation seconds.
  class Spring {
    constructor(initial = 0) {
      this.value = initial;
      this.rate = 0;
    }
    step(goal, dt, omega) {
      if (dt < 0 || dt > 0.2) {
        this.rate = 0;
        return (this.value = goal);
      }
      const offset = this.value - goal,
        kick = this.rate + omega * offset,
        decay = exp(-omega * dt);
      this.rate = (this.rate - omega * dt * kick) * decay;
      return (this.value = goal + (offset + dt * kick) * decay);
    }
  }
  // Parallel transport a limb's local frame instead of repeatedly taking
  // the shortest arc from bind-pose down. That arc is undefined overhead.
  // Unwind only the residual roll, at a bounded rate away from the pole.
  class Joint {
    constructor(axis) {
      this.axis = axis;
      this.last = null;
      this.pose = q();
      this.delta = q();
      this.neutral = q();
    }
    aim(direction, dt) {
      const d = direction.normalize();
      if (!this.last || dt < 0 || dt > 0.2) {
        this.pose.setFromUnitVectors(this.axis, d);
        this.last = d.clone();
      } else if (dt > 0) {
        this.pose.premultiply(this.delta.setFromUnitVectors(this.last, d)).normalize();
        this.last.copy(d);
        const safe = MathUtils.smoothstep(this.axis.dot(d), -0.88, -0.13);
        if (safe > 0) {
          this.neutral.setFromUnitVectors(this.axis, d);
          this.pose.rotateTowards(this.neutral, safe * dt * 4.2);
        }
      }
      return this.pose;
    }
  }
  return { ease, Track, Weight, Spring, Joint };
})();
