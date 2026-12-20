/* Keep render geometry and rigid bodies separate. The exact cap and all
   original UVs survive each strike; small support hulls solve the motion. */
Chord.Fracture = (() => {
  "use strict";
  const { Mesh, Group, Box3, Matrix4, Vector3, Quaternion } = THREE;
  const { vec, K, packed } = Chord.Atelier;
  const { inLocal, boundsSide, split } = Chord.Section;
  const up = vec(0, 1, 0);
  const axes = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) axes.push(vec(x, y, z));
  const capCode = (kind) =>
    kind === K.BLADE || kind === K.STEEL || kind === K.GOLD
      ? packed(K.STEEL, 0xb3a19c)
      : kind === K.HORN || kind === K.BONE
        ? packed(K.BONE, 0xcd9674)
        : kind === K.HAIR || kind === K.CORD || kind === 59
          ? packed(K.SILK, 0x471526)
          : packed(K.CUT, 0x901324);
  function transform(mesh) {
    return {
      geo: mesh.geometry,
      matrix: mesh.matrixWorld.clone(),
      name: mesh.name,
      socket: mesh.userData.socket,
      expression: mesh.material.uniforms?.expression?.value || 0,
    };
  }
  function sampleHull(root, center, parts) {
    const values = new Float64Array(26).fill(-Infinity),
      points = new Float32Array(26 * 3),
      p = vec();
    for (const child of parts ?? root.children) {
      const pos = child.geometry.attributes.position;
      // Sample the actual clipped surface. The eight corners of its
      // bounding box could extend through the severing plane.
      const step = pos.count > 900 ? 4 : 1;
      for (let j = 0; j < pos.count; j += step) {
        p.fromBufferAttribute(pos, j).applyMatrix4(child.matrix).sub(center);
        for (let k = 0; k < 26; k++) {
          const h = axes[k].dot(p);
          if (h > values[k]) {
            values[k] = h;
            points[3 * k] = p.x;
            points[3 * k + 1] = p.y;
            points[3 * k + 2] = p.z;
          }
        }
      }
    }
    return points;
  }
  // Capture the matrices and local planes at the instant of contact.
  // Once captured the rig no longer ticks, even if the camera turns.
  function preparePartition(root, stroke, wood = false, touched = null) {
    root.updateWorldMatrix(true, true);
    const sides = [[], []],
      events = [],
      jobs = [];
    const cap = wood ? [28, 0, 0] : capCode;
    const result = { sides, events, sectionArea: 0 };
    root.traverseVisible((node) => {
      if (!node.isMesh || node.userData.noCut) return;
      const original = transform(node),
        plane = inLocal(node, stroke.plane);
      const sign = boundsSide(original.geo, plane);
      jobs.push({ node, plane, original, sign });
    });
    // A traced hit is already known to intersect at least one surface.
    // Confirm a positive cap on the least expensive touched mesh first;
    // the more expensive frozen surfaces can continue during hit stop.
    if (touched?.size) {
      let best = -1,
        cost = Infinity;
      for (let j = 0; j < jobs.length; j++) {
        const job = jobs[j];
        if (job.sign || !touched.has(job.node)) continue;
        const count = job.original.geo.attributes.position.count;
        if (count < cost) {
          best = j;
          cost = count;
        }
      }
      if (best > 0) jobs.unshift(...jobs.splice(best, 1));
    }
    let i = 0;
    function next() {
      if (i >= jobs.length) return false;
      const { node, original, plane, sign } = jobs[i++];
      const halves = sign ? null : split(original.geo, plane, cap);
      if (!halves) {
        const d = sign || Math.sign(plane.distanceToPoint(original.geo.boundingBox.getCenter(vec()))) || 1;
        sides[+(d > 0)].push(original);
        events.push({ node, side: +(d > 0) });
      } else {
        result.sectionArea += halves[0].userData.section.area;
        for (let k = 0; k < 2; k++) sides[k].push({ ...original, geo: halves[k] });
        events.push({ node, halves });
      }
      return i < jobs.length;
    }
    return {
      result,
      next,
      get ready() {
        return i === jobs.length;
      },
    };
  }
  function partition(root, stroke, wood = false) {
    const plan = preparePartition(root, stroke, wood);
    while (!plan.ready) plan.next();
    return plan.result;
  }
  function disposeOriginal(events, keep = -1) {
    for (const { node, side, halves } of events) {
      if (halves) {
        if (!node.userData.authored) node.geometry.dispose();
        if (keep >= 0) {
          node.geometry = halves[keep];
          node.userData.authored = false;
        }
      } else if (keep < 0 || side !== keep) {
        if (keep >= 0) node.visible = false;
        // A surviving, already clipped mesh now belongs to a rigid body.
        // Do not dispose it when releasing the previous living performer.
        node.userData.transferred = true;
      }
    }
  }
  function boundsOf(part) {
    if (!part.geo.boundingBox) part.geo.computeBoundingBox();
    return part.geo.boundingBox.clone().applyMatrix4(part.matrix);
  }
  function discardSplit(result) {
    for (const evt of result.events) if (evt.halves) for (const g of evt.halves) g.dispose();
  }
  // A short drag that only crosses a weapon must not also sever the
  // torso on the infinite extension of the same plane. Walk out from each
  // joint, carrying downstream pieces even when the bent limb doubles back.
  function detach(e, stroke, touched) {
    const anchor = new Map(),
      free = new Set(),
      changes = [],
      cutLegs = [],
      cutArms = [];
    const plane = stroke.plane;
    const distance = (g, x = 0, y = 0, z = 0) =>
      plane.distanceToPoint(vec(x, y, z).applyMatrix4(g.matrixWorld));
    const active = (m) => m && m.visible && touched.has(m);
    for (const limb of e.armList) {
      const { shoulder, forearm, handMesh, blade, shoulderJoint, elbow, wrist, grip } = limb;
      const a = distance(shoulderJoint),
        b = distance(elbow),
        c = distance(wrist);
      const palm = distance(grip, 0, -0.086, 0);
      anchor.set(shoulder, a);
      anchor.set(forearm, b);
      anchor.set(handMesh, c);
      if (blade) anchor.set(blade, palm);
      const upper = active(shoulder) && a * b <= 0;
      const lower = upper || (active(forearm) && b * c <= 0);
      const gripLost =
        lower || (active(handMesh) && c * (limb.armed ? palm : distance(wrist, 0, -0.16, 0)) <= 0);
      if (upper) free.add(forearm);
      if (lower) free.add(handMesh);
      if (gripLost) {
        cutArms.push(limb);
        if (blade) free.add(blade);
      }
    }
    for (const leg of e.legsList) {
      const { upper, lower, thigh, calf } = leg;
      const a = distance(thigh),
        b = distance(calf),
        c = distance(calf, 0, -0.425, 0.05);
      anchor.set(upper, a);
      anchor.set(lower, b);
      const top = active(upper) && a * b <= 0;
      if (top) free.add(lower);
      if (top || (active(lower) && b * c <= 0)) cutLegs.push(leg);
    }
    let area = 0;
    for (const node of touched) {
      if (!node.visible) continue;
      const halves = split(node.geometry, inLocal(node, plane), capCode);
      if (!halves) continue;
      area += halves[0].userData.section.area;
      let pin = anchor.get(node) ?? distance(node.parent);
      // The coat and streamer roots share their pivot with the body.
      if (node.name.startsWith("haori")) pin = distance(e.chest, 0, 0.2);
      changes.push({ node, halves, keep: free.has(node) ? -1 : +(pin >= 0) });
    }
    if (!area) {
      discardSplit({ events: changes });
      return null;
    }
    for (const leg of cutLegs) leg.lost = true;
    for (const arm of cutArms) arm.lost = true;
    const sides = [[], []];
    for (const { node, halves, keep } of changes) {
      const part = transform(node);
      if (!node.userData.authored) node.geometry.dispose();
      for (let i = 0; i < 2; i++) if (i !== keep) sides[i].push({ ...part, geo: halves[i] });
      if (keep === -1) {
        node.visible = false;
        node.userData.transferred = true;
      } else {
        node.geometry = halves[keep];
        node.userData.authored = false;
      }
    }
    for (const node of free)
      if (node?.visible) {
        const part = transform(node);
        const center = part.geo.boundingBox.getCenter(vec()).applyMatrix4(part.matrix);
        sides[+(plane.distanceToPoint(center) >= 0)].push(part);
        node.visible = false;
        node.userData.transferred = true;
      }
    return {
      sides,
      area,
      arm: cutArms.length > 0,
      leg: cutLegs.length > 0,
      blade: changes.some(({ node }) => node.name === "nagamaki"),
    };
  }
  function physics(scene, lighting, rooms, woodMaterial) {
    const world = new RAPIER.World({ x: 0, y: -13.7, z: 0 });
    const pieces = [],
      proxies = new Map();
    world.timestep = 1 / 90;
    world.integrationParameters.maxCcdSubsteps = 2;
    // Prime the first narrow-phase and contact solve while the scene is
    // loading, outside the first impact's frame budget.
    const slab = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.1, 1), slab);
    const drop = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0.25, 0).setCcdEnabled(true),
    );
    const hull = RAPIER.ColliderDesc.convexHull(
      new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, 0, 1, 0]),
    );
    world.createCollider(hull, drop);
    for (let i = 0; i < 21; i++) world.step();
    world.removeRigidBody(drop);
    world.removeRigidBody(slab);
    let accumulator = 0,
      proxyTime = 0,
      clock = 0;
    // Only colliders close to falling geometry enter the physics world.
    // Never register the skyline, or an already severed support.
    const mat = new Matrix4(),
      position = vec(),
      rotation = new Quaternion(),
      scale = vec();
    function updateProxies() {
      for (const [part, collider] of proxies) {
        if (part.gone || part.nearAt !== clock) {
          world.removeCollider(collider, true);
          proxies.delete(part);
        }
      }
    }
    function scan() {
      for (const room of rooms.values()) {
        if (!pieces.some((chunk) => chunk.root.position.distanceToSquared(room.g.position) < 33 ** 2))
          continue;
        for (const part of room.list) {
          if (part.gone || part.plant || part.lantern) continue;
          mat.multiplyMatrices(room.g.matrixWorld, part.matrix);
          position.setFromMatrixPosition(mat);
          if (
            !pieces.some(
              (chunk) => chunk.root.position.distanceToSquared(position) < (chunk.extent + 6.5) ** 2,
            )
          )
            continue;
          mat.decompose(position, rotation, scale);
          if (Math.max(scale.x, scale.y, scale.z) < 0.69) continue;
          part.nearAt = clock;
          const proxy = proxies.get(part);
          if (!proxy) {
            const box = RAPIER.ColliderDesc.cuboid(scale.x * 0.5, scale.y * 0.5, scale.z * 0.5)
              .setTranslation(position.x, position.y, position.z)
              .setRotation(rotation)
              .setFriction(0.69);
            proxies.set(part, world.createCollider(box));
          } else if (!room.home) {
            proxy.setTranslation(position);
            proxy.setRotation(rotation);
          }
        }
      }
      updateProxies();
      proxyTime = 0.17;
    }
    function remove(chunk, transferred = false) {
      for (const link of chunk.links) {
        link.a.links.delete(link);
        link.b.links.delete(link);
      }
      world.removeRigidBody(chunk.body);
      chunk.root.removeFromParent();
      for (const node of chunk.root.children)
        if (!node.userData.authored && !transferred) node.geometry.dispose();
      chunk.material.dispose();
      pieces.splice(pieces.indexOf(chunk), 1);
    }
    function launch(parts, stroke, sign, wood, baseVelocity = vec(), bone = "") {
      if (parts.length === 0) return;
      const bounds = new Box3();
      for (const part of parts) bounds.union(boundsOf(part));
      const pivot = bounds.getCenter(vec()),
        size = bounds.getSize(vec());
      const extent = Math.min(16, size.length() * 0.5);
      const root = new Group();
      root.position.copy(pivot);
      const material = wood ? woodMaterial.clone() : lighting.material();
      if (wood) {
        material.uniforms = {
          ...woodMaterial.uniforms,
          incandescent: { value: new THREE.Vector4() },
          sectionHeat: { value: 1 },
        };
      }
      if (!wood) material.uniforms.expression.value = parts[0].expression || 0;
      const edgePlane = stroke.plane.clone().translate(pivot.clone().negate());
      material.uniforms.incandescent.value.set(
        stroke.normal.x,
        stroke.normal.y,
        stroke.normal.z,
        stroke.plane.constant,
      );
      material.uniforms.sectionHeat.value = 1;
      for (const part of parts) {
        const mesh = new Mesh(part.geo, material);
        mesh.name = part.name;
        mesh.matrixAutoUpdate = false;
        mesh.matrix.makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(part.matrix);
        mesh.userData.authored = !!part.geo.userData.authored;
        if (!wood && !mesh.name.startsWith("sight-")) mesh.layers.enable(2);
        root.add(mesh);
      }
      scene.add(root);
      root.updateMatrixWorld(true);
      const v = baseVelocity
        .clone()
        .addScaledVector(stroke.normal, sign * (wood ? 1.6 : 1.38))
        .addScaledVector(stroke.axis, wood ? 1.22 : 0.64)
        .addScaledVector(stroke.view, wood ? 1.0 : 0.68);
      v.y += wood ? 0.97 : 1.34;
      const low = !wood && pivot.y < stroke.eye.y - 0.38 && bone === "core";
      if (low) {
        v.y = Math.max(0.78, v.y);
        v.addScaledVector(stroke.view, 1.32);
      }
      const w = stroke.axis
        .clone()
        .multiplyScalar(sign * (wood ? 1.14 : 3.65))
        .addScaledVector(stroke.view, wood ? 0.6 : 1.84)
        .addScaledVector(up, -sign * 0.83);
      if (wood) {
        w.multiplyScalar(Math.min(1, 4.3 / extent));
        const force = Math.min(1, extent / 6);
        v.addScaledVector(stroke.normal, sign * (2.3 + 4.3 * force)).addScaledVector(
          stroke.axis,
          2.6 + 2.9 * force,
        );
        w.addScaledVector(stroke.view, sign * (0.48 + 0.54 * force));
      } else if (low) {
        const pivotAxis = vec().crossVectors(up, stroke.view).normalize();
        w.copy(pivotAxis)
          .multiplyScalar(3.56)
          .addScaledVector(stroke.view, sign * 1.8);
      }
      if (bone.startsWith("knee")) {
        v.y = Math.max(0.37, v.y);
        w.multiplyScalar(0.57);
      }
      if (bone.startsWith("hip")) w.multiplyScalar(0.77);
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(pivot.x, pivot.y, pivot.z)
          .setLinvel(v.x, v.y, v.z)
          .setAngvel(wood ? vec() : w)
          .setAngularDamping(0.48)
          .setLinearDamping(0.15)
          .setCcdEnabled(!wood || extent < 2.6),
      );
      // A large architectural chunk may have an empty doorway. Separate
      // hulls per beam preserve those holes. Actor shards use one proxy.
      const collisionParts = root.children.filter(
        (o) => !/^(streamer|coat|mane-tail|sash|mane)-/.test(o.name),
      );
      const solids = wood
        ? (parts[0].hulls ?? architecturalHulls(root.children))
        : [sampleHull(root, vec(), collisionParts.length ? collisionParts : null)];
      let attached = 0;
      for (const points of solids) {
        const shape = RAPIER.ColliderDesc.convexHull(points);
        if (shape) {
          world.createCollider(
            shape
              .setCollisionGroups(wood ? 0x00040001 : 0x0001ffff)
              .setRestitution(0.185)
              .setFriction(0.66)
              .setDensity(wood ? 12 : 2),
            body,
          );
          attached++;
        }
      }
      if (!attached) world.createCollider(RAPIER.ColliderDesc.ball(0.04), body);
      const record = {
        root,
        material,
        extent,
        body,
        age: 0,
        wood,
        edgePlane,
        low,
        bone,
        links: new Set(),
        rollAxis: w.clone().normalize(),
        pendingSpin: wood ? w : null,
      };
      pieces.push(record);
      proxyTime = 0;
      while (pieces.length > 68) remove(pieces[0]);
      return record;
    }
    function link(a, b, worldAnchor, limits = null, axis = vec(1, 0, 0)) {
      function local(body, vector) {
        return vector.clone().applyQuaternion(body.root.quaternion.clone().invert());
      }
      const x = local(a, worldAnchor.clone().sub(a.root.position));
      const y = local(b, worldAnchor.clone().sub(b.root.position));
      const data = limits
        ? RAPIER.JointData.revoluteWithAxes(x, y, local(a, axis), local(b, axis))
        : RAPIER.JointData.spherical(x, y);
      if (limits) {
        data.limitsEnabled = true;
        data.limits = limits;
      }
      const joint = world.createImpulseJoint(data, a.body, b.body, true);
      joint.setContactsEnabled(false);
      const connection = { a, b, x, y };
      a.links.add(connection);
      b.links.add(connection);
    }
    function releaseRig(parts, stroke, sign) {
      const bins = new Map(),
        joints = new Map();
      for (const part of parts) {
        // Blades have their own centre of mass and slip out of the grip.
        if (part.name === "nagamaki") {
          launch([part], stroke, sign, false, vec(0.28, 0.61, -0.42), "sword");
          continue;
        }
        const id = part.socket?.id ?? "core";
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push(part);
      }
      const bodies = new Map();
      for (const [id, entries] of bins) {
        const body = launch(entries, stroke, sign, false, vec(), id);
        bodies.set(id, body);
        if (entries[0].socket) joints.set(id, entries[0].socket);
      }
      for (const [id, socket] of joints) {
        const parent = bodies.get(socket.parent);
        if (!parent) continue;
        const anchor = socket.offset.clone().applyMatrix4(socket.g.matrixWorld);
        // Never re-parent across the severing plane.
        if (sign * stroke.plane.distanceToPoint(anchor) < -0.0001) continue;
        const axis = vec(1, 0, 0).transformDirection(socket.g.matrixWorld);
        link(parent, bodies.get(id), anchor, socket.hinge, axis);
      }
    }
    function prepareHulls(geometry, pose) {
      const pivot = geometry.boundingBox.clone().applyMatrix4(pose).getCenter(vec());
      const matrix = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(pose);
      return architecturalHulls([{ geometry, matrix }]);
    }
    function architecturalHulls(meshes) {
      const groups = new Map(),
        v = vec();
      for (const mesh of meshes) {
        const { position, solid } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          const id = solid ? solid.getX(i) : 1;
          let g = groups.get(id);
          if (!g) {
            g = { raw: [], box: new Box3() };
            groups.set(id, g);
          }
          v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix);
          g.raw.push(v.x, v.y, v.z);
          g.box.expandByPoint(v);
        }
      }
      return Array.from(groups.values())
        .map((g) => {
          const { x, y, z } = g.box.getSize(v);
          return { points: g.raw, weight: x * y * z };
        })
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 32)
        .map((g) => new Float32Array(g.points));
    }
    function update(dt) {
      if (dt <= 0) return;
      clock += dt;
      if (!pieces.length) {
        if (proxies.size) updateProxies();
        accumulator = 0;
        return;
      }
      proxyTime -= dt;
      if (proxyTime <= 0) scan();
      accumulator += dt;
      const step = 1 / 90;
      // Never integrate the new pieces during the contact frame itself.
      while (accumulator >= step) {
        world.step();
        accumulator -= step;
      }
      for (let j = pieces.length - 1; j >= 0; j--) {
        const chunk = pieces[j],
          { root, body, material } = chunk;
        root.position.copy(body.translation());
        root.quaternion.copy(body.rotation());
        if (chunk.low && chunk.age < 0.156 && root.quaternion.w > 0.81) {
          // The legs give way after the core loses support, even if
          // the initial impulse drives the first foot into the floor.
          const omega = body.angvel(),
            axis = chunk.rollAxis;
          if (omega.x * axis.x + omega.y * axis.y + omega.z * axis.z < 3.4)
            body.setAngvel(axis.clone().multiplyScalar(3.5), true);
        }
        chunk.age += dt;
        if (chunk.pendingSpin && chunk.age > 0.095) {
          // Give an exactly coplanar pair one separation interval. A
          // triangle mesh can otherwise accumulate many mutually opposing
          // contacts on the fresh cut and lock the cut half to the stump.
          for (let k = 0; k < body.numColliders(); k++) body.collider(k).setCollisionGroups(0x0004ffff);
          body.setAngvel(chunk.pendingSpin, true);
          chunk.pendingSpin = null;
        }
        const ttl = chunk.wood ? 8 : 5.8;
        if (chunk.age > ttl || root.position.y < -400) {
          remove(chunk);
          continue;
        }
        if (!chunk.wood) material.uniforms.heat.value = Math.exp(-chunk.age * 6);
        material.uniforms.sectionHeat.value = Math.exp(-chunk.age * (chunk.wood ? 2.6 : 6.9));
        if (chunk.age < 2.4) {
          root.updateMatrixWorld(true);
          const p = chunk.edgePlane.clone().applyMatrix4(root.matrixWorld);
          material.uniforms.incandescent.value.set(p.normal.x, p.normal.y, p.normal.z, p.constant);
        }
        if (chunk.age > ttl - 0.57)
          root.scale.setScalar(1 - THREE.MathUtils.smoothstep(chunk.age, ttl - 0.57, ttl));
      }
    }
    function recut(chunk, stroke) {
      if (!pieces.includes(chunk)) return false;
      const result = partition(chunk.root, stroke, chunk.wood);
      if (result.sectionArea < 0.000012 || result.sides.some((h) => !h.length)) {
        discardSplit(result);
        return false;
      }
      const vel = vec().copy(chunk.body.linvel()).multiplyScalar(0.81);
      const connections = [...chunk.links].map(({ a, b, x, y }) => ({
        other: chunk === a ? b : a,
        anchor: (chunk === a ? x : y).clone().applyQuaternion(chunk.root.quaternion).add(chunk.root.position),
      }));
      disposeOriginal(result.events);
      remove(chunk, true);
      const halves = result.sides.map((p, i) => launch(p, stroke, i ? 1 : -1, chunk.wood, vel));
      for (const { other, anchor } of connections) {
        if (!pieces.includes(other)) continue;
        link(other, halves[+(stroke.plane.distanceToPoint(anchor) > 0)], anchor);
      }
      return halves;
    }
    function reset() {
      while (pieces.length) remove(pieces.at(-1));
      for (const proxy of proxies.values()) world.removeCollider(proxy, true);
      proxies.clear();
      accumulator = 0;
    }
    return {
      world,
      launch,
      releaseRig,
      prepareHulls,
      update,
      pieces,
      recut,
      reset,
      detach(part) {
        const proxy = proxies.get(part);
        if (proxy) world.removeCollider(proxy, true);
        proxies.delete(part);
      },
    };
  }
  return { partition, preparePartition, detach, disposeOriginal, discardSplit, physics };
})();
