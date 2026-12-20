/* Pick splinter and dust origins from the new wood caps, in the posed
   assembly. This also works on a rotating, already severed roof. */
Chord.Debris = (() => {
  const {
    BufferGeometry,
    Float32BufferAttribute,
    InstancedMesh,
    ShaderMaterial,
    PlaneGeometry,
    DoubleSide,
    Matrix4,
    Quaternion,
    Color,
  } = THREE;
  const { vec, seeded } = Chord.Atelier;
  function boundary(root, plane) {
    const sites = [],
      p = vec();
    root.updateWorldMatrix(true, true);
    for (const mesh of root.children) {
      const { position, surface } = mesh.geometry.attributes;
      for (let j = 0; j < position.count; j++) {
        if (surface.getX(j) !== 28) continue;
        p.fromBufferAttribute(position, j).applyMatrix4(mesh.matrixWorld);
        // Exclude the other faces exposed in an earlier cut.
        if (Math.abs(plane.distanceToPoint(p)) < 0.00006) sites.push(p.clone());
      }
    }
    return sites;
  }
  function create(scene) {
    const rand = seeded(43786),
      splinters = [],
      dust = [];
    const prism = new BufferGeometry();
    prism.setAttribute(
      "position",
      new Float32BufferAttribute(
        [
          -0.65, -0.29, -0.43, -0.43, 0.52, -0.56, -0.58, 0.28, 0.37, -0.56, -0.48, 0.51, 0.39, -0.31, -0.39,
          0.71, 0.29, -0.23, 0.41, 0.27, 0.46, 0.32, -0.39, 0.37,
        ],
        3,
      ),
    );
    prism.setIndex([
      0, 1, 2, 0, 2, 3, 4, 7, 5, 7, 6, 5, 3, 2, 6, 6, 7, 3, 1, 5, 6, 1, 6, 2, 0, 4, 1, 1, 4, 5, 3, 7, 4, 3, 4,
      0,
    ]);
    const chipMaterial = new ShaderMaterial({
      side: DoubleSide,
      vertexShader: `varying vec3 w,info;
        void main(){
          vec4 p=instanceMatrix*vec4(position,1.);
          w=p.xyz;info=instanceColor;gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader: `varying vec3 w,info;
        void main(){
          vec3 n=normalize(cross(dFdx(w),dFdy(w)));
          float face=.36+.37*abs(n.x)+.48*abs(n.y);
          vec3 col=mix(vec3(.22,.043,.017),vec3(.81,.49,.19),info.r);
          col=col*face+info.g*vec3(1.,.54,.11);
          gl_FragColor=vec4(col,1.);
        }`,
    });
    const cloudMaterial = new ShaderMaterial({
      depthWrite: false,
      transparent: true,
      side: DoubleSide,
      vertexShader: `varying vec2 st;varying vec3 info;
        void main(){
          vec4 p=viewMatrix*instanceMatrix[3];
          st=2.*uv-1.;info=instanceColor;
          p.xy+=position.xy*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `varying vec2 st;varying vec3 info;
        float hash(vec2 x){
          vec3 p=fract(x.xyx*vec3(.1031,.1030,.0973));
          p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
        }
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        void main(){
          float d=dot(st,st);
          if(d>=1.)discard;
          vec2 p=st*2.4+info.r*43.+vec2(info.b*.5,info.b*1.36);
          float cloud=.56*noise(p)+.26*noise(p*2.16)+.18*noise(p*5.1);
          float alpha=(1.-smoothstep(.04,.96,d))*(.06+.94*cloud*cloud)*info.g;
          vec3 soot=mix(vec3(.066,.032,.062),vec3(.449,.243,.137),cloud);
          vec3 hot=vec3(1.,.53,.203)*(.46+.6*cloud);
          gl_FragColor=vec4(mix(hot,soot,smoothstep(.031,.43,info.b)),alpha);
        }`,
    });
    function batch(geometry, material, count) {
      const mesh = new InstancedMesh(geometry, material, count);
      mesh.setColorAt(0, new Color());
      mesh.count = 0;
      mesh.frustumCulled = false;
      if (material.transparent) mesh.renderOrder = 3;
      scene.add(mesh);
      return mesh;
    }
    const shards = batch(prism, chipMaterial, 420),
      smoke = batch(new PlaneGeometry(1, 1), cloudMaterial, 112);
    const matrix = new Matrix4(),
      q = new Quaternion(),
      c = new Color(),
      size = vec();
    function burst(chunk, path) {
      const sites = boundary(chunk.root, path.plane);
      if (!sites.length) return;
      const scale = Math.min(2.8, Math.max(0.21, 0.185 * chunk.extent));
      const n = Math.min(189, Math.ceil(26 + scale * 54));
      for (let j = 0; j < n; j++) {
        const p = sites[Math.floor(rand() * sites.length)].clone();
        const axis = vec(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
        const v = axis
          .clone()
          .multiplyScalar((1.9 + rand() * 2.55) * scale)
          .addScaledVector(path.axis, (rand() - 0.38) * 3.6 * scale)
          .addScaledVector(path.normal, (rand() - 0.5) * 3.1 * scale);
        v.y += 1.24;
        const hue = rand(),
          span = (0.08 + rand() ** 2 * 0.33) * scale;
        splinters.push({ p, v, axis, age: 0, hue, ttl: 0.74 + rand() * 1.13, span });
        if (j % 4 === 0)
          dust.push({
            p: p.clone(),
            v: v.clone().multiplyScalar(0.46),
            age: 0,
            hue,
            ttl: 0.94 + rand() * 0.83,
            span: (1 + rand() * 1.43) * scale,
          });
      }
    }
    function update(dt) {
      if (dt <= 0) return;
      for (const [list, mesh] of [
        [splinters, shards],
        [dust, smoke],
      ]) {
        if (!list.length && !mesh.count) continue;
        const cloud = list === dust;
        mesh.count = 0;
        for (let j = list.length - 1; j >= 0; j--) {
          const a = list[j];
          a.age += dt;
          const t = a.age / a.ttl;
          if (t >= 1 || mesh.count === mesh.instanceMatrix.count) {
            list.splice(j, 1);
            continue;
          }
          a.v.y += dt * (cloud ? 1.29 : -15.11);
          a.v.multiplyScalar(Math.exp(-dt * (cloud ? 3.4 : 0.38)));
          a.p.addScaledVector(a.v, dt);
          if (cloud) {
            const w = a.span * (0.34 + Math.sqrt(t));
            size.set(w * 1.15, w * 0.79, 1);
            q.identity();
            c.setRGB(a.hue, 0.66 * Math.sin(Math.PI * t ** 0.54) * (1 - t), t);
          } else {
            q.setFromAxisAngle(a.axis, (a.hue * 18 + 6) * a.age + 6 * a.hue);
            const w = a.span * (1 - THREE.MathUtils.smoothstep(t, 0.69, 1));
            size.set(w, 0.07 * w, 0.21 * w);
            c.setRGB(a.hue, Math.exp(-a.age * 6), 0);
          }
          mesh.setMatrixAt(mesh.count, matrix.compose(a.p, q, size));
          mesh.setColorAt(mesh.count++, c);
        }
        mesh.instanceColor.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
      }
    }
    function reset() {
      shards.count = smoke.count = splinters.length = dust.length = 0;
    }
    return { burst, update, reset };
  }
  return { create, boundary };
})();
