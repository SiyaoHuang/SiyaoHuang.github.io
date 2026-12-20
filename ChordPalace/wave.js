/* A travelling cut. The same world-space plane drives the departing
   katana, the visible pressure front and the delayed section of a room.
   There is no camera-relative picking after the wave leaves the hilt. */
Chord.Wave = (() => {
  const { vec } = Chord.Atelier;
  const { PI, cos, sin, abs, max, min } = Math;
  const reach = 64;
  function line(camera, width, height, phase) {
    const angle = [0.026, -PI / 2 + 0.059, PI - 0.47][phase % 3];
    const half =
      0.5 *
      Math.min((width * 0.94) / (abs(cos(angle)) + 0.00001), (height * 0.94) / (abs(sin(angle)) + 0.00001));
    const x = width * 0.5,
      y = height * 0.5,
      dx = cos(angle) * half,
      dy = sin(angle) * half;
    const path = new Chord.Section.Stroke(
      camera,
      width,
      height,
      { x: x - dx, y: y - dy },
      { x: x + dx, y: y + dy },
    );
    path.wave = true;
    path.phase = phase;
    path.extent = half;
    return path;
  }
  function makeFront() {
    const g = new THREE.BufferGeometry(),
      p = [],
      uv = [],
      tris = [];
    for (let i = 0; i <= 128; i++)
      for (let j = 0; j <= 8; j++) {
        const k = i * 9 + j;
        p.push(i / 64 - 1, j / 4 - 1, 0);
        uv.push(i / 128, j / 8);
        if (i && j) tris.push(k - 10, k - 9, k, k - 10, k, k - 1);
      }
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(tris);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        wash: { value: null },
        distanceAlong: { value: 0 },
        age: { value: 0 },
        element: { value: 0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: `uniform float age,distanceAlong;varying vec2 st;
        void main(){
          float a=position.x,w=position.y,d=distanceAlong;
          float halfWidth=min(17.,.82+d*.67);
          float tip=1.-pow(abs(a),2.21);
          float r=1.+.29*sin(a*16.-age*21.)+.11*cos(34.*a+age*42.);
          float curl=(.12+.87*abs(a))*sin(a*7.-age*23.)*.42;
          // The middle edge remains coplanar, even in the rolling wake.
          float spread=(.132+.088*d)*w*(r+.5*abs(w))*sqrt(max(0.,tip));
          vec3 p=vec3(a*halfWidth,spread+curl*w*w*min(1.,d*.25),-d+d*.26*a*a+abs(w)*min(3.,d*.16));
          st=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `uniform sampler2D wash;uniform float age,distanceAlong,element;varying vec2 st;
        void main(){
          float u=st.x,w=abs(st.y);
          float brush=sin(st.x*25.+age*31.)*.021+sin(47.*st.x-age*47.)*.021;
          float seam=abs(w-.18-brush);
          float ridge=1.-smoothstep(.015,.039,seam);
          float gleam=exp(-w*18.);
          float cut=1.-smoothstep(.04,.075,w);
          float pen=sin(33.*u+26.*w-age*36.+sin(49.*u)*2.3)*.5+.5;
          float flow=pow(pen,8.)*(1.-smoothstep(.15,.89,w));
          float strength=max(cut+gleam,.34*exp(-4.*w)+ridge*.71+.35*flow);
          vec2 uv=vec2(.5+.5*u-.14*age,.5+.61*st.y+.064*sin(26.*u-age*21.)*w);
          vec4 ink=texture2D(wash,uv);
          strength=max(strength,ink.a);
          float alpha=strength*(1.-smoothstep(.68,1.,abs(u)))*(1.-smoothstep(57.,65.,distanceAlong));
          if(alpha<.005)discard;
          vec3 tint=mix(vec3(.051,.47,1.),vec3(1.,.146,.008),element);
          vec3 glow=mix(vec3(.29,1.,1.),vec3(1.,.76,.039),element);
          vec3 color=tint*.75+glow*(.39+ridge*.72+flow*.98)+vec3(1.38)*gleam;
          color=mix(color,ink.rgb+gleam*.67,ink.a*.97);
          gl_FragColor=vec4(color,min(.99,alpha));
        }`,
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return mesh;
  }
  function create(scene, city, physics, enemies, events) {
    const active = [],
      pool = [makeFront()];
    function launch(path) {
      const mesh = pool.pop() || makeFront();
      mesh.position.copy(path.eye);
      const basis = new THREE.Matrix4().makeBasis(path.axis, path.normal, path.view.clone().negate());
      mesh.quaternion.setFromRotationMatrix(basis);
      const uniforms = mesh.material.uniforms;
      uniforms.element.value = path.phase === 1 ? 1 : 0;
      uniforms.wash.value = events.texture[+uniforms.element.value];
      uniforms.distanceAlong.value = 0.67;
      uniforms.age.value = 0;
      scene.add(mesh);
      const shot = {
        mesh,
        path,
        age: 0,
        travel: 0,
        targets: new Set(),
        flying: new Set(physics.pieces),
        building: undefined,
      };
      active.push(shot);
    }
    function drop(i) {
      const shot = active[i];
      shot.mesh.removeFromParent();
      pool.push(shot.mesh);
      active.splice(i, 1);
    }
    function reset() {
      while (active.length) drop(active.length - 1);
    }
    function depth(path, p) {
      return path.view.dot(p) - path.view.dot(path.eye);
    }
    function update(dt) {
      if (dt <= 0) return;
      for (let k = active.length - 1; k >= 0; k--) {
        const shot = active[k],
          { mesh, path, targets, flying } = shot;
        const prev = shot.travel;
        shot.age += dt;
        shot.travel += dt * 107;
        const u = mesh.material.uniforms;
        u.distanceAlong.value = shot.travel;
        u.age.value = shot.age;
        if (!shot.cut) city.prepare(shot, reach);
        for (const e of [...enemies]) {
          const z = depth(path, e.root.position);
          if (targets.has(e) || z < prev - 1.8 || z > shot.travel + 1.82 || z > 19.8) continue;
          const touched = new Set();
          const hit = Chord.Section.trace(e.root, path, 18, undefined, touched);
          if (!hit || depth(path, hit.point) > shot.travel + 0.04 || depth(path, hit.point) < prev - 0.34)
            continue;
          targets.add(e);
          if (events.actor(e, hit, path, touched)) {
            shot.stopped = true;
            break;
          }
        }
        if (shot.stopped) {
          drop(k);
          continue;
        }
        for (const chunk of flying) {
          if (!physics.pieces.includes(chunk)) {
            flying.delete(chunk);
            continue;
          }
          if (!chunk.wood && chunk.age > 1.4) {
            flying.delete(chunk);
            continue;
          }
          const z = depth(path, chunk.root.position);
          if (z < prev - chunk.extent || z > shot.travel + chunk.extent) continue;
          const hit = Chord.Section.trace(chunk.root, path, reach);
          if (!hit || depth(path, hit.point) > shot.travel + 0.15 || depth(path, hit.point) < prev - 1.4)
            continue;
          flying.delete(chunk);
          if (!chunk.wood && shot.shards >= 2) continue;
          const pair = physics.recut(chunk, path);
          if (pair) {
            if (!chunk.wood) shot.shards = (shot.shards || 0) + 1;
            events.fragment(hit, path, chunk, pair);
          }
        }
        const b = shot.building;
        if (b && !shot.cut && depth(path, b.point) <= shot.travel + 0.06) {
          shot.cut = true;
          // A simultaneous second swing may have removed this instance.
          if (b.stump ? city.stumps.includes(b.stump) : b.room?.g && !b.part.gone) {
            const part = city.cut(b, path, shot.plan);
            if (part) events.building(b, path, part);
          }
        }
        if (shot.travel >= reach) drop(k);
      }
    }
    return { launch, update, reset, active };
  }
  return { line, create, reach };
})();
