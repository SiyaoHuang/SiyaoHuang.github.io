/* Timings of an exchange. A read is an intention, not a damage result:
   the defender must still move a surviving blade onto the incoming plane. */
Chord.Duel = (() => {
  "use strict";
  const { vec } = Chord.Atelier;
  const { min, max, abs, cos, sin } = Math;
  const tick = (v, t) => max(0, v - t);
  const ranks = [
    { resolve: 1, counter: 0.392, stun: 1.26, interval: 1.03, wall: 0.245 },
    { resolve: 1.26, counter: 0.302, stun: 1.07, interval: 0.955, wall: 0.211 },
    { resolve: 1.74, counter: 0.334, stun: 1.19, interval: 1.24, wall: 0.234 },
  ];
  function init(e) {
    Object.assign(e, {
      style: ranks[e.rank],
      maxHp: e.hp,
      pressure: 0,
      quiet: 0,
      breakTime: 0,
      read: 0,
      braced: 0,
      guardBlend: 0,
      expected: null,
      turnAside: false,
      follow: 0,
      countering: false,
      lowGuard: 0,
      woundTime: 0,
      shiver: 0,
      lean: 0,
      counterCount: 0,
    });
  }
  function armed(e) {
    return e.armList.some((a) => a.armed && Chord.Cast.lengthOf(a) > 0.27);
  }
  // Select the live hand for a dual-wield phrase. A second blow
  // changes lead. A missing or shortened arm cannot supply a hidden hit.
  function lead(e) {
    if (e.rank !== 2) return -1;
    const preferred = e.attackNo % 2 ? 1 : -1;
    const a = e.armList.find((arm) => arm.side === preferred);
    return a && Chord.Cast.lengthOf(a) > 0.27 ? preferred : -preferred;
  }
  function attacks(e, arm) {
    return !arm.lost && (e.unarmed || (arm.armed && arm.side === lead(e)));
  }
  function relax(e, dt) {
    if (e.breakTime > 0 && e.breakTime <= dt) e.pressure = 0.37;
    e.breakTime = tick(e.breakTime, dt);
    e.braced = tick(e.braced, dt);
    e.lean = tick(e.lean, dt);
    e.shiver = tick(e.shiver, dt);
    e.woundTime = tick(e.woundTime, dt);
    e.lowGuard = tick(e.lowGuard, dt);
    e.quiet += dt;
    if (e.quiet > e.style.interval) e.read = 0;
    if (!e.breakTime && e.quiet > 1.015)
      e.pressure = tick(e.pressure, dt * (0.058 + (0.26 * e.hp) / e.maxHp));
    if (e.braced <= 0) e.expected = null;
    const target = e.braced > 0 && !e.breakTime ? 1 : 0;
    e.guardBlend += THREE.MathUtils.clamp(target - e.guardBlend, -dt * 6.9, dt * 10.3);
  }
  function unset(e) {
    e.expected = null;
    e.countering = false;
    e.braced = e.guardBlend = e.follow = 0;
    e.turnAside = false;
  }
  function pressure(e, amount) {
    e.quiet = 0;
    if (e.breakTime > 0) return false;
    e.pressure = min(1, e.pressure + amount / e.style.resolve);
    if (e.pressure < 0.999) return false;
    unset(e);
    e.breakTime = e.style.stun;
    e.stun = e.breakTime;
    e.cool = e.breakTime + 0.11;
    e.phase = "chase";
    e.evade = 0;
    e.shiver = 0.17;
    e.recoil = 0.24;
    e.read = 0;
    return true;
  }
  function see(e, path) {
    // Ignore style, stance and rank when a strike arrives from behind.
    const d = path.eye.clone().sub(e.root.position);
    const head = e.head.getWorldPosition(vec());
    const reach = path.wave ? 15.6 : 3.48;
    if (d.lengthSq() > reach * reach + 3.24) return false;
    const facing = d.x * sin(e.root.rotation.y) + d.z * cos(e.root.rotation.y);
    return (
      facing > 0.55 * Math.hypot(d.x, d.z) &&
      path.view.dot(d) < 0 &&
      abs(path.plane.distanceToPoint(head)) < 1.05
    );
  }
  function anticipate(e, attack) {
    const path = attack.path;
    if (
      path.focus ||
      e.breakTime ||
      e.lowGuard ||
      e.phase === "descend" ||
      e.phase === "strike" ||
      e.stun > 0.153 ||
      !armed(e) ||
      !see(e, path)
    )
      return;
    // Committed attacks cannot magically turn into blocks mid-swing.
    if (e.phase === "wind" && (e.countering || e.timer < 0.284)) return;
    if ((e.phase === "recover" || e.phase === "rebound") && e.timer > 0.38) return;
    const learned = e.read > 0 && e.quiet <= e.style.interval;
    const armoured = e.rank === 2;
    if (!learned && !armoured && !path.wave && e.phase !== "wind") return;
    if (e.phase === "wind" && !armoured && !path.wave) return;
    if ((e.phase === "recover" || e.phase === "rebound") && e.timer > 0 && !learned) return;
    if (e.phase !== "wind") e.phase = "chase";
    e.braced = attack.hitTime + (path.wave ? 0.34 : 0.19);
    e.expected = attack;
    e.turnAside = armoured ? e.read >= 1 || e.phase === "wind" : e.rank === 1 ? e.read >= 1 : e.read >= 2;
    e.turnAside ||= !!path.wave && e.rank !== 0;
    e.cool = max(e.cool, e.braced);
    e.stun = 0;
  }
  function guardPose(e, arm) {
    const q = e.guardBlend;
    if (!q || arm.lost || !arm.armed || Chord.Cast.lengthOf(arm) < 0.27) return null;
    const side = arm.side;
    const line = e.expected?.path;
    // Turn the forte into the stroke. A high, nearly upright guard is
    // useful against a horizontal draw; turn it across the body for a chop.
    const upright = line ? Math.min(1, Math.abs(line.dir.x)) : 1;
    const angle = (0.245 + 0.9 * upright) * (e.rank === 2 ? 0.855 : 1);
    const dir = vec(-side * cos(angle), sin(angle), 0.107).normalize();
    const hand = vec(side * (0.195 + 0.125 * cos(angle)), 1.395 - 0.32 * sin(angle), 0.682);
    if (line) {
      const p = line.mid;
      hand.y += THREE.MathUtils.clamp((0.5 - p.y / line.height) * 1.9, -0.33, 0.32);
      if (line.dir.x * line.dir.y < 0 && side === -1 && upright < 0.89) {
        // Turn the wrist over to present a steep reverse parry.
        dir.x = -0.34;
        dir.y = 0.94;
        dir.normalize();
        hand.x = 0.068;
      }
    }
    hand.z += e.turnAside ? 0.069 : 0;
    return { hand, dir, q };
  }
  function intercept(e, path, touched) {
    if (
      path.focus ||
      !e.braced ||
      !e.expected ||
      e.expected.path !== path ||
      e.guardBlend < 0.56 ||
      e.breakTime
    )
      return null;
    let best = null;
    for (const arm of e.armList) {
      if (!arm.armed || arm.lost || Chord.Cast.lengthOf(arm) < 0.27 || !touched.has(arm.blade)) continue;
      const hit = Chord.Section.trace(arm.blade, path, path.wave ? 18 : 3.69);
      if (!hit) continue;
      const local = arm.blade.worldToLocal(hit.point.clone());
      if (local.y < 0.043 || local.y > arm.blade.geometry.boundingBox.max.y + 0.001) continue;
      if (!best || hit.lateral < best.lateral) best = hit;
    }
    return best;
  }
  function retort(e) {
    unset(e);
    e.countering = true;
    e.phase = "wind";
    e.attackNo++;
    e.counterCount++;
    e.unarmed = false;
    e.glint = false;
    e.hit = false;
    e.stun = 0;
    e.duration = e.timer = e.style.counter;
    e.pattern = e.rank === 1 || e.counterCount % 2 === 0 ? "sweep" : "cleave";
    e.follow = e.rank === 2 ? 1 : 0;
    e.recoil = 0;
    e.lean = 0.196;
  }
  function meet(e, point, wave) {
    const turn = e.turnAside;
    e.read++;
    const broken = pressure(e, wave ? 0.43 : turn ? 0.106 : e.style.wall);
    if (!broken) {
      if (turn) retort(e);
      else {
        e.shiver = 0.138;
        e.phase = "chase";
        e.stun = 0.047;
        e.cool = 0.242;
        e.braced = 0.111;
        e.woundTime = 0;
      }
    }
    return {
      kind: broken ? "break" : turn ? "repel" : "block",
      material: "steel",
      point,
      hard: turn,
      defender: e,
    };
  }
  // A sustained guard arrests the actual blade. Preserve the attacker’s
  // follow-up, unlike a timed deflection, and unwind from the contact angle.
  function deflectIntoGuard(e) {
    if (e.phase !== "strike") return;
    e.impactPhase = THREE.MathUtils.clamp(1 - e.timer / 0.3, 0, 1);
    e.phase = "rebound";
    e.timer = e.recovery = e.follow ? 0.363 : e.countering ? 0.792 : e.rank === 2 ? 0.585 : 0.938;
    e.hit = true;
  }
  function playerDeflect(e) {
    const wasCounter = e.countering;
    unset(e);
    e.read = 0;
    const broken = pressure(e, wasCounter ? 0.72 : 0.58);
    if (!broken) {
      e.stun = 0.42;
      e.recoil = 0.205;
      e.phase = "chase";
      e.cool = 0.56;
      e.shiver = 0.153;
      e.lowGuard = 0.515;
      e.evade = 0;
    }
    return broken;
  }
  return {
    init,
    relax,
    unset,
    pressure,
    armed,
    lead,
    attacks,
    see,
    anticipate,
    guardPose,
    intercept,
    retort,
    meet,
    deflectIntoGuard,
    playerDeflect,
  };
})();
