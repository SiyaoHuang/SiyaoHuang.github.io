/* Combat supplies the intention and the clock. This graph evaluates one
   locomotion base, a weapon phrase and a few local overrides/additives.
   A stagger can cut across a stride, lift or ward without a combination clip. */
Chord.Performance = (() => {
  "use strict";
  const { vec } = Chord.Atelier;
  const { Track, Weight, Spring, Joint, ease } = Chord.Motion;
  const { clamp, lerp } = THREE.MathUtils;
  const { sin, cos, PI, abs, max, min, exp } = Math;
  const down = vec(0, -1, 0),
    up = vec(0, 1, 0);
  const q = () => new THREE.Quaternion();
  const rotation = (x, y, z) => q().setFromEuler(new THREE.Euler(x, y, z, "YXZ"));
  const between = (a, b, t) => ease((t - a) / (b - a));
  const origin = vec(),
    identity = q();

  // Explicit body masks. Positions are in actor space through the IK pass.
  // The support arm counterbalances the swing. Legs keep their contact
  // anchors when the upper body changes from attack to guard or recoil.
  const masks = {
    guard: { pelvis: 0.37, spine: 0.66, blade: 1, free: 0.088, neck: 0.16 },
    hit: { pelvis: 0.21, spine: 0.83, blade: 0.52, free: 0.78, neck: 1 },
    break: { pelvis: 1, spine: 1, blade: 1, free: 0.84, neck: 0.78 },
  };
  function limb() {
    return {
      track: new Track(),
      upper: new Joint(down),
      lower: new Joint(down),
      anchor: null,
      planted: false,
      plant: new Weight(),
    };
  }
  function create() {
    return {
      last: null,
      hips: new Track(),
      chest: new Track(),
      gaze: new Track(),
      legs: [limb(), limb()],
      arms: [limb(), limb()],
      brace: new Weight(),
      buckle: new Weight(),
      hurt: new Spring(),
      daze: new Spring(),
      flinch: new Spring(),
      wind: new Spring(),
      blink: new Spring(),
      watch: new Weight(),
      lookX: new Spring(),
      lookY: new Spring(),
      wince: new Spring(),
      surprise: new Spring(),
      alert: new Spring(),
      brow: new Spring(),
      sight: new Spring(),
      nod: new Spring(),
      follow: new Spring(),
      hem: new Spring(),
      clench: new Spring(),
      fringeRoll: new Spring(),
      fringeLift: new Spring(),
      stride: new Spring(),
      limp: new Weight(),
      weights: {},
      impact: {
        neck: new Spring(),
        nod: new Spring(),
        ribs: new Spring(),
        hand: [new Spring(), new Spring()],
      },
    };
  }
  // Excite only the struck chain. Store velocity, not an instantaneous
  // joint offset. Repeated hits can reinforce or oppose a previous impulse.
  function hit(e, mesh, point, axis) {
    const m = e.motion;
    if (!m) return;
    const local = e.root.worldToLocal(point.clone());
    const direction = axis.clone().applyQuaternion(e.root.quaternion.clone().invert());
    const socket = mesh?.userData.socket?.id;
    const head = socket === "head" || (!socket && local.y > 1.52);
    const which = e.armList.findIndex(
      (arm) => mesh === arm.handMesh || mesh === arm.blade || mesh === arm.shoulder || mesh === arm.forearm,
    );
    const lateral = clamp(direction.x + 0.17 * local.x, -1, 1);
    const strength = e.rank === 2 ? 0.58 : 1;
    if (abs(lateral) > 0.16) e.turn = Math.sign(lateral);
    const force = m.impact;
    force.neck.rate += strength * lateral * (head ? 13 : which >= 0 ? 1.4 : 4.4);
    force.nod.rate += strength * (direction.y * 0.61 - 0.43) * (head ? 9.4 : 2.7);
    force.ribs.rate += strength * (which >= 0 ? 4.7 : head ? 3.5 : 8.6) * lateral;
    if (which >= 0)
      force.hand[which].rate +=
        strength * (lateral >= 0 ? 1 : -1) * (mesh === e.armList[which].blade ? 10.3 : 7.9);
  }
  // Clocks of a single authored strike. The pelvis turns before the chest,
  // then the hand drives and finally the edge passes. Every channel agrees
  // at both phase seams. A quick second stroke starts before full recovery.
  function phrase(e) {
    const wind = e.phase === "wind",
      strike = e.phase === "strike",
      recover = e.phase === "recover";
    const rising = wind ? clamp(1 - e.timer / e.duration, 0, 1) : 0;
    const rebound = e.phase === "rebound",
      release = rebound || recover;
    const returning = release ? clamp(1 - e.timer / (e.recovery || 0.83), 0, 1) : 0;
    const recoil = rebound ? ease((e.recovery - e.timer) / min(0.217, e.recovery * 0.59)) : 0;
    const falling = strike
      ? clamp(1 - e.timer / 0.3, 0, 1)
      : rebound
        ? max(0, e.impactPhase - 0.209 * recoil)
        : recover
          ? 1
          : 0;
    const settling = release
      ? 1 - between(rebound ? 0.238 : 0.036, e.follow ? 1 : 0.94, returning) * (e.follow ? 0.31 : 1)
      : 1;
    const lead = Chord.Duel.lead(e);
    const source = Chord.SwordMotion.stroke(e, lead, rising, falling, returning);
    function drive(prep, early, late) {
      const through = between(early, late, falling);
      return {
        load: wind ? between(0, prep, rising) : strike || rebound ? (1 - through) * settling : 0,
        pass: through * settling,
        reach: sin(PI * through) * settling,
        through,
      };
    }
    return {
      lead,
      source,
      rising,
      falling,
      returning,
      key: wind || strike || release ? (e.attackNo ?? "attack") : e.phase,
      hip: drive(0.702, 0, 0.864),
      chest: drive(0.811, 0.032, 0.951),
      hand: drive(0.886, 0.045, 0.984),
      blade: drive(0.937, 0.099, 0.946),
      plant:
        (strike
          ? ease(falling / 0.636)
          : rebound
            ? ease(e.impactPhase / 0.636) * settling
            : recover
              ? settling
              : 0) * (e.lunge || 0),
      march: strike
        ? sin(PI * ease(falling / 0.574))
        : rebound
          ? sin(PI * ease(e.impactPhase / 0.574)) * (1 - recoil)
          : 0,
      cross: e.pattern === "sweep",
      chamber:
        wind && e.rank === 2 ? between(0, 0.135, e.duration - e.timer) * between(0.124, 0.3, e.timer) : 0,
      air: e.phase === "descend" ? e.altitude || 0 : 0,
      landing: e.phase === "descend" ? e.crouch || 0 : 0,
    };
  }
  function layers(e, clock, m, dt) {
    const i = m.impact;
    const reaction = {
      neck: i.neck.step(0, dt, 19),
      nod: i.nod.step(0, dt, 20),
      ribs: i.ribs.step(0, dt, 15),
      hand: [i.hand[0].step(0, dt, 21), i.hand[1].step(0, dt, 21)],
    };
    const a = phrase(e),
      leg = e.legsList.find((l) => l.lost);
    const brace = m.brace.step(e.braced > 0 ? 1 : 0, dt, 0.117, 0.176);
    const broken = m.buckle.step(e.breakTime > 0.208 ? 1 : 0, dt, 0.277, 0.25);
    const limp = m.limp.step(leg ? 1 : 0, dt, 0.286) * (leg?.side || 0);
    const stumble = sin(PI * min(1, (e.recoil || 0) / 0.36));
    const wound = m.hurt.step(stumble, dt, 35);
    const shiver = m.flinch.step(e.shiver ? sin(PI * min(1, e.shiver / 0.172)) : 0, dt, 51);
    const daze = m.daze.step(e.stun > 0 ? ease(e.stun * 2.6) : 0, dt, 24);
    const stride = m.stride.step(clamp(e.leg, 0, 1), dt, 29);
    const counter = m.wind.step((e.lean || 0) / 0.196, dt, 31);
    const step = sin(e.walk) * stride,
      breath = sin(clock * 2.33 + e.rank * 2);
    const fall = e.breakTime > 0 ? "break" : e.stun > 0.1 && !e.braced ? "hurt" : null;
    const key = fall || a.key;
    m.weights = { brace, broken, wound, shiver, daze, stride, counter, attack: a.hand.load + a.hand.pass };
    const wardPose = brace > 0.002 ? Chord.SwordMotion.guard(brace) : null;
    const retreat = wound > 0.002 ? Chord.SwordMotion.recoil(wound) : null;
    return { ...a, ...m.weights, key, dt, limp, step, breath, clock, reaction, wardPose, retreat };
  }
  // A two-bone chain with a soft reach limit. Keep the elbow bent as
  // it approaches full extension. The direction, not the length, is solved
  // by each transported joint so no bone ever stretches on interruption.
  function solve(chain, start, end, pole, a, b, dt, parent, first, second) {
    const axis = end.clone().sub(start),
      distance = axis.length();
    if (distance < 1e-6) axis.copy(down);
    else axis.multiplyScalar(1 / distance);
    const soft = 0.054,
      limit = a + b - soft;
    const reach = max(
      abs(a - b) + 0.003,
      distance < limit ? distance : limit + soft * (1 - exp((limit - distance) / soft)),
    );
    const along = (a * a - b * b + reach * reach) / (2 * reach);
    pole.addScaledVector(axis, -pole.dot(axis));
    if (pole.lengthSq() < 1e-7) pole.set(1, 0, 0).cross(axis);
    const upper = axis
      .clone()
      .multiplyScalar(along)
      .addScaledVector(pole.normalize(), Math.sqrt(max(0, a * a - along * along)));
    const lower = axis.multiplyScalar(reach).sub(upper);
    const top = chain.upper.aim(upper, dt),
      bottom = chain.lower.aim(lower, dt);
    first.quaternion.copy(parent).invert().multiply(top);
    second.quaternion.copy(top).invert().multiply(bottom);
    return bottom;
  }
  function trunk(e, m, f) {
    const { hips, chest } = e;
    const { hip, step, breath, limp, air, landing, daze, brace, broken, wound, shiver, counter, cross, dt } =
      f;
    const tilt = abs(limp);
    const load = hip.load,
      pass = hip.pass;
    // Loading carries the sword shoulder back. At release the hip leads
    // it forward. The other side of the dual stance mirrors the same arc.
    const turn = f.lead;
    const position = vec(
      0.035 * step - 0.11 * limp + turn * (-0.035 * load + 0.036 * pass),
      0.926 +
        0.009 * breath +
        0.026 * abs(step) -
        0.077 * load -
        0.092 * hip.reach -
        0.294 * landing -
        0.157 * tilt,
      -0.055 - 0.085 * load + 0.07 * pass + 0.052 * hip.reach,
    );
    position.y -= 0.171 * brace * masks.guard.pelvis + 0.102 * daze + 0.168 * broken * masks.break.pelvis;
    position.z -= 0.22 * wound * masks.hit.pelvis;
    const strength = f.source ? load + pass : 0;
    if (f.source) {
      const coil = sin(f.rising * PI);
      position.y += strength * (f.source.height - 0.751) * 0.349 - 0.073 * coil * load;
      position.z += 0.048 * strength * hip.reach - 0.052 * coil * load;
    }
    if (f.wardPose) {
      position.y += (f.wardPose.height - 0.87) * brace * 0.23;
      position.z -= 0.055 * brace;
    }
    const pelvis = rotation(
      0.01 + 0.064 * hip.reach,
      (e.rank === 2 ? -0.081 : -0.355) +
        0.136 * step +
        turn * (0.399 * load - 0.404 * pass + 0.204 * counter) +
        0.177 * brace +
        0.43 * air,
      -0.039 - 0.174 * limp + 0.041 * step + 0.074 * wound * e.turn,
    );
    const base = m.hips.sample(f.key, dt, 0.143, position, pelvis);
    hips.position.copy(base.position);
    hips.quaternion.copy(base.rotation);

    const a = f.chest,
      tension = 0.5 + 0.5 * sin(f.clock * 1.8 + e.walk * 0.11);
    let pitch =
      0.119 +
      0.068 * tension -
      0.083 * a.load +
      (cross ? 0.156 : 0.272) * a.pass +
      0.059 * a.reach -
      0.57 * wound * masks.hit.spine +
      0.305 * daze +
      0.352 * broken * masks.break.spine -
      0.197 * shiver -
      0.144 * brace * masks.guard.spine +
      0.584 * landing -
      0.24 * air;
    let yaw =
      (e.rank === 2 ? -0.057 : -0.17) +
      turn * ((cross ? 0.87 : 0.551) * a.load - (cross ? 0.922 : 0.58) * a.pass) +
      0.354 * wound * e.turn +
      0.17 * counter -
      0.085 * step +
      0.091 * brace;
    let roll =
      0.067 +
      0.109 * a.load +
      0.32 * wound * e.turn -
      0.106 * a.pass -
      0.191 * broken -
      0.087 * shiver +
      0.261 * limp;
    if (f.source) {
      const guide = f.source;
      const drive = (a.load + a.pass) * (1 - 0.84 * brace);
      const pelvisYaw = new THREE.Euler().setFromQuaternion(hips.quaternion, "YXZ").y;
      const range = clamp(guide.yaw, -1.29, 1.29);
      yaw = lerp(yaw, clamp(range - pelvisYaw, -0.89, 0.89), drive * 0.32);
      pitch = lerp(pitch, clamp(guide.pitch - 0.102, -0.145, 0.556), drive * 0.25);
      roll = lerp(roll, clamp(guide.bank, -0.36, 0.371), drive * 0.48);
    }
    if (f.wardPose) yaw += 0.155 * brace * f.wardPose.yaw;
    if (f.retreat) pitch += min(0, f.retreat.pitch) * 0.156 * wound;
    const spine = m.chest.sample(
      f.key,
      dt,
      0.134,
      origin,
      rotation(pitch, yaw + f.reaction.ribs, roll - 0.38 * f.reaction.ribs),
    );
    chest.quaternion.copy(spine.rotation);
    f.torso = hips.quaternion.clone().multiply(chest.quaternion);
    f.anchor = chest.position.clone().applyQuaternion(hips.quaternion).add(hips.position);
  }
  function gait(e, m, f) {
    const { hips, root, shadow } = e;
    const { stride, hip, air, dt, broken, limp } = f;
    const inv = root.quaternion.clone().invert();
    for (let j = 0; j < 2; j++) {
      const chain = m.legs[j],
        { side: s, thigh, calf, lost } = e.legsList[j];
      const start = thigh.position.clone().applyQuaternion(hips.quaternion).add(hips.position);
      const cycle = e.walk + (s < 0 ? PI : 0);
      const swing = max(0, -sin(cycle)),
        stance = sin(cycle) >= 0;
      const goal = vec(
        s * (0.275 + 0.047 * hip.load + 0.054 * broken),
        0.09 + 0.125 * swing ** 2 * stride,
        0.19 * s + 0.308 * cos(cycle) * stride + 0.119 * hip.pass * s,
      );
      goal.y += air * (s === 1 ? 0.324 : 0.093);
      // Lead knee rises with the cut. The rear leg carries the load
      // instead of both feet skating forward with the root.
      goal.z += f.plant * (s > 0 ? 0.116 : -0.694);
      if (s > 0) {
        goal.y += 0.104 * f.march;
        goal.z += 0.076 * f.march;
      }
      if (limp) goal.x += 0.048 * limp;
      // Save the world-space contact on heel strike. The upper body can
      // aim and turn over the fixed support. Unload it for the passing foot.
      const braced = stance && stride > 0.22 && !lost && air === 0 && dt >= 0;
      if (braced && !chain.planted)
        chain.anchor = goal
          .clone()
          .multiplyScalar(root.scale.x)
          .applyQuaternion(root.quaternion)
          .add(root.position);
      chain.planted = braced;
      const w = chain.plant.step(braced ? 1 : 0, dt, 0.055, 0.082);
      if (w && chain.anchor) {
        const held = chain.anchor.clone().sub(root.position).applyQuaternion(inv).divideScalar(root.scale.x);
        held.y = goal.y;
        const correction = held.sub(goal).clampLength(0, 0.219);
        goal.addScaledVector(correction, w);
      }
      // Replant from the old supporting foot if a strike is cancelled.
      // A weapon ward by itself never resets the stepping channel.
      const foot = lost ? "lost" : air > 0 ? "air" : f.plant > 0 ? "pushing" : "ground";
      const target = chain.track.sample(foot, dt, foot === "pushing" ? 0.06 : 0.202, goal, identity);
      solve(
        chain,
        start,
        target.position,
        vec(s * 0.44, 0, 1),
        0.493,
        0.414,
        dt,
        hips.quaternion,
        thigh,
        calf,
      );
      const disk = shadow.children[j + 1];
      disk.visible = !lost;
      disk.position.set(target.position.x, 0.011, target.position.z);
      disk.scale.set(0.61, 0.62, 1);
    }
    shadow.position.copy(root.position);
    shadow.quaternion.copy(root.quaternion);
    shadow.scale.copy(root.scale);
    shadow.children[0].scale.set(1.73, 1.24, 1);
    shadow.children[0].position.y = 0.009;
  }
  function arms(e, m, f) {
    const {
      hand: a,
      blade,
      breath,
      step,
      cross,
      torso,
      anchor,
      chamber,
      air,
      broken,
      daze,
      wound,
      shiver,
      brace,
      counter,
      dt,
    } = f;
    for (let j = 0; j < 2; j++) {
      const arm = e.armList[j],
        chain = m.arms[j];
      const { side: s, armed, elbow, wrist, shoulderJoint } = arm;
      const start = shoulderJoint.position.clone().applyQuaternion(torso).add(anchor);
      const hand = vec(s * (armed ? 0.424 : 0.368), armed ? 1.105 : 1.382, armed ? 0.459 : 0.538);
      hand.y += 0.026 * breath - 0.096 * s * step;
      hand.z -= 0.047 * s * step;
      const free = !armed && !e.unarmed;
      const secondary = e.rank === 2 && !e.unarmed && f.lead !== s;
      const sweep = e.rank === 1 ? 0.089 : 0;
      const bank = sweep * (1 - a.pass - a.load) * (1 - brace);
      hand.y -= armed ? bank : 0;
      hand.z -= bank * 1.25;
      if (arm.flex) {
        const curl = clamp(
          (e.rank === 1 ? 0.33 : 0.584) +
            0.06 * breath -
            0.42 * a.load +
            0.441 * a.pass +
            0.21 * brace -
            0.329 * daze,
          0,
          1,
        );
        arm.flex(m.clench.step(e.unarmed ? 0 : curl, dt, 22));
      }
      if (free) {
        hand.y -= e.rank === 1 ? 0.007 : 0.082;
        hand.z -= e.rank === 1 ? 0.018 : 0.087;
        hand.lerp(vec(0.226, 1.405, 0.62), a.load);
        hand.lerp(vec(0.648, 1.128, -0.052), a.pass);
        hand.z -= 0.164 * a.reach;
        if (f.source) {
          const goal = f.source.support.clone().add(e.hips.position);
          goal.y += 0.169;
          goal.x = max(0.142, goal.x);
          hand.lerp(goal, (a.load + a.pass) * 0.484);
        }
        if (f.wardPose) {
          const goal = f.wardPose.support.clone().add(e.hips.position);
          goal.y += 0.224;
          hand.lerp(goal, brace * masks.guard.free);
        }
      } else {
        // The cutting arm and the balancing arm have different paths.
        // After the cross guard one elbow draws back to cover the ribs.
        // Only the leading blade is given a damage window. The wrist
        // comes forward early and decelerates before the long blade does.
        const high = cross ? vec(s * 0.704, 1.425, 0.151) : vec(s * 0.47, 1.852, 0.06);
        const low = cross ? vec(-s * 0.454, 1.19, 0.461) : vec(-s * 0.32, 0.977, 0.354);
        if (secondary) {
          hand
            .multiplyScalar(1 - a.load - a.pass)
            .addScaledVector(vec(s * 0.459, 1.023, 0.425), a.load)
            .addScaledVector(vec(s * 0.733, 1.308, -0.229), a.pass);
          hand.z -= 0.229 * a.reach;
          hand.y += 0.119 * a.reach;
        } else {
          hand
            .multiplyScalar(1 - a.load - a.pass)
            .addScaledVector(high, a.load)
            .addScaledVector(low, a.pass);
          hand.z += (cross ? 0.527 : 0.658) * a.reach;
          hand.y += (cross ? 0.086 : 0.161) * a.reach;
          hand.x -= s * 0.118 * a.reach;
        }
        if (f.source && !secondary && !e.unarmed) {
          const goal = f.source.wrist.clone().add(e.hips.position);
          goal.y += cross ? 0.261 : 0.115;
          goal.z += 0.106 * a.reach;
          hand.lerp(goal, (a.load + a.pass) * (cross ? 0.463 : 0.362));
        }
        if (chamber) hand.lerp(vec(s * 0.28, 1.128, 0.617), chamber);
        if (counter) hand.lerp(vec(s * 0.155, 1.245, 0.645), counter);
      }
      const injury = armed ? masks.hit.blade : masks.hit.free;
      hand.z -= 0.19 * wound * injury + shiver * 0.094;
      hand.x += wound * 0.181 * e.turn * injury;
      hand.lerp(vec(s * 0.423, 0.731, 0.184), arm.lost ? 0.92 : daze * 0.78);
      if (air) hand.lerp(vec(s * 0.815, 1.476, 0.14), air);
      const ward = e.braced && armed ? Chord.Duel.guardPose(e, arm) : null;
      if (ward) {
        hand.lerp(ward.hand, masks.guard.blade);
        hand.z -= shiver * 0.072;
      }
      const drop = broken * (armed ? masks.break.blade : masks.break.free);
      if (drop) hand.lerp(vec(s * 0.561, 0.428, 0.493), drop);
      let desired;
      if (armed) {
        const dir = vec(s * 0.64, 0.846 + 0.101 * breath, 0.563 + 0.048 * cos(f.clock * 1.58)).normalize();
        const aim = (d) => q().setFromUnitVectors(up, d.normalize());
        desired = aim(dir);
        if (e.rank === 1) desired.slerp(aim(vec(s * 0.99, 0.413, 0.185)), 0.47);
        if (secondary) {
          const cover = vec(s * 0.775, 0.493, 0.316).lerp(vec(s * 0.872, 0.112, -0.827), blade.through);
          desired.slerp(aim(cover), blade.load + blade.pass);
        } else if (blade.load + blade.pass > 0) {
          // The cutting edge leads the motion. Transport the bevel along
          // a great circle using a fixed plane through the attack direction.
          const side = (cross ? vec(s, 0.159, 0) : vec(s * 0.545, 0.878, 0)).normalize();
          const forward = vec(0, 0, 1);
          const angle = 1.477 - 2.91 * blade.through;
          const x = forward.clone().multiplyScalar(sin(angle)).addScaledVector(side, -cos(angle));
          const y = forward.multiplyScalar(cos(angle)).addScaledVector(side, sin(angle));
          const z = vec().crossVectors(x, y);
          const cut = q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
          desired.slerp(cut, blade.load + blade.pass);
        }
        if (daze) desired.slerp(aim(vec(0.15 * s, -0.709, 0.694)), daze * 0.91);
        if (chamber) desired.slerp(aim(vec(-s * 0.83, 0.714, 0.079)), chamber);
        if (counter) desired.slerp(aim(vec(-s * 0.63, 0.811, 0.097)), counter);
        if (air) desired.slerp(aim(vec(0.655 * s, 1, -0.413)), air);
        if (ward) desired.copy(aim(ward.dir));
        if (drop) desired.slerp(aim(vec(s * 0.69, -0.37, 0.69)), drop);
        if (shiver) desired.premultiply(rotation(0, 0, 0.118 * s * shiver));
      } else
        desired = rotation(
          -2.47 + 0.086 * breath + 0.33 * a.pass + 0.28 * daze + 0.371 * m.clench.value,
          0.76 + 0.24 * wound - 0.52 * a.load,
          -0.19 - 0.24 * brace + 0.22 * a.pass,
        );
      // Only the sword-bearing arm enters a weapon ward. A pulse or
      // severance may interrupt it without invalidating the other tracks.
      const id = arm.lost ? "lost" : ward ? e.expected : f.key;
      const fade = ward
        ? min(0.168, e.expected.hitTime * 0.925)
        : f.key === "break"
          ? 0.192
          : free
            ? 0.187
            : 0.151;
      const kick = f.reaction.hand[j];
      if (abs(kick) > 1e-5) {
        hand.x += 0.64 * kick;
        hand.z -= 0.29 * abs(kick);
        desired.premultiply(rotation(0.47 * abs(kick), kick, -1.67 * kick));
      }
      const end = chain.track.sample(id, dt, fade, hand, desired);
      const pole = vec(s * 0.925, -0.84, -0.665);
      if (!secondary && armed) {
        const source = ward ? f.wardPose : f.source;
        if (source) {
          const offset = source.elbow.clone().add(e.hips.position).sub(start);
          if (ward && s > 0) offset.x *= -1;
          offset.x = s * max(0.12, abs(offset.x));
          pole.lerp(offset.normalize(), ward ? 0.39 : 0.412 * (a.load + a.pass));
        }
      }
      const lower = solve(chain, start, end.position, pole, 0.353, 0.331, dt, torso, shoulderJoint, elbow);
      wrist.quaternion.copy(lower).invert().multiply(end.rotation);
    }
  }
  // The pupils lead. Aim in the local space of the current head, letting
  // the eyes compensate while the slower neck and torso catch up.
  function face(e, m, f) {
    const { hand, torso, wound, broken, brace, breath, clock, dt, daze } = f;
    const lead = f.lead,
      free = e.rank === 1;
    const headAt = e.head.position.clone().applyQuaternion(torso).add(f.anchor);
    const toTarget = (point, fallback) => {
      if (!point) return fallback;
      const d = point.clone().sub(headAt);
      return {
        yaw: Math.atan2(d.x, max(0.11, d.z)),
        pitch: Math.atan2(-d.y, max(0.14, Math.hypot(d.x, d.z))),
      };
    };
    const direct = toTarget(e.attention?.body, { yaw: e.aimYaw || 0, pitch: e.aimPitch || 0 });
    const edge = toTarget(e.attention?.blade, direct);
    const track = m.watch.step(e.attention?.read || 0, dt, 0.078, 0.169);
    const yaw = direct.yaw + clamp(edge.yaw - direct.yaw, -0.45, 0.45) * track;
    const pitch = direct.pitch + clamp(edge.pitch - direct.pitch, -0.35, 0.35) * track;
    const turn = m.sight.step(clamp(yaw, -0.69, 0.69), dt, 13);
    const nod = m.nod.step(clamp(pitch, -0.38, 0.3), dt, 12);
    const crumple = broken * masks.break.neck;
    const ready = hand.load,
      release = hand.pass,
      cutting = hand.reach;
    const tilt = (free ? -0.082 : 0.014) + 0.023 * sin(1.16 * clock + e.rank * 2);
    const angle = rotation(
      (e.rank === 2 ? 0.113 : free ? 0.052 : 0.028) +
        0.016 * breath +
        0.103 * daze -
        0.168 * wound +
        0.359 * crumple +
        0.128 * ready -
        0.113 * cutting +
        0.081 * release +
        0.041 * brace +
        nod * 0.81 +
        f.reaction.nod,
      (free ? 0.073 : -0.059) +
        0.043 * sin(clock * 0.953) +
        turn * 0.745 -
        0.252 * wound * e.turn +
        lead * (0.265 * ready - 0.224 * release) +
        f.reaction.neck,
      tilt +
        lead * (0.138 * ready - 0.156 * release) +
        0.279 * wound * e.turn -
        0.247 * crumple +
        0.048 * brace,
    );
    const neck = m.gaze.sample(f.key, dt, 0.121, origin, angle);
    e.head.quaternion.copy(torso).invert().multiply(neck.rotation);
    if (!e.hair.eyes) return;

    const orientation = new THREE.Euler().setFromQuaternion(neck.rotation, "YXZ");
    const pressure = m.brow.step(
      clamp(0.89 * ready + 0.55 * cutting + 0.68 * brace + 0.21 * release, 0, 1),
      dt,
      27,
    );
    const hurt = m.blink.step(e.woundTime > 0.225 || abs(f.reaction.neck) > 0.141 ? 1 : 0, dt, 64);
    const shock = m.surprise.step(
      e.breakTime > 0.77 || (!e.braced && e.shiver > 0.062) || e.lowGuard > 0.31 ? 1 : 0,
      dt,
      35,
    );
    const wince = m.wince.step(clamp(wound * 1.21 + 0.63 * daze + 0.61 * crumple, 0, 1), dt, 25);
    const alert = m.alert.step(e.braced > 0 && !e.shiver ? 1 : 0, dt, 45);
    const beat = ((clock + (free ? 1.078 : 0.22)) * (free ? 0.258 : 0.317)) % 1;
    const blink = between(0.942, 0.966, beat) * (1 - between(0.97, 1, beat)) * (1 - pressure) * (1 - shock);
    const dart = sin(1.66 * clock + e.rank * 1.57);
    const scanning = (1 - pressure) * (1 - track) * (1 - wince) * (1 - shock) * 0.127;
    const x = m.lookX.step(
      clamp((yaw - orientation.y) * 2.39 + scanning * Math.tanh(6 * dart) + wound * e.turn * 0.09, -1, 1),
      dt,
      62,
    );
    const y = m.lookY.step(
      clamp(
        (orientation.x - pitch) * 2.27 + scanning * 0.27 * cos(clock * 1.66) + 0.117 * ready,
        -0.93,
        0.91,
      ),
      dt,
      53,
    );
    const hitSide = e.turn || 1;
    const close = clamp(hurt * 0.98 + blink, 0, 1);
    const strain = clamp(wince * (1 - shock) + 0.19 * brace, 0, 1);
    const reveal = clamp(shock + 0.27 * alert, 0, 1);
    const asymmetry = clamp(
      0.074 * dart + hitSide * (0.45 * strain + 0.127 * alert + 0.27 * reveal) + 0.117 * ready,
      -0.65,
      0.65,
    );
    e.hair.eyes(close, pressure, x, y, strain, reveal, asymmetry);
    m.expression = { close, pressure, x, y, strain, reveal, asymmetry };
    const u = e.material.uniforms;
    if (u.expression) u.expression.value = clamp(0.5 * pressure + 0.44 * cutting + 0.39 * shock, 0, 1);
  }
  function follow(e, m, f) {
    const { clock, dt, step, wound, stride, hand } = f;
    const hem = m.hem.step(f.hip.load - 0.53 * f.hip.pass + 0.38 * f.broken, dt, 18);
    const hair = m.follow.step(0.27 * hand.pass - 0.353 * wound + 0.119 * hand.load, dt, 16);
    if (e.hair.fringe) {
      const swing = clamp(m.gaze.spin.y, -4, 4);
      const drag = m.fringeRoll.step(
        0.081 * hand.reach * f.lead - 0.111 * wound * e.turn - 0.039 * swing + 0.019 * sin(2.1 * clock),
        dt,
        23,
      );
      const toss = m.fringeLift.step(
        0.09 * hand.load + 0.114 * hand.reach - 0.053 * f.broken + 0.067 * wound + 0.018 * stride,
        dt,
        19,
      );
      e.hair.fringe.rotation.set(-toss, drag * 0.46, drag);
    }
    for (const { side, skirt } of e.skirtsList)
      skirt.rotation.set(
        0.058 + 0.064 * sin(clock * 3 + side) + 0.16 * side * step + 0.234 * hem,
        0.13 * hand.pass,
        side * (0.028 + 0.11 * abs(hem)),
      );
    for (let j = 0; j < 2; j++) {
      e.hair[j].rotation.x = 0.173 * sin(clock * 2.67 + j * 2) + hair;
      e.hair[j].rotation.y = 0.132 * sin(clock * 2.22 + j * 1.7) - 0.86 * hair;
      e.sashes[j].drape.update(clock, hand.reach, stride);
    }
  }
  function pose(e, clock) {
    const m = (e.motion ??= create());
    const delta = m.last === null ? -1 : clock - m.last;
    m.last = clock;
    const dt = delta > 0.2 ? -1 : delta;
    const frame = layers(e, clock, m, dt);
    trunk(e, m, frame);
    gait(e, m, frame);
    arms(e, m, frame);
    face(e, m, frame);
    follow(e, m, frame);
  }
  return { pose, hit };
})();
