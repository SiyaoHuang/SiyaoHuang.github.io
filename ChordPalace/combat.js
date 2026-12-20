/* First-person duels. Physics time, arm motion and hit stop intentionally
   have different rates. Only the geometry recorded at contact can split. */
Chord.Battle = (() => {
  "use strict";
  const D = Chord.Duel;
  const { vec, K } = Chord.Atelier;
  const { Stroke, trace, inLocal, boundsSide } = Chord.Section;
  const { abs, min, max, PI, cos, sin, atan2 } = Math;
  const { clamp, lerp } = THREE.MathUtils,
    up = vec(0, 1, 0);
  const ui = (selector) => document.querySelector(selector);

  function create(host) {
    const {
      renderer,
      scene,
      camera,
      canvas,
      player,
      hands,
      velocity,
      unitBounds,
      rooms,
      chime,
      wakeAudio,
      whoosh,
    } = host;
    const lighting = Chord.Light.setup(renderer, scene, camera);
    const physics = Chord.Fracture.physics(scene, lighting, rooms, host.woodMaterial);
    const city = Chord.Architecture.setup(host, physics);
    const debris = Chord.Debris.create(scene);
    const brush = Chord.Brush.setup(scene, lighting);
    const sparks = Chord.Impact.create();
    const sword = Chord.Weapon.create(hands, lighting);
    Object.assign(host.woodMaterial.uniforms, lighting.common);

    const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const enemies = [];
    const lean = new Chord.Motion.Spring(),
      heave = new Chord.Motion.Spring();
    // First-person chest follow. Keep the input axes independent, and
    // leave the projection untouched for free-aim strokes and reduced motion.
    function bodyFollow() {
      if (reduced || focus.active || host.crossing() || swing?.path.focus) {
        lean.step(0, -1, 0);
        heave.step(0, -1, 0);
        return;
      }
      let roll = 0,
        rise = 0;
      if (swing) {
        const t = swing.age + drawDt - swing.hitTime;
        const drive = Chord.Motion.ease((t + 0.105) / 0.227);
        const release = 1 - Chord.Motion.ease((t - 0.084) / 0.167);
        const coil = Chord.Motion.ease((swing.age + drawDt) / 0.112);
        const weight = swing.path.wave ? 1.15 : chain === 3 ? 1.14 : 0.84;
        const side = swing.path.dir.x,
          vertical = swing.path.dir.y;
        const force = swing.rebound ? 0.28 : 1;
        roll = side * weight * (0.032 * coil * (1 - drive) - 0.053 * drive * release * force);
        rise = weight * (0.014 * coil * (1 - drive) - vertical * 0.039 * drive * force * release);
      } else if (guard > 0) {
        roll = -0.016;
        rise = -0.008;
      }
      const bank = lean.step(roll, drawDt, 33),
        shift = heave.step(rise, drawDt, 28);
      if (abs(bank) + abs(shift) < 0.00001) return;
      camera.rotateZ(bank);
      camera.rotateX(shift);
      camera.updateMatrixWorld();
    }
    const duelHud = ui("#duel"),
      adversary = ui("#adversary b"),
      threat = ui("#adversary span");
    const pressureBar = ui("#duel i"),
      guardBar = ui("#strain i");
    function readFight() {
      let rival = null,
        near = 5.05;
      if (started && !towerVisit && !dead) {
        const forward = camera.getWorldDirection(vec());
        for (const e of enemies) {
          const delta = e.head.getWorldPosition(vec()).sub(camera.position);
          const d = delta.length();
          if (d < near && forward.dot(delta) > 0.62 * d) {
            rival = e;
            near = d;
          }
        }
      }
      duelHud.hidden = !rival;
      if (rival) {
        const open = rival.breakTime > 0;
        const incoming = rival.phase === "wind" || rival.phase === "strike";
        const name = rival.name;
        const text = open
          ? "破势"
          : incoming
            ? rival.countering
              ? "反击"
              : rival.pattern === "sweep"
                ? "横扫"
                : "落斩"
            : rival.braced
              ? "架刃"
              : "";
        if (adversary.textContent !== name) adversary.textContent = name;
        if (threat.textContent !== text) threat.textContent = text;
        duelHud.dataset.mode = open ? "broken" : incoming ? "strike" : "";
        pressureBar.style.transform = "scaleX(" + rival.pressure + ")";
      }
      guardBar.parentNode.hidden = balance < 0.02 || dead;
      guardBar.style.transform = "scaleX(" + balance + ")";
      guardBar.parentNode.classList.toggle("strained", balance > 0.68);
    }
    const hearts = ui("#health"),
      lost = ui("#fallen");
    for (let j = 0; j < 8; j++) hearts.append(document.createElement("i"));
    let dead = false,
      started = false,
      held = false,
      pause = false,
      freeze = 0,
      slow = 0,
      shake = 0,
      injury = 0;
    let health = 8,
      grace = 0,
      deflect = 0,
      guard = 0,
      stance = 0,
      chain = 0,
      kills = 0,
      nextSpawn = 0,
      clock = 0,
      retarget = false;
    let swing = null,
      queued = null,
      buffered = false,
      since = 10,
      frameDt = 0,
      drawDt = 0,
      charge = 0,
      notice = "",
      messageTime = 0;
    let lastHit = null,
      depthOfField = 0;
    let challenge = 0,
      round = 0,
      duelIntro = 0,
      clasp = null;
    let balance = 0,
      regroup = 0,
      bindTime = 0,
      broken = 0,
      guardHeld = false,
      guardAge = 0,
      bufferGuard = 0;
    let impactTime = 0,
      impactSide = 0,
      lastFeedback = "",
      revenge = null;
    function arena() {
      // Match the opponent to the player's actual landing, even when
      // approaching a room by foot instead of taking a shortcut.
      const z = player.z;
      if (Math.abs(z + 101) < 7) return { rank: 2, title: "金扇戏台" };
      if (Math.abs(z + 119) < 7 || Math.abs(z + 47) < 7 || Math.abs(z + 72) < 7) return { rank: 1 };
      if (Math.abs(z + 17.05) < 1 && player.x > 1.9) return { quiet: true };
      return { rank: 0, bridge: Math.abs(z - 72) < 1.6 && player.x < -10 };
    }
    function callout(e) {
      if (e.rank !== 2) return;
      status("烬将　·　双刃", 2);
      chime(82.41, 0, 0.19);
      chime(123.47, 0.13, 0.14);
      chime(164.81, 0.43, 0.086);
    }
    function status(text, seconds = 0.9) {
      notice = text;
      messageTime = seconds;
    }
    function unavailable() {
      return dead || pause || document.body.classList.contains("expanded");
    }
    const focus = Chord.Focus.create(camera, canvas, {
      allowed: () => !unavailable(),
      onEnter: () => {
        host.effect("focus");
        held = false;
        buffered = false;
        waveQueue = 0;
        guard = bufferGuard = 0;
        guardHeld = false;
        host.cancelMovement();
      },
      commit: (path) => {
        if (!swing || swing.done) begin(path);
        else queued = path;
      },
    });
    function impact(type, point) {
      const pan = point ? point.clone().applyMatrix4(camera.matrixWorldInverse).normalize().x : 0;
      host.effect(type, pan);
    }
    function spawn(at, rank) {
      const e = Chord.Cast.make(scene, rank, lighting);
      e.root.position.copy(at);
      e.root.rotation.y = atan2(player.x - at.x, player.z - at.z);
      Object.assign(e, {
        age: 0,
        walk: 0,
        leg: 0,
        phase: "chase",
        timer: 0,
        cool: 0.68,
        recoil: 0,
        turn: 1,
        hp: [3, 4, 7][rank],
        stun: 0,
        attackNo: 0,
        flash: 0,
      });
      D.init(e);
      enemies.push(e);
      Chord.Cast.pose(e, clock);
      return e;
    }
    function remove(e) {
      for (const m of e.pieces) if (!m.userData.authored && !m.userData.transferred) m.geometry.dispose();
      Chord.Cast.release(e);
      const index = enemies.indexOf(e);
      if (index >= 0) enemies.splice(index, 1);
    }
    let destination = null;
    function offer(to = null) {
      destination = to;
      ui("#route").hidden = !to;
      if (to) ui("#route b").textContent = to;
    }
    function route() {
      const z = player.z;
      if (Math.abs(z + 47) < 8) return "藤花廊";
      if (Math.abs(z + 119) < 8) return "金扇戏台";
      if (Math.abs(z + 101) < 8) return "五重楼";
      return "月门水庭";
    }
    function clear() {
      for (const item of pending.splice(0)) {
        Chord.Fracture.discardSplit(item.plan.result);
        remove(item.actor);
      }
      offer();
      for (const e of [...enemies]) remove(e);
      physics.reset();
      brush.reset();
      waves.reset();
      sparks.clear();
      waveCool = waveMemory = waveIndex = waveQueue = 0;
      debris.reset();
      focus.end();
      swing = queued = lastHit = null;
      sword.reset();
      lean.step(0, -1, 0);
      heave.step(0, -1, 0);
      buffered = false;
      held = false;
      since = 10;
      charge = 0;
      balance = regroup = bindTime = broken = guardAge = bufferGuard = impactTime = 0;
      revenge = null;
      lastFeedback = "";
      guardHeld = false;
      challenge = 0;
      duelIntro = 0;
      clasp = null;
    }
    function reset() {
      clear();
      city.reset();
      health = 8;
      kills = 0;
      clock = 0;
      round = 0;
      started = dead = pause = false;
      host.resetWait();
      freeze = slow = shake = guard = injury = grace = chain = deflect = messageTime = stance = 0;
      lost.hidden = true;
      retarget = true;
      nextSpawn = 0;
      ui("#hud").hidden = false;
      ui("#hint").style.opacity = 1;
    }
    let towerVisit = false;
    function relocate() {
      clear();
      guard = deflect = shake = freeze = slow = stance = injury = messageTime = 0;
      retarget = true;
      nextSpawn = 0;
      towerVisit = false;
    }
    function survey() {
      towerVisit = true;
      retarget = false;
      nextSpawn = 8;
      status(matchMedia("(pointer:coarse)").matches ? "点「潮」斩楼" : "V 断潮　·　再按追切", 4);
    }
    const ray = new THREE.Ray(),
      tmpP = vec();
    function floorBelow(pos) {
      const start = pos.clone().addScaledVector(up, 0.46),
        inv = new THREE.Matrix4(),
        point = vec();
      let best = city.raycast(start, vec(0, -1, 0), 1.81);
      for (const room of rooms.values()) {
        if (room.g.position.distanceToSquared(pos) > 22 * 22) continue;
        inv.copy(room.g.matrixWorld).invert();
        const a = start.clone().applyMatrix4(inv),
          b = vec(0, -1, 0).transformDirection(inv);
        for (const part of room.list) {
          if (part.plant || part.gone || part.lantern) continue;
          ray.set(a, b).applyMatrix4(part.inv);
          if (ray.intersectBox(unitBounds, point))
            best = min(best, point.applyMatrix4(part.matrix).distanceTo(a));
        }
      }
      return best < 1.8 ? start.y - best : null;
    }
    function blocked(dest, origin = camera.position) {
      const delta = dest.clone().sub(origin),
        range = delta.length();
      delta.normalize();
      const inv = new THREE.Matrix4();
      if (city.raycast(origin, delta, range) < range - 0.035) return true;
      for (const room of rooms.values()) {
        if (room.g.position.distanceToSquared(player) > (range + 19) ** 2) continue;
        inv.copy(room.g.matrixWorld).invert();
        const p = origin.clone().applyMatrix4(inv),
          v = delta.clone().transformDirection(inv);
        for (const obj of room.list) {
          if (obj.gone || obj.plant) continue;
          ray.set(p, v).applyMatrix4(obj.inv);
          if (
            ray.intersectBox(unitBounds, tmpP) &&
            tmpP.applyMatrix4(obj.matrix).distanceTo(p) < range - 0.035
          )
            return true;
        }
      }
      return false;
    }
    function spawnAhead(distance, rank) {
      const along = vec(0, 0, -1).applyAxisAngle(up, host.yaw());
      const pos = player.clone().addScaledVector(along, distance);
      pos.y -= host.eyeHeight;
      if (abs(player.z - 72) < 1.5 && player.x <= -10 && player.x > -98) {
        pos.z = 72;
        pos.x = player.x + (along.x > 0.3 ? distance : -distance);
      } else if (abs(player.x) < 4 && abs(along.x) < 0.44) {
        pos.x = 0;
        pos.z = player.z + (along.z > 0.2 ? distance : -distance);
      }
      const floor = floorBelow(pos);
      if (floor === null) return false;
      pos.y = floor;
      if (enemies.some((e) => e.root.position.distanceToSquared(pos) < 1.21)) return false;
      const e = spawn(pos, rank);
      return e;
    }
    function summon() {
      const room = arena(),
        boss = challenge >= 2;
      if (room.quiet || enemies.some((e) => e.rank === 2)) return;
      // Clear the pair on the bridge. One drum beat, then a single
      // elite dropping onto the causeway. The player stays in control.
      if (boss) {
        if (enemies.length) return;
        const next = spawnAhead(room.bridge ? 5.8 : 3.9, 2);
        nextSpawn = 1.2;
        if (!next) return;
        callout(next);
        next.cool = 0.24;
        next.landing = next.root.position.clone();
        next.from = next.landing.clone();
        next.landing.lerp(player, 0.43);
        next.landing.y = next.from.y;
        const ground = floorBelow(next.landing);
        if (ground === null || abs(ground - next.from.y) > 0.49) next.landing.copy(next.from);
        else next.landing.y = ground;
        next.phase = "descend";
        next.timer = 0.94;
        duelIntro = 1.49;
        if (room.bridge) host.strum();
        return;
      }
      if (enemies.length >= 2 - challenge) return;
      const rank = (challenge + enemies.length + round + (room.rank === 1 ? 1 : 0)) % 2;
      const range = room.bridge ? 8.4 + Math.random() * 2.5 : enemies.length ? 6.1 : 4.9;
      if (!spawnAhead(range, rank) && !enemies.length) spawnAhead(3.2, rank);
      nextSpawn = 1.34;
    }
    let response = 0.174;
    function jolt(name, dir, time = 0.174) {
      response = time;
      impactTime = time;
      impactSide = dir;
      lastFeedback = name;
    }
    function feedback(result, path) {
      const { point, kind } = result,
        parried = kind === "repel",
        cracked = kind === "break";
      const dir = path.dir.x > 0 ? 1 : -1;
      jolt(kind, dir, parried ? 0.304 : cracked ? 0.244 : 0.151);
      sparks.show(point, kind, dir);
      brush.gleam(point, cracked, parried || cracked ? 0.86 : 0.45);
      brush.burst(point, path.axis, parried ? 78 : cracked ? 98 : 23, "steel", parried ? 0.945 : 0.58);
      impact(cracked ? "break" : parried ? "repel" : "guard", point);
      freeze = parried ? 0.064 : cracked ? 0.078 : 0.036;
      shake = parried ? 0.127 : 0.069;
      if (parried) {
        status("刀被弹开　·　迎击", 0.61);
        bindTime = 0.541;
        buffered = false;
        deflect = 0;
        revenge = null;
        balance = min(1, balance + 0.175);
        regroup = 1.44;
      } else if (cracked) {
        status("破势　·　追斩", 1.07);
        bindTime = 0;
        slow = 0.206;
      } else status("架刀", 0.35);
    }
    function takeHit(e, touch, vertex, guardPose) {
      if (dead || grace > 0 || host.dashTime() > 0.65) return;
      const facing = guard > 0 && cos(e.root.rotation.y - host.yaw()) > 0.18;
      if (facing) {
        const point = touch || camera.getWorldDirection(vec()).multiplyScalar(0.82).add(camera.position);
        clasp = {
          point: point.clone(),
          vertex,
          guardPose,
          time: 0.194,
          side: e.turn,
          kind: "guard",
          blend: guardAge > 0.112 ? 0.043 : 0.074,
          joined: false,
        };
        // Compensate for keyboard sampling at the last rendered frame,
        // capped at half a 30 Hz frame even if rendering briefly stalls.
        if (guardAge <= 0.259 + 0.5 * min(drawDt, 1 / 30) && broken <= 0) {
          const buckled = D.playerDeflect(e);
          deflect = buckled ? 1.32 : 0.79;
          revenge = e;
          freeze = buckled ? 0.081 : 0.064;
          slow = buckled ? 0.325 : 0.122;
          shake = 0.088;
          guard = 0.24;
          stance = 0;
          grace = 0.243;
          balance = max(0, balance - 0.32);
          regroup = 0;
          bindTime = 0;
          clasp.kind = buckled ? "break" : "deflect";
          freeze = max(freeze, clasp.blend);
          if (buckled) status("破势　·　追斩", 1.21);
          return;
        }
        balance = min(1, balance + (e.rank === 2 ? 0.434 : 0.327));
        regroup = 1.45;
        if (balance < 0.999) {
          D.deflectIntoGuard(e);
          freeze = 0.044;
          shake = 0.067;
          guard = 0.158;
          grace = 0.218;
          freeze = max(freeze, clasp.blend);
          status("格挡", 0.39);
          return;
        }
        guardHeld = false;
        guard = 0;
        clasp = null;
        broken = 0.827;
        balance = 1;
        status("失衡", 0.84);
        impact("break", point);
        health--;
      } else {
        health -= e.rank === 2 ? 3 : 2;
        impact("injury", touch);
        balance = max(0.05, balance * 0.68);
      }
      jolt("injury", e.attackNo % 2 ? 1 : -1, 0.252);
      swing = null;
      guard = bufferGuard = 0;
      bindTime = 0.2;
      buffered = false;
      injury = 0.68;
      grace = 0.88;
      shake = 0.21;
      freeze = 0.047;
      if (health <= 0) {
        health = 0;
        dead = true;
        held = false;
        host.cancelMovement();
        focus.end();
        document.exitPointerLock?.();
        ui("#hud").hidden = false;
        lost.hidden = false;
        ui("#fallen small").textContent = "斩敌　" + kills + "　·　" + ui("#place").textContent;
      }
    }
    function think(e, dt, poseTime = clock, elapsed = dt) {
      const pos = e.root.position,
        dx = player.x - pos.x,
        dz = player.z - pos.z,
        d = Math.hypot(dx, dz);
      D.relax(e, dt);
      e.age += dt;
      e.timer -= dt;
      e.cool -= dt;
      e.recoil = max(0, e.recoil - dt);
      e.stun = max(0, e.stun - dt);
      const desired = atan2(dx, dz),
        change = desired - e.root.rotation.y;
      e.aimYaw = atan2(sin(change), cos(change)) * 0.63;
      e.aimPitch = atan2(pos.y + 1.62 * e.root.scale.x - player.y, max(0.34, d));
      if (e.rank !== 2) {
        // The observer, the moving forte and the actor root are sampled in
        // one space. Looking at the wrist must not disturb the cut plane.
        const inverse = e.root.quaternion.clone().invert();
        const local = (p) => p.sub(pos).applyQuaternion(inverse).divideScalar(e.root.scale.x);
        const blade = Chord.Weapon.edge(0.37)
          .applyQuaternion(sword.sword.quaternion)
          .add(sword.sword.position)
          .multiplyScalar(hands.scale.x)
          .applyMatrix4(camera.matrixWorld);
        e.attention = {
          body: local(player.clone()),
          blade: local(blade),
          read:
            d < 4.32 && e.phase !== "strike" && (e.braced || (swing && !swing.done) || guard > 0) ? 0.73 : 0,
        };
      }
      const hasLegInjury = e.legsList.some((leg) => leg.lost);
      const reach = Math.max(...e.armList.map(Chord.Cast.lengthOf));
      const rush = reach < 0.52;
      const gap = (rush ? 1.12 : 1.12 + 0.99 * reach) * e.root.scale.x;
      let speed = 0;
      if (e.phase === "descend") {
        const u = clamp(1 - e.timer / 0.94, 0, 1);
        pos.lerpVectors(e.from, e.landing, 1 - (1 - u) ** 2);
        pos.y += (u < 0.82 ? 1 - (u / 0.82) ** 2 : 0) * 2.54;
        e.altitude = sin(PI * min(1, u / 0.82));
        e.crouch = u > 0.77 ? sin((PI * (u - 0.77)) / 0.23) : 0;
        e.root.rotation.y += atan2(sin(change), cos(change)) * min(1, dt * 9);
        if (u >= 0.82 && !e.landed) {
          e.landed = true;
          brush.burst(pos.clone().addScaledVector(up, 0.16), vec(0, 0, 1), 88, "wood", 0.83);
          shake = 0.074;
          impact("landing", pos);
        }
        Chord.Cast.pose(e, clock);
        if (e.timer <= 0) {
          e.phase = "chase";
          e.cool = 0.18;
          e.altitude = e.crouch = 0;
        }
        return;
      }
      if (!e.stun && e.phase === "chase") {
        e.root.rotation.y += atan2(sin(change), cos(change)) * min(1, dt * 10);
        // The rear fighter must yield to the nearest one, not push an
        // attacking swordsman through the player or strike through its back.
        const lane = enemies.find((other) => {
          if (other === e || other.phase === "descend") return false;
          const p = other.root.position;
          const x = player.x - p.x,
            z = player.z - p.z,
            r = Math.hypot(x, z);
          return r < d - 0.009 && x * dx + z * dz > 0.72 * r * d;
        });
        const approach = lane
          ? Math.max(gap, 1.38 + Math.hypot(player.x - lane.root.position.x, player.z - lane.root.position.z))
          : gap;
        if (d > approach) speed = min(5.2, (d - approach) * 3 + 0.3) * (e.rank === 1 ? 1.29 : 1);
        if (
          !lane &&
          reach >= 0 &&
          d < gap + 0.345 &&
          e.cool <= 0 &&
          abs(pos.y + host.eyeHeight - player.y) < 1.35
        ) {
          e.phase = "wind";
          e.countering = false;
          e.glint = false;
          e.timer = e.duration = [0.8, 0.54, 0.79][e.rank];
          e.attackNo++;
          e.pattern = (e.attackNo + e.rank) % 2 === 0 ? "sweep" : "cleave";
          e.unarmed = rush;
          if (e.rank === 2 && e.attackNo % 2 === 0) e.timer = e.duration = 0.408;
          chime(e.rank === 2 ? 110 : 185, 0, 0.11);
        }
      } else if (e.phase === "wind" && !e.stun) {
        if (e.timer > 0.31) e.root.rotation.y += atan2(sin(change), cos(change)) * min(1, dt * 4);
        if (e.timer <= 0.25 && !e.glint) {
          e.glint = true;
          for (const arm of e.armList) {
            if (!D.attacks(e, arm)) continue;
            const edge = Chord.Cast.attackEdge(arm);
            if (edge) {
              const glint = edge.a.lerp(edge.b, 0.63);
              brush.gleam(glint, e.rank === 1, 1.25);
              brush.burst(glint, up, 16, "steel", 0.49);
            }
          }
          chime(777, 0, 0.1);
        }
        if (e.timer <= 0) {
          e.phase = "strike";
          e.timer += 0.3;
          e.hit = false;
          whoosh();
          const contactGap = (rush ? 0.88 : (e.rank === 2 ? 0.52 : 0.768) + reach) * e.root.scale.x;
          e.lunge = clamp(d - contactGap, 0, e.rank === 2 ? 1.06 : 0.768);
          e.planted = 0;
          for (const arm of e.armList) arm.before = null;
        }
      } else if (e.phase === "strike") {
        if (e.timer <= 0) {
          e.phase = "recover";
          e.timer = e.recovery = e.follow
            ? 0.147
            : e.countering
              ? 0.685
              : e.rank === 2 && e.attackNo % 2
                ? 0.29
                : 0.83;
        }
      } else if ((e.phase === "recover" || e.phase === "rebound") && e.timer <= 0) {
        if (e.follow && D.armed(e)) {
          e.follow = 0;
          e.phase = "wind";
          e.timer = e.duration = 0.348;
          e.pattern = e.pattern === "sweep" ? "cleave" : "sweep";
          e.glint = false;
          e.attackNo++;
          e.countering = true;
        } else {
          e.phase = "chase";
          e.countering = false;
          e.cool = e.rank === 2 ? 0.02 : 0.25;
        }
      }
      if (e.phase === "strike") {
        const push = Chord.Motion.ease((0.3 - e.timer) / 0.17);
        speed = (e.lunge * (push - e.planted)) / dt;
        e.planted = push;
      }
      if (e.evade > 0 && !hasLegInjury) {
        e.evade = Math.max(0, e.evade - dt);
        const side = e.root.position.z > player.z ? -1 : 1;
        const gap = 3.62 * Math.sin((e.evade / 0.31) * PI) * dt * side;
        pos.x += gap * cos(desired);
        pos.z -= gap * sin(desired);
        speed -= 1.19;
      }
      if (hasLegInjury) speed *= 0.53;
      if (e.rank === 1 && e.phase === "chase" && d > 3.1 && !e.stun && !hasLegInjury) {
        // Frost guard steps across the line as it closes the last four metres.
        const across = sin(e.age * 4.24) * 1.94 * dt;
        pos.x += across * cos(desired);
        pos.z -= across * sin(desired);
      }
      if (!rush && (e.phase === "recover" || e.phase === "rebound") && d < gap - 0.24)
        speed = -0.86 * sin(PI * clamp(e.timer / e.recovery, 0, 1));
      const step = dt * (speed - (1.68 * e.recoil) / 0.36),
        angle = e.root.rotation.y;
      pos.x += step * sin(angle);
      pos.z += step * cos(angle);
      if (d < 1.17 && d > 0.0001) {
        pos.x -= (dx / d) * (1.17 - d);
        pos.z -= (dz / d) * (1.17 - d);
      }
      for (const other of enemies) {
        if (e === other) continue;
        const v = pos.clone().sub(other.root.position);
        v.y = 0;
        if (v.lengthSq() < 1.8 && dx * v.x + dz * v.z <= 0) pos.addScaledVector(v.normalize(), dt * 2.7);
      }
      if (pos.x < -10 && pos.x > -99 && abs(pos.z - 72) < 2.4) pos.z = clamp(pos.z, 71.4, 72.6);
      e.probe = (e.probe || 0) - dt;
      if (e.probe <= 0) {
        e.probe = 0.08;
        e.ground = floorBelow(pos) ?? -Infinity;
      }
      if (e.ground < pos.y - 0.06) {
        e.fall = (e.fall || 0) + dt * 22;
        pos.y = max(e.ground, pos.y - e.fall * dt);
        if (pos.y < player.y - 12) {
          remove(e);
          return;
        }
      } else {
        e.fall = 0;
        pos.y = lerp(pos.y, e.ground, min(1, dt * 16));
      }
      // Attack footwork has its own support phase. Do not fast-forward
      // a walking animation over the lunge.
      const walking = e.phase === "chase" || e.phase === "recover" || e.phase === "rebound";
      if (walking) e.walk += step * 4.4;
      e.leg = lerp(e.leg, walking ? min(1, abs(speed) * 0.5) : 0, 1 - Math.exp(-dt * 12));
      Chord.Cast.pose(e, poseTime);
      if (e.phase === "strike") {
        e.root.updateMatrixWorld(true);
        for (const arm of e.armList) {
          if (!D.attacks(e, arm)) continue;
          const edge = Chord.Cast.attackEdge(arm);
          const facing = guard > 0 && cos(e.root.rotation.y - host.yaw()) > 0.18;
          const hit = !e.hit && Chord.Cast.contactOf(arm.before, edge, player, host.eyeHeight, facing);
          brush.afterImage(arm, edge, e.rank, elapsed);
          arm.before = edge;
          if (hit && !blocked(edge.a)) {
            // A broad guard volume only decides whether the player can
            // intercept the strike. Meet the remaining blade itself.
            e.hit = true;
            const meeting = facing ? sword.intercept(edge, camera, arm) : null;
            takeHit(e, meeting?.point ?? hit, meeting?.vertex, meeting?.guardPose);
            if (e.phase !== "strike") break;
          }
        }
      }
      e.flash = max(0, e.flash - dt);
      for (const node of e.pieces) {
        const uniforms = node.material.uniforms;
        uniforms.expression.value = e.material.uniforms.expression.value;
        uniforms.flash.value = e.flash;
        uniforms.accent.value = e.phase === "wind" && e.glint ? 1 : e.rank === 1 ? 0.52 : 0;
        if (node.material !== e.material) uniforms.scarDecay.value.multiplyScalar(Math.exp(-dt * 4.75));
      }
    }
    // Use the existing contact pause to process the rest of an animated
    // rig in small batches. The first real cap confirms a valid cut.
    const pending = [];
    function resolveCuts(milliseconds) {
      const until = performance.now() + milliseconds;
      while (pending.length) {
        const { actor, path, plan } = pending[0];
        if (!plan.ready) plan.next();
        else {
          const { events, sides } = plan.result;
          Chord.Fracture.disposeOriginal(events);
          for (let k = 0; k < 2; k++) physics.releaseRig(sides[k], path, k ? 1 : -1);
          remove(actor);
          pending.shift();
        }
        if (performance.now() >= until) return;
      }
    }
    function openCut(e, path, kill, touched) {
      if (kill) {
        const plan = Chord.Fracture.preparePartition(e.root, path, false, touched);
        while (!plan.result.sectionArea && !plan.ready) plan.next();
        if (!plan.result.sectionArea) {
          Chord.Fracture.discardSplit(plan.result);
          return null;
        }
        pending.push({ actor: e, plan, path });
        enemies.splice(enemies.indexOf(e), 1);
        freeze = Math.max(freeze, 0.061);
        kills++;
        // Do not keep offering a finishing input on an actor just removed.
        if (revenge === e || e.breakTime > 0) messageTime = 0;
        nextSpawn = max(nextSpawn, 0.82);
        if (e.rank === 2) {
          round++;
          challenge = 0;
          health = min(8, health + 3);
          nextSpawn = 8.0;
          offer(route());
          duelIntro = 0;
          status("烬将已斩　·　回气", 2.7);
          chime(293.66, 0.26, 0.08);
          chime(440, 0.48, 0.07);
          chime(587.32, 0.69, 0.06);
        } else challenge++;
        return plan.result;
      } else {
        const cut = Chord.Fracture.detach(e, path, touched);
        if (!cut) return null;
        for (let k = 0; k < 2; k++)
          if (cut.sides[k].length) physics.releaseRig(cut.sides[k], path, k ? 1 : -1);
        D.unset(e);
        e.lowGuard = 0.722;
        e.stun = 0.64;
        e.recoil = 0.36;
        e.phase = "chase";
        e.cool = 0.77;
        e.altitude = e.crouch = 0;
        return cut;
      }
    }
    function markWound(e, path, touched) {
      for (const node of touched) {
        if (!node.visible) continue;
        const plane = inLocal(node, path.plane);
        if (boundsSide(node.geometry, plane)) continue;
        if (node.material === e.material) node.material = lighting.material();
        const { scar, scarDecay } = node.material.uniforms;
        const n = plane.normal,
          k = node.userData.scarSlot || 0;
        scar.value[k].set(n.x, n.y, n.z, plane.constant);
        scarDecay.value.setComponent(k, 1);
        node.userData.scarSlot = (k + 1) % 3;
      }
    }
    function damage(e, path, point, touched, mesh) {
      const binding = D.intercept(e, path, touched);
      if (binding) return D.meet(e, binding.point, !!path.wave);
      const opening = deflect > 0 && revenge === e;
      const heavy =
        (opening && e.rank === 0) || (host.dashTime() > 0.51 && !e.braced) || (path.wave && e.rank !== 2);
      const signed = (p) => path.plane.distanceToPoint(p);
      const head = signed(e.head.getWorldPosition(vec()));
      const shoulders = signed(e.chest.getWorldPosition(vec()));
      const waist = signed(e.hips.getWorldPosition(vec()));
      const feet = e.legsList.map(({ calf }) => signed(vec(0, -0.456, 0.042).applyMatrix4(calf.matrixWorld)));
      const bodyHit = Array.from(touched).some((m) => /^(haori|sash|mask|sight)-/.test(m.name));
      const bothLegs = feet.every(
        (d, i) =>
          e.legsList[i].lost ||
          (d * waist < 0 && (touched.has(e.legsList[i].upper) || touched.has(e.legsList[i].lower))),
      );
      const vital =
        bothLegs ||
        (bodyHit &&
          (Math.abs(head) < 0.145 * e.root.scale.x ||
            Math.abs(waist) < 0.208 * e.root.scale.x ||
            Math.abs(shoulders) < 0.229 * e.root.scale.x ||
            head * waist < 0));
      const crush = vital && (path.focus || heavy || e.breakTime > 0 || e.hp <= (chain === 3 ? 2 : 1));
      const cut = (crush || path.focus || (path.wave && !vital)) && openCut(e, path, crush, touched);
      if (cut && crush && revenge === e) {
        revenge = null;
        deflect = 0;
      }
      if (!cut) {
        if (vital) e.hp -= chain === 3 || opening || path.wave ? 2 : 1;
        e.turn = chain === 2 ? 1 : -1;
        Chord.Performance.hit(e, mesh, point, path.axis);
        e.read++;
        e.woundTime = 0.31;
        // Ordinary hits cannot perpetually interrupt the heavy's step.
        // A severed limb, a parry or the string pulse can break its timing.
        if (e.rank === 2) {
          e.recoil = Math.max(0.051, e.recoil);
          e.cool = Math.min(e.cool, 0.08);
        } else {
          e.recoil = 0.36;
          e.phase = "chase";
          e.stun = 0.235;
          e.cool = 0.382;
          if (e.rank === 1 && e.hp === 3) {
            e.evade = 0.31;
            e.cool = 0.22;
          }
        }
        const buckled = D.pressure(e, vital ? 0.325 : 0.099);
        if (buckled) status("破势　·　追斩", 1.01);
        markWound(e, path, touched);
        e.flash = 0.154;
      }
      return {
        kind: cut ? (crush ? "sever" : "detach") : "wound",
        point,
        material: vital || cut?.arm || cut?.leg ? "ichor" : "steel",
        hard: !!cut,
        effect: cut?.arm ? "断腕" : cut?.leg ? "失衡" : cut?.blade ? "断刃" : "破甲",
      };
    }
    let waveCool = 0,
      waveMemory = 0,
      waveIndex = 0,
      waveQueue = 0;
    function distantStrike(hit, path, kind, wood, chunk = null, count = 0) {
      if (chunk) debris.burst(chunk, path);
      const scale = min(5.6, max(0.5, hit.depth * 0.104));
      brush.burst(hit.point, path.axis, wood ? 94 : 46, wood ? "wood" : "steel", scale);
      brush.gleam(hit.point, path.phase !== 1, scale * 1.85);
      impact(wood ? (count > 50 || hit.depth > 15 ? "tower" : "wood") : "steel", hit.point);
      if (wood) {
        shake = max(shake, 0.076);
        waveCool = 0;
        slow = max(slow, 0.294);
      }
      lastHit = { kind, point: hit.point, count };
    }
    const waves = Chord.Wave.create(scene, city, physics, enemies, {
      texture: brush.texture,
      actor(e, hit, path, touched) {
        if (blocked(hit.point, path.eye)) return;
        const result = damage(e, path, hit.point, touched, hit.mesh);
        if (result.defender) {
          feedback(result, path);
          lastHit = result;
          return true;
        }
        const clang = result.material === "steel";
        brush.burst(hit.point, path.axis, 83, result.material, min(2.2, max(1, hit.depth * 0.31)));
        brush.gleam(hit.point, true, 0.87);
        if (result.hard) slow = max(slow, 0.21);
        shake = max(shake, 0.079);
        impact(clang ? "steel" : result.hard ? "finish" : "strike", hit.point);
        lastHit = result;
      },
      fragment(hit, path, chunk, pair) {
        distantStrike(hit, path, "recut", chunk.wood, chunk.wood ? pair[0] : null);
      },
      building(hit, path, part) {
        if (towerVisit && part.kind === "bellTower") offer("万灯渊");
        distantStrike(hit, path, "timber", true, part.chunk, part.count);
        if (part.count > 10) status("楼阁断开", 0.78);
      },
    });
    function wave() {
      if (unavailable() || host.crossing() || focus.drawing) return;
      if (broken > 0 || bindTime > 0) return;
      if (waveCool > 0 || (swing && !swing.done)) {
        waveQueue = max(waveQueue, waveCool + 0.12, 0.29);
        return;
      }
      if (focus.active) focus.end();
      const phase = waveMemory > 0 ? (waveIndex + 1) % 3 : 0;
      waveIndex = phase;
      waveCool = 0.72;
      waveMemory = 2.12;
      waveQueue = 0;
      queued = null;
      const path = Chord.Wave.line(camera, innerWidth, innerHeight, phase);
      begin(path);
      host.effect("breath", 0, 0.9);
    }
    const freeReach = 64;
    function contact(attack) {
      if (attack.path.wave) {
        const path = attack.path;
        waves.launch(path);
        lastHit = null;
        shake = max(shake, 0.04);
        const p = path.eye.clone().addScaledVector(path.aim, 1.38);
        brush.burst(p, path.axis, 58, path.phase === 1 ? "steel" : "water", 0.52);
        return;
      }
      const path = attack.path,
        range = path.focus ? freeReach : host.dashTime() > 0.52 ? 3.66 : 2.83;
      const hits = [];
      for (const e of enemies) {
        if (e.root.position.distanceTo(path.eye) > min(18, range) + 3) continue;
        const touched = new Set();
        const hit = trace(e.root, path, min(18, range), undefined, touched);
        if (hit && !blocked(hit.point)) hits.push({ ...hit, actor: e, touched });
      }
      for (const chunk of physics.pieces) {
        if (chunk.root.position.distanceTo(path.eye) > range + chunk.extent) continue;
        const hit = trace(chunk.root, path, range);
        if (hit && !blocked(hit.point)) hits.push({ ...hit, chunk });
      }
      const architecture = attack.building === undefined ? city.pick(path, range) : attack.building;
      if (architecture) hits.push(architecture);
      // Choose the object under the middle of a drag. Additional targets
      // on the same exposed line may be severed in a single release.
      const cost = (h) => h.depth + (h.lateral / innerHeight) * (path.focus ? 84 : 2);
      hits.sort((a, b) => cost(a) - cost(b));
      let primary = null;
      for (const hit of hits) {
        if (primary && (!path.focus || hit.wood || hit.depth > hits[0].depth + 2.45)) break;
        let result;
        if (hit.wood) {
          const part = city.cut(hit, path, attack.plan);
          if (!part) continue;
          debris.burst(part.chunk, path);
          result = {
            kind: "timber",
            point: hit.point,
            area: part.area,
            count: part.count,
            material: "wood",
            hard: part.area > 0.5,
          };
          if (towerVisit && part.kind === "bellTower") offer("万灯渊");
          if (path.focus) status(part.count > 8 ? "楼阁断开" : "木构断开", 0.72);
        } else if (hit.chunk) {
          const halves = physics.recut(hit.chunk, path);
          if (!halves) continue;
          if (hit.chunk.wood) debris.burst(halves[0], path);
          result = {
            kind: "recut",
            point: hit.point,
            material: hit.chunk.wood ? "wood" : "ichor",
            hard: true,
          };
        } else {
          result = damage(hit.actor, path, hit.point, hit.touched, hit.mesh);
          if (result.kind === "detach") status(result.effect, 0.81);
        }
        if (!primary) primary = result;
        else brush.burst(hit.point, path.axis, 34, result.material);
        if (hit.wood) break;
      }
      if (primary) {
        if (primary.defender) {
          feedback(primary, path);
          attack.rebound = primary.kind;
          attack.bound = primary.point;
          if (attack.track) {
            attack.track.stopped = true;
            attack.track.anchor = primary.point.clone();
            attack.track.age = 0;
          }
          attack.recovery = attack.hitTime + (primary.kind === "repel" ? 0.249 : 0.176);
          lastHit = primary;
          return;
        }
        brush.contact(attack.track, primary.point, path.normal, primary.material, primary.hard);
        jolt(primary.kind, path.dir.x > 0 ? 1 : -1, primary.hard ? 0.222 : 0.148);
        sparks.show(primary.point, primary.kind, impactSide);
        freeze = primary.hard ? 0.061 : 0.034;
        slow = primary.hard ? 0.315 : 0.052;
        shake = primary.hard ? 0.106 : 0.044;
        const sound =
          primary.material === "wood"
            ? primary.count > 50 || primary.point.distanceTo(path.eye) > 12
              ? "tower"
              : "wood"
            : primary.material === "steel"
              ? "steel"
              : primary.hard
                ? "finish"
                : "strike";
        impact(sound, primary.point);
        lastHit = primary;
      } else lastHit = null;
    }
    function regularStroke(step = chain, riposte = false) {
      let x = innerWidth / 2,
        y = innerHeight / 2;
      // A broken opponent sinks below the crosshair. A deliberate
      // riposte follows their *current* collar if it is in front of us.
      // Rebuild the visible blade trajectory first. The hit still needs
      // an actual intersection, on this exact same plane.
      const opening = enemies.find((e) => e.breakTime > 0 || (e === revenge && deflect > 0));
      if (opening && opening.root.position.distanceTo(camera.position) < 3.77 && !focus.active) {
        opening.root.updateMatrixWorld(true);
        const target = vec(0, 0.3, 0.026).applyMatrix4(opening.chest.matrixWorld);
        const ndc = target.project(camera);
        if (Math.abs(ndc.x) < 0.37 && Math.abs(ndc.y) < 0.796 && ndc.z < 1 && ndc.z > 0) {
          x *= 1 + ndc.x;
          y *= 1 - ndc.y;
        }
      }
      const a = riposte ? PI - 0.64 : step === 1 ? Math.PI - 0.51 : step === 2 ? 0.69 : Math.PI + 0.036;
      const dx = cos(a) * innerHeight * 0.31,
        dy = sin(a) * innerHeight * 0.31;
      const path = new Stroke(
        camera,
        innerWidth,
        innerHeight,
        { x: x - dx, y: y - dy },
        { x: x + dx, y: y + dy },
      );
      path.riposte = riposte;
      return path;
    }
    function begin(path = null) {
      if (unavailable() || broken > 0 || bindTime > 0 || (swing && !swing.done)) return;
      if (clasp && !clasp.joined) {
        if (path) queued = path;
        else buffered = true;
        return;
      }
      wakeAudio();
      const fromGuard =
        guard > 0 || !!clasp || (!swing && sword.state.action === "guard" && sword.state.support > 0.52);
      started = true;
      guard = 0;
      guardHeld = false;
      bufferGuard = 0;
      buffered = false;
      chain = since > 0.86 || fromGuard ? 1 : (chain % 3) + 1;
      since = 0;
      // The return cut begins on the same side of the guard. Commit
      // this choice once; a vanishing timing window must never flip the wrist.
      const riposte = !path && (fromGuard || (deflect > 0 && !!revenge));
      const precise = !!path?.focus;
      const stroke = path || regularStroke(chain, riposte);
      const tempo = precise
        ? 0.165
        : path?.wave
          ? 0.202
          : riposte
            ? 0.158
            : chain === 3
              ? 0.194
              : chain === 2
                ? 0.188
                : 0.176;
      const hitTime = max(tempo, sword.entryTime(stroke));
      const recovery = hitTime + (precise ? 0.169 : chain === 3 ? 0.239 : 0.191);
      swing = {
        path: stroke,
        riposte,
        age: 0,
        hitTime,
        track: null,
        done: false,
        fire: path?.wave ? path.phase === 1 : chain === 3 || deflect > 0 || host.dashTime() > 0.51,
        recovery,
      };
      for (const e of enemies) D.anticipate(e, swing);
      host.effect("raise", clamp(-stroke.dir.x * 0.35, -0.35, 0.35), 0.63);
    }
    function hold(value) {
      held = value;
      if (value && !focus.active && !guardHeld) {
        if (!swing || swing.age > swing.recovery - 0.087) begin();
        else if (swing.age > 0.06) buffered = true;
      }
    }
    function dash() {
      if (host.dashTime() > 0 || unavailable() || focus.drawing || broken > 0) return;
      started = true;
      host.triggerDash();
      grace = max(grace, 0.26);
      host.effect("breath");
      whoosh();
    }
    function parry(held = true) {
      if (unavailable() || focus.active || broken > 0) return;
      waveQueue = 0;
      guardHeld = held;
      if (stance > 0 && guard > 0) return;
      if (swing && !swing.done && swing.age > swing.hitTime - 0.104) {
        bufferGuard = 0.217;
        return;
      }
      guard = 0.485;
      guardAge = 0;
      bufferGuard = 0;
      stance = 0.288;
      buffered = false;
      started = true;
      if (swing && !swing.done) {
        // A cancelled preparation has no active cut, even if the opponent
        // already noticed the windup. Let their short guard settle naturally.
        for (const e of enemies) if (e.expected === swing) e.braced = min(e.braced, 0.108);
        since = 10;
      }
      swing = null;
      host.effect("raise", -0.18);
    }
    function unguard() {
      guardHeld = false;
    }
    function pulse() {
      started = true;
      for (const e of enemies) {
        if (e.phase === "descend" || e.root.position.distanceTo(player) > 10) continue;
        D.unset(e);
        e.lowGuard = 1.13;
        e.stun = 0.97;
        e.recoil = 0.36;
        e.phase = "chase";
        e.cool = 1.15;
        brush.burst(e.root.position.clone().addScaledVector(up, 1.42), up, 44, "water");
      }
    }
    // Freeze on a deliberate drag. Arm time is independent of world time,
    // so the next swipe is immediate even while fragments hang in the air.
    function timeStep(seconds) {
      let dt = unavailable() || host.crossing() ? 0 : seconds;
      frameDt = dt;
      sparks.advance(dt);
      focus.update(dt, swing && swing.age < swing.recovery * 0.71);
      if (freeze > 0 || pending.length) {
        if (dt > 0 && pending.length) resolveCuts(Math.max(5.9, Math.min(12, dt * 430)));
        const spent = min(freeze, dt);
        freeze -= spent;
        dt -= spent;
        if (pending.length || dt <= 0) {
          drawDt = 0;
          return 0;
        }
      }
      drawDt = dt;
      if (focus.drawing || (swing?.path.focus && !swing.done)) return 0;
      slow = max(0, slow - dt);
      return dt * (focus.active ? 0.115 : slow > 0 ? 0.31 : 1);
    }
    function update(dt) {
      const falling = dt > 0 && focus.active ? dt * 1.84 : dt;
      city.update(dt);
      physics.update(falling);
      debris.update(falling);
      if (retarget && host.grounded() && (dt > 0 || host.crossing())) {
        const room = arena();
        if (!room.quiet) {
          const first = spawnAhead(room.rank === 2 ? 3.29 : 2.59, room.rank);
          if (first && started) callout(first);
          if (room.bridge) spawnAhead(9.76, 1);
        }
        retarget = false;
      }
      if (dt > 0) {
        if (towerVisit && Math.hypot(player.x + 50.8, player.z - 72) > 2.6) {
          towerVisit = false;
          nextSpawn = 1;
        }
        if (!host.waiting()) started = true;
        clock += dt;
        if (started) {
          nextSpawn -= dt;
          if (destination && !towerVisit && nextSpawn <= 0) offer();
          if (!retarget && !towerVisit && nextSpawn <= 0 && host.grounded()) summon();
          duelIntro = max(0, duelIntro - dt);
          for (const e of [...enemies]) {
            if (e.root.position.distanceTo(player) > 35) {
              remove(e);
              continue;
            }
            // A 30 Hz render frame can contain the entire crossing of
            // two edges. Keep the first contact pose, not the far endpoint.
            const tracing = e.phase === "strike" || (e.phase === "wind" && e.timer <= dt);
            const steps = tracing ? min(10, Math.ceil(dt * 120 - 1e-6)) : 1;
            for (let j = 1; j <= steps; j++) {
              think(e, dt / steps, clock - (dt * (steps - j)) / steps, (dt * j) / steps);
              if (freeze > 0 || !e.root.parent) break;
            }
          }
        } else for (const e of enemies) Chord.Cast.pose(e, clock);
        injury = max(0, injury - dt);
        grace = max(0, grace - dt);
        deflect = max(0, deflect - dt);
      }
      waves.update(dt);
      impactTime = max(0, impactTime - drawDt);
      bindTime = max(0, bindTime - dt);
      broken = max(0, broken - drawDt);
      regroup = max(0, regroup - dt);
      if (!regroup && !broken) balance = max(0, balance - dt * (guardHeld ? 0.142 : 0.291));
      if (guard > 0) guardAge += drawDt;
      if (bufferGuard > 0 && (!swing || swing.done)) parry(guardHeld);
      bufferGuard = max(0, bufferGuard - drawDt);
      waveCool = max(0, waveCool - drawDt);
      waveMemory = max(0, waveMemory - drawDt);
      waveQueue = max(0, waveQueue - drawDt);
      if (waveQueue > 0 && waveCool <= 0 && (!swing || swing.done)) wave();
      if (clasp?.joined && (swing || (clasp.time -= drawDt) <= 0)) clasp = null;
      shake = max(0, shake - drawDt);
      stance = max(0, stance - drawDt);
      guard = max(guardHeld && broken <= 0 ? 0.158 : 0, guard - drawDt);
      since += drawDt;
      messageTime -= frameDt;
      bodyFollow();
      if (impactTime > 0 && !reduced && !focus.active && (!swing || !swing.path.focus) && !host.crossing()) {
        const t = 1 - impactTime / response;
        const kick = sin(t * PI * 1.61) * Math.exp(-t * 2.82);
        const heavy = lastFeedback === "repel" || lastFeedback === "injury";
        const amp = heavy ? 0.097 : lastFeedback === "sever" ? 0.062 : 0.031;
        camera.rotateX(kick * amp * (heavy ? 1 : -0.51));
        camera.rotateZ(kick * amp * 0.7 * impactSide);
        camera.updateMatrixWorld();
      }
      if (swing && swing.age >= swing.recovery) swing = null;
      if (queued && (!clasp || clasp.joined) && (!swing || swing.done)) {
        const path = queued;
        queued = null;
        begin(path);
      }
      if (
        !swing &&
        (held || buffered) &&
        !focus.active &&
        (guard <= 0 || (buffered && clasp?.joined)) &&
        !unavailable() &&
        !guardHeld
      )
        begin();
      if (swing) {
        const a = swing;
        a.age += drawDt;
        if (!a.done && a.age >= a.hitTime) a.age = a.hitTime;
        if (!a.done && !a.path.focus)
          a.path = a.path.wave
            ? Chord.Wave.line(camera, innerWidth, innerHeight, a.path.phase)
            : regularStroke(chain, a.riposte);
        if (
          a.done &&
          !a.link &&
          !a.path.wave &&
          !a.path.focus &&
          !a.riposte &&
          !bindTime &&
          (held || buffered) &&
          a.age < a.hitTime + 0.09
        )
          a.link = regularStroke((chain % 3) + 1).pose(0.018);
        a.age = min(a.age, a.recovery);
        if (a.path.focus && !a.done && a.age < a.hitTime && !enemies.length && !physics.pieces.length)
          city.prepare(a, freeReach);
        // Let the swish crest as the weapon reaches the active arc, even
        // on a wide reversal. A cancelled wind-up only plays the sleeve.
        if (!a.sounded && a.age >= a.hitTime - 0.111) {
          a.sounded = true;
          host.effect(a.fire ? "flame" : "water", clamp(a.path.dir.x * 0.67, -0.62, 0.62));
        }
        if (a.age >= a.hitTime - 0.076 && !a.track) a.track = brush.begin(a.path, a.fire);
        if (a.track && !a.done) {
          brush.align(a.track, a.path);
          a.track.age = a.age - a.hitTime;
        }
      }
      charge = lerp(charge, focus.active ? 1 : 0, 1 - Math.exp(-frameDt * 12));
      const close = !towerVisit && enemies.some((e) => e.root.position.distanceTo(player) < 4.5);
      depthOfField = lerp(depthOfField, close ? 1 : 0, 1 - Math.exp(-frameDt * 5));
      let read = 0,
        closest = 4.8;
      for (const e of enemies) {
        if (e.phase !== "wind" && e.phase !== "strike") continue;
        const d = e.root.position.distanceTo(camera.position);
        if (d < closest && cos(e.root.rotation.y - host.yaw()) > 0.18) {
          closest = d;
          const upcoming = e.phase === "wind" ? Chord.Motion.ease(1 - e.timer / 0.345) : 1;
          read = e.pattern === "sweep" ? -upcoming : upcoming;
        }
      }
      const grip = sword.state.support;
      sword.update({
        read,
        reduced,
        catchAt: clasp && clasp.point.clone().applyMatrix4(camera.matrixWorldInverse),
        catchTime: clasp?.time,
        dt: drawDt,
        contactDt: frameDt,
        bind: clasp,
        action: swing,
        heavy: !!swing && !swing.path.focus && chain === 3,
        link: swing?.link,
        time: clock,
        run: velocity.length() * 0.17,
        stride: host.stride(),
        aspect: camera.aspect,
        guard,
        charge,
        stroke: swing?.path,
        age: swing?.age ?? 1,
        hitTime: swing?.hitTime ?? 0,
        recovery: swing?.recovery ?? 0,
        shock: shake,
        jolt: impactTime,
        side: impactSide,
        feedback: lastFeedback,
        broken,
        rebound: swing?.rebound,
      });
      if (grip < 0.94 && sword.state.support >= 0.94 && !clasp) host.effect("grip", -0.21);
      if (clasp && !clasp.joined && sword.state.bound) {
        // Pin effects and sound to the first fully constrained frame.
        // The guard decision was already made on the input clock.
        const { point, kind, side } = clasp;
        clasp.joined = true;
        const hard = kind !== "guard";
        sparks.show(point, kind, hard ? side : -side);
        if (hard) brush.gleam(point, false, 0.68);
        brush.burst(point, up, hard ? 82 : 17, "steel", hard ? 0.72 : 0.41);
        jolt(kind, hard ? side : -side, hard ? 0.206 : 0.133);
        impact(kind === "deflect" ? "steel" : kind, point);
      }
      if (swing && !swing.done && swing.age === swing.hitTime) {
        swing.done = true;
        contact(swing);
      }
      brush.update(drawDt, dt, frameDt);
      for (let i = 0; i < 8; i++) hearts.children[i].classList.toggle("full", i < health);
      ui("#wound").style.opacity = injury;
      readFight();
      const label =
        deflect > 0
          ? "弹刀　·　追斩"
          : guard > 0
            ? "架 势"
            : messageTime > 0
              ? notice
              : "斩 敌　" + String(kills).padStart(2, "0");
      if (ui("#counter").textContent !== label) ui("#counter").textContent = label;
    }
    function shadowPass() {
      lighting.drawShadows(clock, !host.economy());
    }
    function suspend() {
      held = buffered = guardHeld = false;
      guard = bufferGuard = waveQueue = 0;
      focus.end();
      queued = null;
    }
    ui("#retry").onclick = host.restart;
    window.addEventListener("blur", () => {
      suspend();
      pause = true;
    });
    window.addEventListener("focus", () => (pause = false));
    document.addEventListener("pointerlockchange", () => {
      if (!document.pointerLockElement) {
        suspend();
        if (!dead && started) host.menu(true);
      }
    });
    // Compile and draw the stroke passes using the same attachment type
    // as gameplay. Compiling an unbound program alone can leave expensive
    // GPU pipeline specialization for the first real contact.
    const priorTarget = renderer.getRenderTarget();
    const scratch = new THREE.WebGLRenderTarget(32, 32, { samples: 4 });
    renderer.setRenderTarget(scratch);
    waves.launch(Chord.Wave.line(camera, innerWidth, innerHeight, 0));
    // Uninstanced wood and falling chips compile different variants
    // from the thousands of intact instanced palace beams.
    const plank = host.unitBoxGeometry.clone();
    const coat = new Float32Array(plank.attributes.position.count * 3);
    for (let j = 0; j < coat.length; j += 3) coat[j] = 28;
    plank.setAttribute("surface", new THREE.BufferAttribute(coat, 3));
    const sample = new THREE.Mesh(plank, host.woodMaterial);
    const testGroup = new THREE.Group();
    sample.position.z = -2;
    testGroup.add(sample);
    scene.add(testGroup);
    debris.burst(
      { root: testGroup, extent: 0.27 },
      { plane: new THREE.Plane(up, 0.5), axis: vec(1, 0, 0), normal: up },
    );
    debris.update(0.016);
    brush.prime(renderer, camera);
    testGroup.removeFromParent();
    plank.dispose();
    debris.reset();
    waves.reset();
    sparks.show(vec(0, 0, -0.9), "repel");
    sparks.render(renderer, camera);
    sparks.clear();
    renderer.setRenderTarget(priorTarget);
    scratch.dispose();
    // Bake all three costumes only once. In particular, no first-use
    // procedural mesh construction in the middle of the heavy's jump.
    Chord.Cast.release(Chord.Cast.make(new THREE.Scene(), 2, lighting));
    spawn(vec(-28.91, 0, 72), 0);
    spawn(vec(-36.08, 0, 72.36), 1);
    return {
      surf: brush.surf,
      update,
      timeStep,
      reset,
      survey,
      get destination() {
        return destination;
      },
      get viewTower() {
        return towerVisit;
      },
      relocate,
      hold,
      wave,
      parry,
      unguard,
      dash,
      pulse,
      focus,
      shadowPass,
      impactPass: sparks.render,
      get flashing() {
        return sparks.visible;
      },
      suspend,
      colliders: city.colliders,
      get dead() {
        return dead;
      },
      get locked() {
        return focus.drawing || (swing?.path.focus && !swing.done);
      },
      get arrival() {
        return reduced ? 0 : sin((duelIntro * PI) / 1.49);
      },
      get depthOfField() {
        return depthOfField;
      },
      get focusLevel() {
        return charge;
      },
      get shock() {
        return reduced ? 0 : shake;
      },
      get hostile() {
        return started;
      },
    };
  }
  return { create };
})();
