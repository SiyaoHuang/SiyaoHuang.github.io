/* The palace streams room plans from an infinite grid. A cut removes
   only the selected instances. Each new base keeps its original room
   transform, so the next string can move it without a visible seam. */
Chord.Architecture = (() => {
  "use strict";
  const { Vector3, Matrix4, Box3, Mesh, BufferGeometry, Float32BufferAttribute, BufferAttribute, Ray } =
    THREE;
  const { vec } = Chord.Atelier;
  const { trace, inLocal, split } = Chord.Section;
  const { abs, max, min } = Math;
  function batch(items, box, lantern) {
    const p = [],
      n = [],
      t = [],
      c = [],
      tri = [],
      solid = [];
    const point = vec(),
      normal = vec();
    for (const { part, index } of items) {
      const geo = part.lantern ? lantern : box,
        attr = geo.attributes;
      const base = p.length / 3;
      for (let j = 0; j < attr.position.count; j++) {
        point.fromBufferAttribute(attr.position, j).applyMatrix4(part.matrix);
        normal.fromBufferAttribute(attr.normal, j).transformDirection(part.matrix);
        p.push(point.x, point.y, point.z);
        n.push(normal.x, normal.y, normal.z);
        t.push(attr.uv.getX(j), attr.uv.getY(j));
        c.push(...part.code);
        solid.push(index + 1);
      }
      for (const i of geo.index.array) tri.push(i + base);
    }
    const g = new BufferGeometry();
    for (const [name, data, size] of [
      ["position", p, 3],
      ["normal", n, 3],
      ["uv", t, 2],
      ["surface", c, 3],
    ])
      g.setAttribute(name, new Float32BufferAttribute(data, size));
    g.setAttribute("solid", new BufferAttribute(new Uint32Array(solid), 1));
    g.setIndex(tri);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
  function setup({ scene, rooms, removed, hidePart, woodMaterial, unitBoxGeometry, lampGeometry }, physics) {
    const stumps = [];
    const probe = new Mesh(unitBoxGeometry, woodMaterial);
    probe.matrixAutoUpdate = false;
    const temp = vec(),
      inv = new Matrix4();
    const big = new Set(["bellTower", "hall", "facade", "hanging", "upper", "spire", "refuge"]);
    function raycast(start, direction, range) {
      let best = range;
      const caster = new THREE.Raycaster(start, direction, 0.008, range);
      for (const s of stumps) {
        if (!s.node.visible || s.node.position.distanceTo(start) > range + 28) continue;
        const hits = caster.intersectObject(s.node, false);
        if (hits.length) best = min(best, hits[0].distance);
      }
      return best;
    }
    function pick(stroke, range) {
      const score = (h) =>
        stroke.wave
          ? h.depth + (h.lateral / stroke.height) * 240
          : stroke.focus
            ? h.depth + (h.lateral / stroke.height) * 84
            : h.cost;
      let chosen = null;
      for (const stump of stumps) {
        if (!stump.node.visible) continue;
        const hit = trace(stump.node, stroke, range);
        if (hit && (!chosen || chosen.cost > score(hit)))
          chosen = { ...hit, cost: score(hit), stump, wood: true };
      }
      for (const room of rooms.values()) {
        const center = room.g.position;
        if (
          center.distanceToSquared(stroke.eye) > (range + 33) ** 2 ||
          abs(stroke.plane.distanceToPoint(center)) > 32
        )
          continue;
        if (temp.subVectors(center, stroke.eye).dot(stroke.view) < -21) continue;
        const roomMatrix = room.g.matrixWorld;
        const local = inLocal(room.g, stroke.plane),
          normal = local.normal;
        const localEye = stroke.eye.clone().applyMatrix4(inv.copy(roomMatrix).invert());
        for (let j = 0; j < room.list.length; j++) {
          const part = room.list[j];
          if (part.gone || part.plant) continue;
          const a = part.matrix.elements;
          temp.set(a[12], a[13], a[14]);
          const radiusAt = (k) => abs(a[k] * normal.x + a[k + 1] * normal.y + a[k + 2] * normal.z);
          if (abs(local.distanceToPoint(temp)) > 0.5 * (radiusAt(0) + radiusAt(4) + radiusAt(8)) + 0.001)
            continue;
          if (temp.distanceToSquared(localEye) > (min(chosen?.cost ?? range, range) + 12) ** 2) continue;
          probe.geometry = part.lantern ? lampGeometry : unitBoxGeometry;
          probe.matrix.multiplyMatrices(roomMatrix, part.matrix);
          const hit = trace(probe, stroke, range);
          if (!hit) continue;
          // In focus, the middle of the drawn stroke is the intended
          // target. A close rail at its far end shouldn't steal the cut.
          if (stroke.wave && hit.lateral > stroke.height * 0.13) continue;
          const cost = score(hit);
          if (!chosen || chosen.cost > cost) chosen = { ...hit, cost, wood: true, part, index: j, room };
        }
      }
      return chosen;
    }
    function region(hit, stroke) {
      const { room, part } = hit;
      const anchor = hit.point.clone().applyMatrix4(inv.copy(room.g.matrixWorld).invert());
      const whole = (stroke.focus || stroke.wave) && (big.has(room.kind) || part.arch);
      const radius = stroke.focus || stroke.wave ? max(2.4, min(10, hit.depth * 0.56)) : 1.32;
      const chosen = [];
      for (let i = 0; i < room.list.length; i++) {
        const obj = room.list[i];
        if (obj.gone || obj.plant) continue;
        if (!whole) {
          temp.setFromMatrixPosition(obj.matrix);
          const z = abs(temp.z - anchor.z),
            dx = abs(temp.x - anchor.x);
          // Restrict a short stroke to its local bay of railing, ceiling
          // or decking. Never remove the opposite banister by proximity.
          if (obj !== part && (temp.distanceToSquared(anchor) > radius * radius || obj.arch !== part.arch))
            continue;
          if (obj !== part && room.kind === "span" && !part.arch) {
            if (anchor.y > 0.08 && temp.y < 0.01) continue;
            if (anchor.y > 0.08 && temp.z * anchor.z < 0) continue;
            if (z > 2.6 || dx > 5.5) continue;
          }
        } else if (part.arch && !obj.arch) continue;
        chosen.push({ part: obj, index: i });
      }
      return chosen;
    }
    function boxes(g) {
      const ids = g.attributes.solid,
        pos = g.attributes.position,
        grouped = new Map();
      for (let i = 0; i < pos.count; i++) {
        const id = ids.getX(i);
        if (!grouped.has(id)) grouped.set(id, new Box3());
        grouped.get(id).expandByPoint(temp.fromBufferAttribute(pos, i));
      }
      return [...grouped.values()];
    }
    function removeBase(s) {
      s.node.removeFromParent();
      s.node.geometry.dispose();
      s.node.material.dispose();
      if (s.fixed) physics.world.removeRigidBody(s.fixed);
      stumps.splice(stumps.indexOf(s), 1);
    }
    function put(room, geometry, planes, baseBoxes) {
      const paint = woodMaterial.clone();
      paint.uniforms = {
        ...woodMaterial.uniforms,
        incandescent: { value: new THREE.Vector4() },
        sectionHeat: { value: 1 },
      };
      const node = new Mesh(geometry, paint);
      node.matrixAutoUpdate = false;
      node.matrix.copy(room.g.matrixWorld);
      node.matrix.decompose(node.position, node.quaternion, node.scale);
      scene.add(node);
      node.updateMatrixWorld(true);
      const edge = planes.at(-1).clone().applyMatrix4(room.g.matrixWorld);
      paint.uniforms.incandescent.value.set(edge.normal.x, edge.normal.y, edge.normal.z, edge.constant);
      stumps.push({
        roomId: room.id,
        node,
        fixed: null,
        boxes: baseBoxes ?? boxes(geometry),
        planes,
        age: 0,
      });
    }
    // A free slash holds the pose between release and contact. Use those
    // animation frames for the target query, packing and clipping. Nothing
    // is removed or registered with Rapier until the actual strike.
    function pack(hit, stroke) {
      const old = hit.stump,
        room = old ? rooms.get(old.roomId) : hit.room;
      if (!room?.g) return null;
      const picked = old ? null : region(hit, stroke);
      const geo = old ? old.node.geometry : batch(picked, unitBoxGeometry, lampGeometry);
      const pl = inLocal(room.g, stroke.plane);
      return { room, old, picked, geo, pl, matrix: room.g.matrixWorld.clone() };
    }
    function clip(plan) {
      if (!plan || plan.halves !== undefined) return;
      plan.halves = split(plan.geo, plan.pl, [28, 0, 0]);
      if (!plan.old) plan.geo.dispose();
      plan.geo = null;
    }
    function detachedSide(stroke, halves) {
      // Release the higher part. For vertical cuts retain the larger base.
      return abs(stroke.normal.y) > 0.04
        ? +(stroke.normal.y > 0)
        : +(halves[0].attributes.position.count > halves[1].attributes.position.count);
    }
    function prepare(swing, range) {
      if (swing.building === undefined) swing.building = pick(swing.path, range);
      else if (swing.building) {
        const plan = swing.plan;
        if (plan === undefined) swing.plan = pack(swing.building, swing.path);
        else if (plan?.halves) {
          const side = detachedSide(swing.path, plan.halves);
          if (!plan.hulls) plan.hulls = physics.prepareHulls(plan.halves[side], plan.matrix);
          else if (!plan.boxes) plan.boxes = boxes(plan.halves[1 - side]);
        } else clip(plan);
      }
    }
    function cut(hit, stroke, plan) {
      if (!plan || !plan.room.g || !plan.room.g.matrixWorld.equals(plan.matrix)) plan = pack(hit, stroke);
      if (!plan) return null;
      clip(plan);
      const { room, old, picked, pl, halves } = plan;
      if (!halves) return null;
      const sum = halves[0].userData.section.area;
      if (sum < 0.000008) {
        for (const h of halves) h.dispose();
        return null;
      }
      const sign = detachedSide(stroke, halves);
      const detached = halves[sign],
        base = halves[1 - sign];
      const keptPlane = sign ? pl : pl.negate();
      if (old) removeBase(old);
      else {
        if (!removed.has(room.id)) removed.set(room.id, new Set());
        for (const { part, index } of picked) {
          physics.detach(part);
          hidePart(room, index);
          removed.get(room.id).add(index);
        }
      }
      put(room, base, [...(old?.planes ?? []), keptPlane], plan.boxes);
      const chunk = physics.launch(
        [{ geo: detached, matrix: room.g.matrixWorld, name: room.kind, hulls: plan.hulls }],
        stroke,
        sign ? 1 : -1,
        true,
      );
      return { chunk, count: picked?.length ?? 1, area: sum, kind: room.kind, point: hit.point };
    }
    // The visible base and player collision update on contact. Its exact
    // stationary triangle collider is required only by falling fragments.
    // Register it on the following frame, before the first physics step.
    function attachBase(node) {
      const geometry = node.geometry;
      const fixed = physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(node.position.x, node.position.y, node.position.z)
          .setRotation(node.quaternion),
      );
      const shape = RAPIER.ColliderDesc.trimesh(geometry.attributes.position.array, geometry.index.array);
      if (shape) physics.world.createCollider(shape.setCollisionGroups(0x0002ffff), fixed);
      return fixed;
    }
    function update(dt) {
      for (const s of stumps) {
        s.age += dt;
        s.node.material.uniforms.sectionHeat.value = Math.exp(-s.age * 3.2);
        const cell = rooms.get(s.roomId),
          m = cell?.g?.matrixWorld;
        s.node.visible = !!m;
        if (!m) {
          if (s.fixed?.isEnabled()) s.fixed.setEnabled(false);
          continue;
        }
        if (!s.fixed) s.fixed = attachBase(s.node);
        if (!s.fixed.isEnabled()) s.fixed.setEnabled(true);
        if (s.node.matrix.equals(m)) continue;
        s.node.matrix.copy(m);
        m.decompose(s.node.position, s.node.quaternion, s.node.scale);
        s.node.updateMatrixWorld(true);
        const pl = s.planes.at(-1).clone().applyMatrix4(m);
        s.node.material.uniforms.incandescent.value.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
        s.fixed.setTranslation(s.node.position, true);
        s.fixed.setRotation(s.node.quaternion, true);
      }
    }
    function colliders(out, player, radius, height, top) {
      for (const s of stumps) {
        if (!s.node.visible || s.node.position.distanceToSquared(player) > 28 ** 2) continue;
        const planes = s.planes.map((pl) => pl.clone().applyMatrix4(s.node.matrixWorld));
        for (const bounds of s.boxes) {
          const box = bounds.clone().applyMatrix4(s.node.matrixWorld);
          if (box.distanceToPoint(player) > 4.5) continue;
          const a = box.min,
            b = box.max;
          const limits = [a.x - radius, a.y - top, a.z - radius, b.x + radius, b.y + height, b.z + radius];
          limits.planes = planes;
          out.push(limits);
        }
      }
    }
    function reset() {
      while (stumps.length) removeBase(stumps.at(-1));
    }
    return { raycast, pick, prepare, cut, update, reset, colliders, stumps };
  }
  return { setup };
})();
