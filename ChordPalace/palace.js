// Three.js r180. Keep the render loop and streamed city offline-capable.
(async () => {
  "use strict";
  await RAPIER.init();
  function mergeShells(i, e, distant) {
    let t = [],
      n = [],
      s = [],
      r = [],
      o = [],
      a = new THREE.Vector3(),
      l = new THREE.Vector3();
    for (let h = 0; h < i.length; h++) {
      let u = i[h];
      if (!u.shell || e?.has(h)) continue;
      // At 120m a 10cm lattice projects to less than a pixel. Keep
      // lit paper, broad roofs and silhouettes. A beam that can be
      // targeted is always part of the high-detail collision geometry.
      if (distant && !u.lantern && ![4, 5, 9, 21, 23].includes(u.code[0])) {
        const m = u.matrix.elements;
        const x = m[0] ** 2 + m[1] ** 2 + m[2] ** 2,
          y = m[4] ** 2 + m[5] ** 2 + m[6] ** 2,
          z = m[8] ** 2 + m[9] ** 2 + m[10] ** 2;
        if (Math.max(x * y, x * z, y * z) < 12.25) continue;
      }
      let f = u.lantern ? (distant ? farLantern : shellLantern) : shellBox,
        p = f.attributes,
        g = t.length / 3;
      for (let _ = 0; _ < p.position.count; _++)
        (a.fromBufferAttribute(p.position, _).applyMatrix4(u.matrix),
          l.fromBufferAttribute(p.normal, _).transformDirection(u.matrix),
          t.push(a.x, a.y, a.z),
          n.push(l.x, l.y, l.z),
          s.push(p.uv.getX(_), p.uv.getY(_)),
          r.push(...u.code));
      for (let _ of f.index.array) o.push(g + _);
    }
    let c = new THREE.BufferGeometry();
    for (let [h, u, f] of [
      ["position", t, 3],
      ["normal", n, 3],
      ["uv", s, 2],
      ["surface", r, 3],
    ])
      c.setAttribute(h, new THREE.Float32BufferAttribute(u, f));
    return (c.setIndex(o), c.computeBoundingSphere(), c);
  }
  function streamRooms(i, e, t, n, s, r, o) {
    let a = new Map(),
      l = new Map(),
      c = new THREE.Frustum(),
      h = new THREE.Matrix4(),
      u = new THREE.Sphere(),
      f = new THREE.Matrix4(),
      p = new THREE.Vector3(1, 1, 1),
      g = new THREE.ShaderMaterial({
        uniforms: e.uniforms,
        side: THREE.FrontSide,
        defines: { ROOM_BATCH: 1 },
        vertexShader: e.vertexShader,
        fragmentShader: e.fragmentShader,
      });
    function _(E, distant) {
      let M = o.get(E.id),
        C = (M ? E.id + "|" + M.size : E.plan) + (distant ? "|far" : ""),
        w = l.get(C);
      if (!w) {
        let I = n(E);
        ((w = { geometry: mergeShells(I, M, distant), visible: [], key: C, mesh: null, cut: !!M }),
          l.set(C, w));
      }
      return w;
    }
    let m = "";
    function d(E) {
      let M = Math.round(E.x / 18),
        C = Math.round(E.y / 13),
        w = Math.round(E.z / 18),
        I = [M, C, w].join();
      if (m === I) return;
      m = I;
      let D = 18,
        b = Math.ceil((viewDistance + D + 28) / 18),
        S = Math.ceil((viewDistance + D + 28) / 13);
      for (let [L, B] of a)
        Math.hypot((B.i - M) * 18, (B.j - C) * 13, (B.k - w) * 18) > viewDistance + r(B.kind) + D + 9 &&
          a.delete(L);
      for (let L = M - b; L <= M + b; L++)
        for (let B = w - b; B <= w + b; B++) {
          let G = ((L - M) * 18) ** 2 + ((B - w) * 18) ** 2;
          if (!(G > (viewDistance + D + 28) ** 2))
            for (let q = C - S; q <= C + S; q++) {
              let J = s(L, q, B);
              if (!J || G + ((q - C) * 13) ** 2 > (viewDistance + D + r(J)) ** 2) continue;
              let Z = [L, q, B].join();
              a.has(Z) || a.set(Z, t(L, q, B, J));
            }
        }
    }
    function T(E, M, C) {
      (E.updateMatrixWorld(),
        c.setFromProjectionMatrix(h.multiplyMatrices(E.projectionMatrix, E.matrixWorldInverse)));
      for (let w of l.values()) w.visible.length = 0;
      for (let w of a.values()) {
        if (
          M.has(w.id) ||
          (u.center.copy(w.center),
          (u.radius = r(w.kind)),
          E.position.distanceToSquared(w.center) > (viewDistance + u.radius) ** 2 || !c.intersectsSphere(u))
        )
          continue;
        const distance = E.position.distanceToSquared(w.center);
        if (distance > (economy ? 159 : 198) ** 2) continue;
        C(w);
        // Small hysteresis prevents alternating batches at a boundary.
        w.distant = distance > ((economy ? 94 : 117) + (w.distant ? -4 : 4)) ** 2;
        _(w, w.distant).visible.push(w);
      }
      for (let w of l.values()) {
        let I = w.visible.length;
        if (!I) {
          (w.mesh && (w.mesh.visible = !1),
            w.cut && (w.mesh && (i.remove(w.mesh), w.mesh.dispose()), w.geometry.dispose(), l.delete(w.key)));
          continue;
        }
        if (!w.mesh || w.mesh.instanceMatrix.count < I) {
          w.mesh && (i.remove(w.mesh), w.mesh.dispose());
          let b = 2 ** Math.ceil(Math.log2(Math.max(8, I))),
            S = new THREE.InstancedMesh(w.geometry, g, b);
          ((S.frustumCulled = !1),
            S.instanceMatrix.setUsage(THREE.DynamicDrawUsage),
            (S.renderOrder = 1),
            i.add(S),
            (w.mesh = S));
        }
        let D = w.mesh;
        ((D.visible = !0),
          (D.count = I),
          w.visible.forEach((b, S) => {
            (f.compose(b.pose.p, b.pose.q, p), D.setMatrixAt(S, f));
          }),
          (D.instanceMatrix.needsUpdate = !0));
      }
    }
    return { cells: a, batches: l, update: d, draw: T };
  }
  const farLantern = new THREE.LatheGeometry(
    [new THREE.Vector2(0.32, -0.5), new THREE.Vector2(0.51, 0), new THREE.Vector2(0.32, 0.5)],
    5,
  );
  var viewDistance, detailDistance, shellBox, shellLantern;
  ((viewDistance = 210),
    (detailDistance = 68),
    (shellBox = new THREE.BoxGeometry()),
    (shellLantern = new THREE.LatheGeometry(
      [0, 0.33, 0.67, 1].map(
        (i) => new THREE.Vector2(0.31 + 0.2 * Math.pow(Math.sin(Math.PI * i), 0.69), i - 0.5),
      ),
      6,
    )));
  function synthesizeString(i, e, t = 0) {
    let n = Math.floor(i * 3.15),
      s = new Float32Array(n),
      r = (e * 65536 + t * 113) >>> 0;
    function o() {
      return ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0), r / 2147483648 - 1);
    }
    let a = Math.PI * 2;
    function l(m, d, T) {
      let E = Math.exp(-1 / (i * d)),
        M = 2 * E * Math.cos((a * m) / i),
        C = E * E,
        w = 0,
        I = 0;
      return (D) => {
        let b = D + M * w - C * I;
        return ((I = w), (w = b), T * (w - I));
      };
    }
    let c = [
        l(188, 0.048, 0.094),
        l(402, 0.039, 0.132),
        l(679, 0.026, 0.131),
        l(1104, 0.018, 0.105),
        l(1750, 0.011, 0.073),
        l(2930, 0.007, 0.045),
      ],
      h = Array.from({ length: 18 }, (m, d) => {
        let T = d + 1;
        return {
          phase: 0,
          step: (a * e * T * Math.sqrt(1 + 65e-6 * T * T)) / i,
          mag: Math.sin(T * (0.46 + t * 0.05)) * Math.pow(T, -0.89),
          decay: Math.exp(-(1.32 + 0.46 * T) / i),
        };
      }),
      u = 0,
      f = 0,
      p = 0,
      g = 0.001,
      _ = 0;
    for (let m = 0; m < n; m++) {
      let d = m / i,
        T = o();
      p += 0.22 * (T - p);
      let E =
        1 +
        0.014 * Math.exp(-d * 43) +
        0.0038 * Math.sin(32 * d) * Math.min(1, d * 6) +
        0.027 * Math.exp(-Math.pow((d - 0.245) * 10, 2)) * (t === 2 ? 1 : 0.12);
      f += (a * e * E) / i;
      let M = 0;
      for (let B of h) ((B.phase += B.step * E), (B.mag *= B.decay), (M += Math.sin(B.phase) * B.mag));
      let C = Math.max(0, Math.sin(f + 0.28 * Math.sin(f * 2)) - 0.69),
        w = (C * C * 7 + 0.1) * Math.exp(-d * 2.48) * (0.62 * (T - p) + 0.35 * Math.sin(9.991 * f)),
        I = T * Math.exp(-d * 148) * 1.35 + (T - p) * 0.48 * Math.exp(-d * 45),
        D = d > 0.025 ? Math.exp(-(d - 0.025) * 109) * (Math.sin(1257 * (d - 0.025)) * 0.52 + p * 0.72) : 0,
        b = I + D + 0.35 * w + 0.42 * (M - u);
      u = M;
      let S = 0;
      for (let B of c) S += B(b);
      let L =
        0.45 * S +
        0.52 * M +
        0.27 * w +
        0.28 * D +
        0.2 * I +
        0.062 * Math.sin(f * 1.498) * Math.exp(-d * 1.96);
      ((_ += (L - _) * 0.004),
        (s[m] = Math.tanh((L - _) * 1.62) * Math.min(1, d * 2400) * Math.min(1, (n - m) / (0.12 * i))),
        (g = Math.max(g, Math.abs(s[m]))));
    }
    for (let m = 0; m < n; m++) s[m] *= 0.77 / g;
    return s;
  }

  var ui = (i) => document.querySelector(i),
    canvas = ui("canvas"),
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: !1,
      powerPreference: "high-performance",
    }),
    scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(67, 1, 0.045, 268),
    vec = (...i) => new THREE.Vector3(...i),
    mat4 = () => new THREE.Matrix4(),
    quat = () => new THREE.Quaternion(),
    axisX = vec(1, 0, 0),
    axisY = vec(0, 1, 0),
    axisZ = vec(0, 0, 1),
    pi = Math.PI,
    tau = pi * 2,
    clamp = THREE.MathUtils.clamp,
    ease = (i) => THREE.MathUtils.smoothstep(i, 0, 1),
    colourTarget = new THREE.WebGLRenderTarget(1, 1, {
      samples: 4,
      generateMipmaps: !0,
      minFilter: THREE.LinearMipmapLinearFilter,
    }),
    gradePass = new THREE.Scene(),
    screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    exposure = { value: 1 },
    timeUniform = { value: 0 },
    pulseUniform = { value: 0 },
    hazeEnd = viewDistance,
    sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
      samples: 4,
    }),
    fogPass = new THREE.Scene(),
    fogUniforms = {
      image: { value: sceneTarget.texture },
      depth: { value: sceneTarget.depthTexture },
      invProjection: { value: camera.projectionMatrixInverse },
      viewWorld: { value: camera.matrixWorld },
      time: timeUniform,
      pulse: pulseUniform,
      farHaze: { value: hazeEnd },
      nearDuel: { value: 0 },
      economy: { value: !1 },
    };
  // Integrate light scattered through openings above the chasm. Preserve
  // the nearest figures and use the actual room depth to occlude rays.
  const scattering = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const shaftScene = new THREE.Scene();
  const shaftSource = { value: new THREE.Vector3() };
  const horizon = vec(-1, 0.158, -0.166).normalize();
  shaftScene.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: {
          depth: fogUniforms.depth,
          image: fogUniforms.image,
          invProjection: fogUniforms.invProjection,
          well: shaftSource,
        },
        depthWrite: false,
        depthTest: false,
        vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `
        uniform sampler2D depth,image;
        uniform mat4 invProjection;
        uniform vec3 well;
        varying vec2 st;
        float distanceZ(vec2 p){
          float x=texture(depth,p).r*2.-1.;
          return 1./max(.0001,invProjection[2].w*x+invProjection[3].w);
        }
        void main(){
          vec2 v=well.xy-st;
          float fall=clamp(1.-1.42*dot(v,v),0.,1.)*well.z;
          if(fall<.001){gl_FragColor=vec4(0.);return;}
          float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          float trans=0.;
          for(int i=0;i<18;i++){
            float u=(float(i)+jitter)/18.;
            vec2 uv=st+v*u*.76;
            vec3 color=texture2D(image,uv).rgb;
            float open=smoothstep(16.,119.,distanceZ(uv));
            float lamp=smoothstep(.48,.95,color.r+.21*color.g);
            trans+=max(open,lamp*.7)*(1.-u*.5);
          }
          gl_FragColor=vec4(vec3(1.,.482,.146)*(trans/13.5)*fall,1.);
        }`,
      }),
    ),
  );
  fogUniforms.lightDust = { value: scattering.texture };
  function scatter() {
    if (economy) return;
    const dir = horizon.clone().applyQuaternion(camera.quaternion.clone().invert());
    const w = shaftSource.value;
    const strength = THREE.MathUtils.smoothstep(-dir.z, 0.48, 0.91);
    dir.applyMatrix4(camera.projectionMatrix);
    w.set(dir.x * 0.5 + 0.5, dir.y * 0.5 + 0.5, strength);
    renderer.setRenderTarget(scattering);
    renderer.render(shaftScene, screenCamera);
  }
  fogPass.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: fogUniforms,
        depthWrite: !1,
        depthTest: !1,
        vertexShader: `uniform mat4 invProjection,viewWorld;
 varying vec2 st;varying vec3 unprojected;
 void main(){
 st=uv;
 vec4 v=invProjection*vec4(position.xy,0.,1.);
 unprojected=mat3(viewWorld)*(v.xyz/-v.z);
 gl_Position=vec4(position.xy,0.,1.);
 }`,
        fragmentShader: `
 uniform sampler2D depth,image,lightDust;
 uniform float time,farHaze,pulse,echoAge,nearDuel;
 uniform vec3 echoOrigin;

 uniform mat4 viewWorld,invProjection;
 uniform bool economy;
 varying vec2 st;varying vec3 unprojected;
 float viewZ(vec2 uv){
  float z=texture(depth,uv).r*2.-1.;
  return 1./max(.0001,invProjection[2].w*z+invProjection[3].w);
 }
 float random(vec2 x){
  vec3 p=fract(x.xyx*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float valueNoise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(random(i),random(i+vec2(1,0)),f.x),mix(random(i+vec2(0,1)),random(i+1.),f.x),f.y);
 }
 // Estimate short-range contact shading by comparing pairs across the
 // current pixel. Opposing slopes cancel on an uninterrupted surface.
 vec2 shading(float z){
  vec2 pixel=1./vec2(textureSize(depth,0));
  vec2 sum=vec2(0.);
  float r=clamp(.112*float(textureSize(depth,0).y)/z,3.,24.);
  vec2 dir=vec2(.93,.367);
  for(int i=0;i<6;i++){
   float dist=i<2?1.18:(i<4?r*.38:r);
   vec2 du=dir*pixel*dist;
   vec2 dz=vec2(viewZ(st-du),viewZ(st+du))-z;
   vec2 mask=1.-smoothstep(vec2(.13),vec2(.64),abs(dz));
   float slope=dot(mask,dz);
   sum.x+=smoothstep(.008,.082,-slope);
   if(i<2)sum.y+=smoothstep(.021,.11,max(dz.x,dz.y)/z);
   dir=mat2(.38268,.92388,-.92388,.38268)*dir;
  }
  return sum*vec2(.054,.135);
 }
 void main(){
  vec3 ray=normalize(unprojected);
  float z=viewZ(st);
  float distanceToEye=z*length(unprojected);
  float d=min(distanceToEye,farHaze);
  vec3 eye=viewWorld[3].xyz;
  vec3 mid=eye+ray*d*.56;
  vec2 uv=vec2(mid.x*.061+mid.z*.032+time*.019,mid.y*.116+mid.z*.018);
  float haze=valueNoise(uv)*.68+valueNoise(uv*2.13+6.8)*.32;
  float r=d/farHaze;
  // Distance affects contrast and colour, never the identity behind a wall.
  float amber=pow(max(dot(ray,normalize(vec3(-1.,-.16,-.065))),0.),12.);
  float transmittance=exp(-pow(d*.00635,1.87))*(1.-smoothstep(.78,1.,r));
  vec3 air=mix(vec3(.102,.072,.142),vec3(.82,.306,.064),amber);
  air+=vec3(.38,.292,.103)*amber*smoothstep(80.,205.,d);
  air*=.84+.24*haze;
  vec4 sampleAt=texture(image,st);vec3 color=sampleAt.rgb;
  // Solid actor pixels carry a coverage code in the resolved alpha.
  // Draw a variable-width ink contour on the far side only. Do not
  // blanket the fine interior detail of the irises or patterned cloth.
  if(!economy&&d<18.&&sampleAt.a>.37){
    vec2 du=1./vec2(textureSize(image,0));
    float w=clamp(.00117/du.y,.96,1.83);
    vec2 ex=vec2(w*du.x,0.),ey=vec2(0.,w*du.y);
    float lo=min(min(texture(image,st-ex).a,texture(image,st+ex).a),
                 min(texture(image,st-ey).a,texture(image,st+ey).a));
    float ink=smoothstep(.069,.611,sampleAt.a-lo);
    color=mix(color,vec3(.052,.025,.079),ink*.77);
  }
  if(!economy&&nearDuel>.02&&d>4.){
    float far=smoothstep(4.,17.,d)*nearDuel;
    vec2 texel=1./vec2(textureSize(image,0));
    float radius=clamp(texel.x/texel.y,.5,1.)*.0031/texel.y;
    vec3 sum=color*2.;
    for(int i=0;i<8;i++){
      float a=float(i)*2.39996;
      sum+=texture(image,st+vec2(cos(a),sin(a))*radius*sqrt(float(i)+.5)*.36*texel).rgb;
    }
    color=mix(color,sum*.1,.96*far);
    color*=1.-.105*far;
  }
  if(!economy&&d<32.){
   vec2 ink=shading(z)*(1.-smoothstep(16.,32.,d));
   color*=1.-(ink.x*vec3(1.,1.11,1.08)+ink.y)*(1.-.65*smoothstep(.38,1.,color.r));
  }
  color=mix(air,color,transmittance);
  if(!economy){
    vec3 beams=texture2D(lightDust,st).rgb;
    float mask=smoothstep(2.4,19.,d)*(.33+.34*haze);
    color+=beams*mask*vec3(.34,.29,.32)*(1.-color*.62);
    float high=smoothstep(.04,.8,ray.y);
    color+=vec3(.043,.064,.123)*high*smoothstep(32.,121.,d);
  }

  // Warm reflected colour in the air, not a full-screen white wash.
  float dapple=pow(max(0.,dot(ray,normalize(vec3(-1.,-.3,-.04)))),26.);
  color+=vec3(.092,.018,.001)*dapple*smoothstep(8.,58.,d);
  if(echoAge<1.65 && d<155.){
   float radius=distance(eye+ray*d,echoOrigin);
   float lag=radius-33.*echoAge-24.*echoAge*echoAge;
   float width=.095+.011*radius;
   float rim=exp(-abs(lag)/width)+.54*exp(-abs(lag+2.4)/width);
   float fade=smoothstep(0.,.1,echoAge)*(1.-smoothstep(.92,1.65,echoAge));
   vec3 wave=vec3(1.,.83,.4)*rim+vec3(.58,.186,.035)*exp(-abs(lag)/4.6);
   color+=wave*fade*(1.-color*.61)*mix(.58,1.,smoothstep(3.,14.,d));
  }
  gl_FragColor=vec4(color,1.);
 }`,
      }),
    ),
  );
  const focusUniform = { value: 0 },
    impactUniform = { value: 0 };
  gradePass.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: {
          focus: focusUniform,
          shock: impactUniform,
          source: { value: colourTarget.texture },
          clock: timeUniform,
          pulse: pulseUniform,
          exposure: exposure,
        },
        vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: `uniform sampler2D source;uniform float clock,pulse,exposure,focus,shock;varying vec2 v;
 void main(){
 vec3 a=textureLod(source,v,0.).rgb;
 float radial=dot(v-.5,v-.5);
 if(shock>.001){
   vec2 s=(v-.5)*radial*shock;
   a=(a*4.+textureLod(source,v-s*.43,0.).rgb+textureLod(source,v-s*.84,1.).rgb+textureLod(source,v-s*1.4,1.).rgb)/7.;
 }
 vec3 b=textureLod(source,v,2.6).rgb;
 vec3 c=textureLod(source,v,4.2).rgb;
 vec3 d=textureLod(source,v,5.9).rgb;
 vec3 glow=max(vec3(0.),b-.39)*.21+max(vec3(0.),c-.31)*.25+d*d*.32;
 vec2 r=v-.5;
 float vignette=1.-dot(r,r)*.75;
 vec3 color=(a+glow*vec3(1.06,.76,.51)*(1.+pulse*.73))*vignette;
 color=mix(color,1.-.23*exp(-max(color-.77,0.)/.23),step(.77,color));
 color+=vec3(.004,.008,.018)*max(0.,1.-color.r*3.);
 color=pow(max(color,vec3(.0)),vec3(.913/exposure));
 color+=color*(1.-color)*.091;
 color=mix(color,color*color*(3.-2.*color),.19);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 float gray=dot(color,vec3(.267,.62,.113));
 color=mix(color,color*.53+gray*vec3(.26,.45,.59),focus*min(1.,radial*3.4+.25));
 color+=vec3(.037,.14,.20)*focus*radial;
 gl_FragColor=vec4(color+grain*.021,1.);
 }`,
      }),
    ),
  );
  var economy = !1;
  // Keep combat pacing on integrated GPUs. Lower the internal colour
  // buffer in steps only when the actual frame interval warrants it.
  // Input, guide and the cut plane always use CSS viewport dimensions.
  let renderScale = 1,
    budgetFrames = 0,
    budgetMiss = 0,
    stable = 0;
  function adapt(interval) {
    if (economy || document.hidden || !document.hasFocus() || interval <= 0 || interval > 0.12) return;
    budgetMiss += interval > 0.036 ? 1 : 0;
    if (++budgetFrames < 52) return;
    let next = renderScale;
    if (budgetMiss >= 10) {
      next = Math.max(0.65, renderScale - 0.1);
      stable = 0;
    } else if (budgetMiss <= 1 && ++stable >= 7) {
      next = Math.min(1, renderScale + 0.05);
      stable = 0;
    } else if (budgetMiss > 1) stable = 0;
    budgetFrames = budgetMiss = 0;
    if (Math.abs(renderScale - next) > 0.001) {
      renderScale = next;
      resize();
    }
  }
  function resize() {
    sceneTarget.samples = economy ? 2 : 4;
    colourTarget.samples = economy ? 0 : (devicePixelRatio >= 1.7 ? 2 : 4);
    (renderer.setPixelRatio(
      Math.min(
        economy ? 1 : 2,
        economy ? devicePixelRatio : Math.max(1.22, devicePixelRatio),
        (economy ? 1280 : 3040) / innerWidth,
        Math.sqrt((economy ? 1050000 : 4520000) / (innerWidth * innerHeight)),
      ) * (economy ? 1 : renderScale),
    ),
      renderer.setSize(innerWidth, innerHeight, !1));
    let i = renderer.getDrawingBufferSize(new THREE.Vector2());
    (sceneTarget.setSize(i.x, i.y),
      colourTarget.setSize(i.x, i.y),
      scattering.setSize(Math.ceil(i.x * 0.25), Math.ceil(i.y * 0.25)),
      (camera.aspect = innerWidth / innerHeight),
      camera.updateProjectionMatrix());
    ui("#resolution").textContent = i.x + " × " + i.y;
  }
  window.onresize = resize;
  resize();
  var seed = 423;
  function random() {
    return ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), seed / 4294967296);
  }
  function hashCell(i, e, t) {
    let n = Math.imul(i + 83, 73856093) ^ Math.imul(e - 11, 19349663) ^ Math.imul(t + 45, 83492791);
    return Math.imul(n ^ (n >>> 16), 2146121005) >>> 0;
  }
  function paintingTexture() {
    let i = document.createElement("canvas");
    i.width = i.height = 512;
    let e = i.getContext("2d"),
      t = e.createImageData(512, 512);
    for (let r = 0; r < 512; r++)
      for (let o = 0; o < 512; o++) {
        let a = (r * 512 + o) * 4;
        ((t.data[a] = 85 + Math.sin(r * 0.44 + 3 * Math.sin(o * 0.023 + r * 0.16)) * 36 + random() * 93),
          (t.data[a + 1] = random() * 80 + 108),
          (t.data[a + 2] = 0),
          (t.data[a + 3] = 255));
      }
    (e.putImageData(t, 0, 0),
      (e.fillStyle = "#8080cd"),
      e.beginPath(),
      e.arc(354, 125, 62, 0, tau),
      e.fill());
    for (let r = 0; r < 4; r++) {
      (e.beginPath(), e.moveTo(0, 512));
      for (let o = 0; o <= 512; o += 3)
        e.lineTo(
          o,
          230 + 67 * r + 46 * Math.cos(0.017 * o + r * 3) + 13 * Math.sin(o * 0.056 + r) + random() * 10,
        );
      (e.lineTo(512, 512), (e.fillStyle = "rgb(128,125," + (37 + r * 32) + ")"), e.fill());
    }
    function n(r, o, a, l, c) {
      let h = r + Math.cos(a) * l,
        u = o + Math.sin(a) * l;
      if (
        ((e.lineWidth = c * c * 0.48),
        (e.strokeStyle = "#8080ff"),
        e.beginPath(),
        e.moveTo(r, o),
        e.lineTo(h, u),
        e.stroke(),
        c > 1)
      )
        (n(h, u, a - 0.55 + random() * 0.51, l * 0.77, c - 1),
          n(h, u, a + 0.18 + random() * 0.72, l * 0.68, c - 1));
      else
        for (let f = 0; f < 30; f++)
          ((e.fillStyle = "#8080ff"), e.fillRect(h + (random() - 0.5) * 62, u + (random() - 0.5) * 19, 6, 2));
    }
    n(20, 477, -1.2, 106, 7);
    let s = new THREE.CanvasTexture(i);
    return ((s.wrapS = s.wrapT = THREE.RepeatWrapping), s);
  }
  scene.background = new THREE.Color().setRGB(0.055, 0.043, 0.095);
  function paperTexture() {
    let i = document.createElement("canvas");
    ((i.width = 1536), (i.height = 1024));
    let e = i.getContext("2d"),
      t = seed;
    seed = 9973;
    let n = e.createLinearGradient(0, 0, 0, 1024);
    (n.addColorStop(0, "#995327"),
      n.addColorStop(0.42, "#ffd683"),
      n.addColorStop(1, "#b56931"),
      (e.fillStyle = n),
      e.fillRect(0, 0, 1536, 1024));
    for (let a = 0; a < 35e3; a++)
      ((e.fillStyle = random() < 0.5 ? "#ffe48830" : "#683d2219"),
        e.fillRect(random() * 1536, random() * 1024, 1 + random() * 7, 1 + random() * 2));
    function s(a, l, c, h) {
      ((e.fillStyle = h), e.beginPath(), e.arc(a, l, c, 0, tau), e.fill());
    }
    (s(1018, 323, 177, "#ffd37c"), s(1018, 323, 167, "#fff1ae"));
    for (let a = 0; a < 6; a++) {
      let l = random() * 5;
      (e.beginPath(), e.moveTo(0, 1024));
      for (let c = 0; c <= 1536; c += 2) {
        let h =
          445 +
          a * 95 +
          Math.sin(c * 0.005 + l) * 92 +
          Math.sin(c * 0.017 + l * 5) * 27 +
          Math.sin(c * 0.041 + 2) * 8 +
          random() * 5;
        e.lineTo(c, h);
      }
      (e.lineTo(1536, 1024),
        (e.fillStyle = ["#ba743b8e", "#8a502ca3", "#7f3b24aa", "#713323bf", "#542421dd", "#331921"][a]),
        e.fill());
    }
    for (let a = 0; a < 35; a++)
      ((e.fillStyle = "#ffe59938"),
        e.fillRect(random() * 1570 - 320, 300 + random() * 530, 100 + random() * 700, random() * 10));
    function r(a, l, c, h, u) {
      let f = a + Math.cos(c) * h,
        p = l + Math.sin(c) * h;
      if (
        ((e.lineCap = "round"),
        (e.lineWidth = u * u * 0.83),
        (e.strokeStyle = "#2b1515"),
        e.beginPath(),
        e.moveTo(a, l),
        e.quadraticCurveTo((a + f) * 0.5 + h * 0.12, (l + p) * 0.5, f, p),
        e.stroke(),
        u > 1)
      )
        (r(f, p, c - 0.26 - random() * 0.59, h * 0.69, u - 1),
          r(f, p, c + 0.14 + random() * 0.79, h * 0.75, u - 1));
      else
        for (let g = 0; g < 22; g++) {
          let _ = random() * 36,
            m = random() * tau;
          s(
            f + Math.cos(m) * _ * 1.5,
            p + Math.sin(m) * _ * 0.6,
            random() * 6 + 1,
            random() < 0.18 ? "#c96529" : "#3c1a19",
          );
        }
    }
    (r(-90, 932, -1.12, 307, 7), r(1602, 1042, -2.04, 244, 6));
    for (let a = 0; a < 7; a++) {
      let l = 708 + a * 70,
        c = 280 + Math.sin(a * 1.36) * 49 - 7 * a;
      (e.beginPath(),
        e.moveTo(l - 23, c - 9),
        e.quadraticCurveTo(l - 4, c - 7, l, c),
        e.quadraticCurveTo(l + 11, c - 16, l + 25, c - 16),
        (e.strokeStyle = "#391c18"),
        (e.lineWidth = 3),
        e.stroke());
    }
    seed = t;
    let o = new THREE.CanvasTexture(i);
    return ((o.anisotropy = 4), o);
  }
  var lamps = Array.from({ length: 8 }, () => vec(0, -900, 0)),
    woodMaterial = new THREE.ShaderMaterial({
      uniforms: {
        economy: fogUniforms.economy,
        paper: { value: paintingTexture() },
        painting: { value: paperTexture() },
        lamps: { value: lamps },
        clock: timeUniform,
        pulse: pulseUniform,
      },
      side: THREE.DoubleSide,
      vertexShader: `
attribute vec3 surface;
varying vec3 w,n,p,code;varying vec2 tex;
void main(){
 vec4 pt=vec4(position,1.);vec3 N=normal;
 #ifdef ROOM_BATCH
 p=position;pt=instanceMatrix*pt;N=mat3(instanceMatrix)*N;code=surface;
 #elif defined(USE_INSTANCING)
 pt=instanceMatrix*pt;N=mat3(instanceMatrix)*N;code=instanceColor;
 if(code.x>99.){
   code.x-=100.;
   vec3 mid=instanceMatrix[3].xyz;
   float distanceToEye=length((modelMatrix*vec4(mid,1.)).xyz-cameraPosition);
   pt.xyz=mix(pt.xyz,mid,smoothstep(55.,72.,distanceToEye));
 }
 p=pt.xyz;

 #else
 code=surface;p=pt.xyz;
 #endif
 tex=uv;
 w=(modelMatrix*pt).xyz;n=normalize(mat3(modelMatrix)*N);
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
}`,
      fragmentShader:
        Chord.Light.shadow +
        `
uniform float clock,pulse;
uniform sampler2D paper,painting;


uniform vec3 lamps[8];
varying vec3 w,n,p,code;varying vec2 tex;
float line(float a,float size){return 1.-smoothstep(size,size+min(.45,max(.0003,fwidth(a))),abs(fract(a+.5)-.5));}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){

 vec3 delta=w-cameraPosition;float d=length(delta);
 vec3 N=normalize(n),view=normalize(-delta);
 float facing=.45+.32*N.y+.16*N.x+.145*N.z;
 float id=floor(code.x+.5);
 vec2 uv=tex;
 float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 float grain=texture2D(paper,vec2((p.x+p.z)*.22,(p.y+p.z)*.14)).r;
 float paperNoise=texture2D(paper,uv*.76).g;
 float light=0.,gloss=0.;

 if(d<27.&&id!=6.){
  for(int i=0;i<8;i++){
   vec3 L=lamps[i]-w;
   float f=dot(L,L);
   L*=inversesqrt(.001+f);
   light+=(.28+.72*max(0.,dot(L,N)))/(1.+.38*f);
   if(id==7. && N.y>.9){
    float reflection=max(0.,dot(reflect(-view,N),L));
    gloss+=pow(reflection,30.)/(1.+.11*f);
   }

  }
  light*=1.-smoothstep(17.,27.,d);
 }
 float warm=.12+smoothstep(.105,.135,light)*.31+smoothstep(.29,.343,light)*.47+smoothstep(.7,.78,light)*.48;
 float inked=.67+.42*grain;
 float contour=1.-smoothstep(.0,.033,edge);
 vec3 shadow=vec3(.048,.034,.056);
 vec3 ground=vec3(.125,.053,.043);
 vec3 lit=vec3(.49,.173,.051);
 if(id==1.){ground=vec3(.195,.023,.018);lit=vec3(.75,.073,.011);}
 if(id==2.){ground=vec3(.056,.043,.071);lit=vec3(.21,.065,.046);}
 if(id==3.){ground=vec3(.44,.192,.052);lit=vec3(1.,.612,.211);}
 float paint=step(.35,facing)*.12+step(.69,facing)*.16;
 vec3 col=mix(ground,lit,clamp(.55*warm+paint,0.,1.))*inked;
 col=mix(col,shadow,contour*.51);
 if(id==4.||id==5.||id==9.||id==21.){
  vec2 q=uv*vec2(code.y,code.z);
  float grid=max(line(q.x,.029),line(q.y,.029));
  grid=max(grid,line(q.x/4.,.023));
  float fade=1.-smoothstep(66.,161.,d);
  float luma=.42+.41*sin(3.14159*uv.y)+.14*paperNoise;
  float broad=texture2D(paper,uv*vec2(.21,.099)).r;
  luma*=.91+.16*broad;
  float cell=hash(floor(q/vec2(4.,16.))+floor(w.yy*.02));
  float tint=.55+.26*cos(p.x*1.3+p.z*.77)+.19*sin(p.y*2.1);
  vec3 lamp=mix(vec3(.61,.102,.018),vec3(1.45,.94,.34),smoothstep(.03,.89,tint+.13*cell));
  if(id==5.)lamp=vec3(.49,.206,.093);
  if(id==21.)lamp=mix(vec3(.083,.30,.38),vec3(.55,.95,.90),tint);
  if(id==9.){grid=line(q.x/4.,.012);lamp=texture2D(painting,uv).rgb*1.16;}
  float frame=max(1.-smoothstep(.009,.018,edge),grid*fade);
  float penumbra=smoothstep(.0,.33,edge);
  luma*=.73+.27*penumbra;
  if(id==4.||id==21.){
    float lattice=max(line(q.y/4.,.015),line(q.x/4.,.015));
    grid=max(grid,lattice);
    float shade=smoothstep(.4,.93,uv.y)*(.48+.4*sin(uv.x*8.+.6));
    luma*=1.-shade*.41;
  }
  col=mix(lamp*luma*(1.+pulse*.29),vec3(.072,.029,.022)+warm*vec3(.043,.024,.011),frame);
 }
 if(id==6.){
  float rib=line(uv.y*21.,.062);
  float back=max(0.,dot(N,view));
  float c=sin(uv.y*3.14159)*.47+.35+.21*back+.065*paperNoise;
  col=mix(vec3(.86,.106,.019),vec3(1.87,.985,.41),c*c)*(1.-rib*.33);
  if(uv.y<.085||uv.y>.915)col*=.42;
  vec2 seed=vec2(fract(4.*uv.x)-.5,(uv.y-.5)*1.46);
  float r=length(seed),theta=atan(seed.y,seed.x);
  float crest=min(abs(r-.196),abs(r-.165*abs(cos(theta*3.))));
  if(crest<.014)col*=.36+.64*smoothstep(3.,11.,d);
  col*=.86+.14*paperNoise+.12*back;
  
 }
 if(id==7.){
  vec2 plane=vec2(w.x,w.z);
  if(abs(w.z-72.)>8.)plane=plane.yx;
  float k=floor(plane.y*2.59);
  float joint=line(plane.y*2.59,.009)*(1.-smoothstep(.1,.45,fwidth(plane.y*2.59)));
  float g=texture2D(paper,vec2(plane.x*.036,plane.y*.31)).r;
  float gate=step(.4,fract(w.x*.17+w.z*.22));
  float L=.105+smoothstep(.058,.064,light)*.23+smoothstep(.26,.28,light)*.23;
  col=mix(vec3(.053,.039,.078),vec3(.36,.085,.039),L)*(.68+.56*g)*(.91+.14*hash(vec2(k,22.)));
  col+=vec3(.077,.037,.014)*gate*step(.6,L);
  float strip=fract((w.z+w.x*.48)*.74);
  float localLight=step(.09,light)*step(.23,strip)*step(strip,.91);
  col+=vec3(.17,.056,.008)*localLight*(.52+g*.53)*abs(N.y);
  col+=vec3(.94,.45,.116)*gloss*(.048+g*.47)*(1.-smoothstep(14.,26.,d))*(1.+pulse);
  col*=1.-joint*.66;
 }
 if(id==8.){
  float trim=line(uv.x,.018);
  col=mix(vec3(.63,.438,.234)*(.42+.39*paperNoise+.3*light),vec3(.085,.056,.044),trim);
  col*=.91+.09*sin(p.x*141.)*(1.-smoothstep(.4,2.9,fwidth(p.x)*141.));
 }
 if(id==13.){
   vec2 z=w.xz;
   float wave=sin(z.y*17.+clock*1.4+sin(z.x*6.))+cos(z.x*8.-clock*1.1+z.y*4.+2.*sin(z.y*5.+z.x*4.));
   col=vec3(.038,.205,.228)*(.9+.13*wave);
   col+=vec3(.04,.099,.077)*step(.6,sin(wave*4.+w.x));
  col+=vec3(.18,.32,.26)*pow(max(0.,wave*.5),14.);
 }
 if(id==14.){
   vec2 landscape=vec2(uv.x*.5+(p.x>0.? .5:0.),uv.y);
   col=texture2D(painting,landscape).rgb;
   col=vec3(.045,.135,.178)+vec3(.31,.68,.59)*col.g+.034*paperNoise;
  }
 if(id==15.)col=vec3(.038,.152,.125)*(.62+light+facing)*inked;
 if(id==16.)col=vec3(.16,.43,.22)*(.53+facing+.3*light);
 if(id==17.){
  float a=hash(floor(p.yz*vec2(1.74,1.92)));
  col=mix(vec3(.14,.23,.28),vec3(.63,.194,.04),a)*(.43+light+paperNoise);
  if(uv.y>.61&&uv.y<.84&&uv.x>.24&&uv.x<.78)col=vec3(.92,.67,.34);
 }
 if(id==18.){
  col=vec3(.55,.026,.043)*(.78+.22*cos(uv.x*42.)+.21*light);
  vec2 s=(uv-.5)*vec2(1.,1.36);
  float r=length(s);float theta=atan(s.y,s.x);
  if(abs(r-.234)<.009||abs(r-.18*abs(cos(theta*3.)))<.016||edge<.019)col=vec3(.95,.61,.186);
 }
 if(id==19.){
  vec2 fan=vec2((uv.x+code.y)/5.-.5,uv.y-.07);
  float a=atan(fan.y,fan.x);
  col=mix(vec3(.94,.56,.093),vec3(.84,.18,.073),length(fan));
  if(cos(a*33.)>.95)col*=.36;
  if(length(fan)>.83)col=vec3(.12,.025,.046);
 }
 if(id==20.)col=mix(vec3(.235,.08,.445),vec3(.95,.695,.965),code.y*.178+code.z*.089)*(.72+.38*paperNoise);
 if(id==28.){
  float grain=texture2D(paper,uv*.19).r;
  float rings=sin(4.*length(uv*vec2(1.,2.))+.55*grain);
  float age=.56+.27*grain+.055*rings;
  col=vec3(.81,.41,.16)*age*(.78+.61*abs(N.y))+.08*grain;
 }
 if(id==22.){
  vec2 q=tex*code.yz;
  vec2 tile=abs(fract(q)-.5);
  float ring=abs(tile.x+tile.y-.36);
  float knot=1.-smoothstep(.009,.022+fwidth(q.x)*.42,ring);
  float crossBar=max(line(q.x,.035),line(q.y,.035));
  col=mix(vec3(.109,.037,.037),vec3(.44,.179,.042),crossBar);
  col+=vec3(.28,.155,.024)*knot*(1.-smoothstep(.13,.54,fwidth(q.x)));
  col*=1.+light*.65;
 }
 if(id==23.){
  vec2 p=uv-.5;
  float a=atan(p.y,p.x),r=length(p);
  float mark=abs(r-.235)+0.;
  float petals=abs(r-.186*abs(sin(3.*a)));
  col=vec3(.41,.035,.057)*(.83+.15*sin(uv.x*21.))*(1.+.43*light);
  if(min(petals,mark)<.014||abs(uv.y-.067)<.009)col=vec3(.98,.66,.24);
 }
 if(id==10.)col=vec3(1.4,.55,.12)*(.35+.75*grain);
 if(id==4.||id==21.)col*=1.+.18*smoothstep(15.,54.,d);
 if(id==6.)col*=vec3(.96,.9,.68);
 if(d<10.){
   col*=mix(.61,1.,castShadow(w,.00105));
   col+=bounceLight(w,N)*.72;
 }
 gl_FragColor=vec4(col+exposedEdge(w,3.),1.);
}`,
    }),
    unitBoxGeometry = new THREE.BoxGeometry(),
    rooms = new Map(),
    removed = new Map(),
    planParts = [],
    subdivide = !1;
  function addTimber(i, e, t, n, s, r, o = 0, a = 0, l = 0, c = null) {
    if (subdivide && !c && o !== 4 && o !== 5 && o !== 9 && (n > 5.5 || r > 5.5 || s > 6)) {
      let f = n > 5.5 ? Math.ceil(n / 3.6) : 1,
        p = s > 6 ? Math.ceil(s / 4.5) : 1,
        g = r > 5.5 ? Math.ceil(r / 3.6) : 1;
      for (let _ = 0; _ < f; _++)
        for (let m = 0; m < p; m++)
          for (let d = 0; d < g; d++)
            addTimber(
              i + n * ((_ + 0.5) / f - 0.5),
              e + s * ((m + 0.5) / p - 0.5),
              t + r * ((d + 0.5) / g - 0.5),
              n / f,
              s / p,
              r / g,
              o,
              a,
              l,
            );
      return;
    }
    let h = mat4().compose(vec(i, e, t), c || quat(), vec(n, s, r)),
      u = Math.max(n * s, s * r, n * r);
    planParts.push({
      shell: u >= 0.42 || o === 6 || o === 4 || o === 9 || o === 21 || o === 23,
      matrix: h,
      code: [o, a, l],
      inv: h.clone().invert(),
    });
  }
  function brace(i, e, t, n) {
    addTimber(
      ...i.clone().lerp(e, 0.5).toArray(),
      t,
      i.distanceTo(e),
      t,
      n,
      0,
      0,
      quat().setFromUnitVectors(axisY, e.clone().sub(i).normalize()),
    );
  }
  function lamp(i, e, t, n = 1) {
    addTimber(i, e + n * 0.86, t, 0.022, 1.02 * n, 0.022, 2);
    for (let s of [-1, 1])
      (addTimber(i, e + s * 0.436 * n, t, 0.34 * n, 0.12 * n, 0.34 * n, 2),
        addTimber(i, e + s * 0.386 * n, t, 0.4 * n, 0.03 * n, 0.4 * n, 3));
    (addTimber(i, e, t, 0.64 * n, 0.81 * n, 0.64 * n, 6),
      (planParts.at(-1).lantern = !0),
      addTimber(i, e - n * 0.61, t, 0.045, 0.31 * n, 0.045, 1),
      addTimber(i, e - n * 0.54, t, 0.078, 0.064, 0.078, 3));
  }
  function railing(i, e, t, n, s, r) {
    let o = (l, c, h, u, f, p, g) =>
      s ? addTimber(i + h, e + c, t + l, p, f, u, g) : addTimber(i + l, e + c, t + h, u, f, p, g);
    (o(0, 0.883, 0, n, 0.107, 0.139, 1),
      r &&
        (o(0, 0.954, 0, n + 0.024, 0.042, 0.16, 2),
        o(0, 0.819, 0, n, 0.022, 0.133, 3),
        o(0, 0.345, 0, n, 0.022, 0.103, 3)),
      o(0, 0.29, 0, n, 0.084, 0.1, 1));
    let a = Math.ceil(n / (r ? 1.7 : 3.4));
    for (let l = 0; l <= a; l++) {
      let c = n * (l / a - 0.5);
      if (
        (o(c, 0.49, 0, 0.147, 1.08, 0.147, 1),
        r &&
          (o(c, 1.04, 0, 0.171, 0.117, 0.171, 2),
          o(c, 1.098, 0, 0.183, 0.026, 0.183, 3),
          o(c, 0.17, 0, 0.18, 0.22, 0.18, 2),
          o(c, 0.36, 0, 0.155, 0.048, 0.155, 3),
          l < a))
      )
        for (let h = 1; h < 4; h++) o(c + (h * 0.25 * n) / a, 0.56, 0, 0.047, 0.54, 0.057, 0);
    }
  }
  function frame(i, e, t, n, s, r = !1) {
    let o = r ? -1 : 1;
    for (let a = 0; a < n; a++)
      (addTimber(i, e + a * 0.225, t + o * a * 0.39, s, 0.225, 0.41, 0),
        addTimber(i, e + a * 0.225 + 0.108, t + o * (a * 0.39 - 0.186), s, 0.028, 0.04, 3));
    for (let a of [i - s * 0.5, i + s * 0.5]) {
      for (let l = 0; l < n; l += 3) addTimber(a, e + l * 0.225 + 0.45, t + o * l * 0.39, 0.08, 1, 0.08, 1);
      brace(vec(a, e + 0.94, t), vec(a, e + 0.94 + 0.225 * n, t + o * 0.39 * n), 0.105, 1);
    }
  }
  function panel(i, e) {
    if (i === 1)
      for (let t of [-1, 1]) {
        let n = t * 2.95;
        for (let s = 0; s < 4; s++) {
          addTimber(n, e + 0.53 + s * 0.69, -3.35, 3.06, 0.11, 0.85, 2);
          for (let r = 0; r < 7; r++)
            addTimber(
              n - 1.19 + r * 0.39,
              e + 0.82 + 0.69 * s,
              -3.27,
              0.32,
              0.43,
              0.52,
              [0, 2, 1, 8][(r + s) % 4],
            );
        }
        for (let s of [-1, 1]) addTimber(n + s * 1.55, e + 1.52, -3.35, 0.15, 3.08, 0.85, 0);
      }
    else if (i === 2)
      for (let t of [-1, 1])
        for (let n = -2; n <= 2; n++)
          (addTimber(t * 3.69, e + 0.4, n * 1.36, 1.02, 0.58, 0.96, 2),
            lamp(t * 3.69, e + 1.06, n * 1.36, 0.83));
    else
      for (let t of [-1, 1])
        (addTimber(3.39 * t, e + 0.62, -3.25, 0.79, 1.07, 0.68, 2),
          addTimber(3.39 * t, e + 1.16, -3.25, 0.93, 0.11, 0.79, 1),
          lamp(3.39 * t, e + 1.62, -3.25, 0.76));
  }
  function teaHouse(i, e, t, n = !1) {
    let s = e === 2 ? 7 : 6,
      r = 4.35,
      o = e === 1 ? 2 : 1;
    for (let l = 0; l < o; l++) {
      let c = l * r;
      (addTimber(0, c - 0.37, 0, s * 2 + 0.6, 0.58, 10.8, 2),
        addTimber(0, c - 0.02, 0, s * 2, 0.16, 10.45, 7),
        addTimber(0, c - 0.42, 5.36, s * 2 + 0.58, 0.21, 0.11, 1));
      for (let h of [-1, 1]) {
        addTimber(h * (s - 0.68), c + 2.1, 0, 0.19, 4.5, 0.2, 1);
        for (let u of [-4.1, 4.1])
          if ((addTimber(h * (s - 0.68), c + 2.17, u, 0.26, 4.5, 0.26, 1), i))
            for (let f of [0.24, 3.69]) addTimber(h * (s - 0.68), c + f, u, 0.31, 0.17, 0.31, 3);
        (addTimber(h * (s - 1.01), c + 1.86, 0, 0.14, 3.53, 8.15, random() < 0.75 ? 4 : 5, 20, 9),
          addTimber(h * (s - 1.01), c + 3.82, 0, 0.25, 0.36, 8.5, 0),
          addTimber(0, c + 3.89, h * 4.1, s * 2, 0.53, 0.31, 1),
          addTimber(0, c + 3.56, h * 4.1, s * 2, 0.14, 0.22, 2),
          addTimber(h * s * 0.587, c + 1.82, 4.08, s * 0.62, 3.48, 0.15, random() < 0.76 ? 4 : 5, 12, 10),
          addTimber(h * s * 0.278, c + 1.81, 4.12, 0.14, 3.6, 0.25, 0),
          i &&
            (lamp(h * (s - 1.4), c + 2.58, 4.77, 0.92),
            addTimber(h * (s - 0.65), c + 3.32, 4.25, 1.28, 0.17, 0.52, 2),
            railing(h * (s * 0.5 + 1), c, 5.12, s - 2, !1, !1)));
      }
      if (
        (addTimber(0, c + 1.84, -4.05, 2 * s - 2, 3.59, 0.18, e === 0 || t ? 9 : 4, 24, 10),
        e === 1 && !t && addTimber(0, c + 1.8, 4.08, s * 0.55, 3.6, 0.15, 4, 8, 10),
        i || addTimber(0, -1.24, 0, s * 1.6, 0.12, 8, 1),
        i)
      ) {
        panel(e, c);
        for (let h = -2; h <= 2; h++) addTimber(h * 1.68, c + 0.088, -0.3, 1.64, 0.062, 6.6, 8);
        addTimber(0, c + 0.57, -1.6, 2.7, 0.18, 1.34, 2);
        for (let h of [-1, 1])
          (addTimber(h, c + 0.3, -1.6, 0.16, 0.5, 0.9, 0),
            addTimber(0.69 * h, c + 0.74, -1.6, 0.18, 0.23, 0.18, 3),
            addTimber(h * 0.47, c + 0.17, -0.32, 0.8, 0.14, 0.68, 1));
        for (let h = -4; h <= 4; h++) addTimber(h * 1.21, c + 4.09, 0, 0.13, 0.19, 10.7, 0);
      }
    }
    let a = r * o;
    (addTimber(0, a, 0, s * 2 + 1.3, 0.37, 11.4, 2), addTimber(0, a + 0.24, 0, s * 2 + 1.6, 0.16, 11.7, 0));
    for (let l of [-1, 1])
      if (
        (addTimber(
          0,
          a + 0.6,
          l * 2.94,
          s * 2 + 1.64,
          0.18,
          6.08,
          2,
          0,
          0,
          quat().setFromAxisAngle(axisX, l * 0.142),
        ),
        i)
      )
        for (let c = -5; c <= 5; c++)
          brace(vec(c * 1.23, a + 1.09, 0), vec(c * 1.23, a + 0.24, l * 5.93), 0.078, 0);
    if (
      (addTimber(0, a + 1.12, 0, s * 2 + 2, 0.25, 0.36, 2),
      i || addTimber(0, -1.24, 0, s * 1.6, 0.12, 8, 1),
      i)
    ) {
      for (let l = -2; l <= 2; l++) addTimber(l * 2.55, -0.74, 0, 0.26, 0.41, 11.55, 0);
      if (n) return;
      if (t) frame(-3, -3.72, 11.91, 17, 2.2, !0);
      else if (e === 2) frame(-3, 0.05, 5.27, 17, 2.2);
      else {
        addTimber(0, -0.22, 10, 2.91, 0.44, 9.6, 7);
        for (let l of [-1, 1]) railing(l * 1.42, 0, 10, 9.5, !0, !1);
      }
    }
  }
  var lampGeometry = new THREE.LatheGeometry(
    Array.from({ length: 10 }, (i, e) => {
      let t = e / 9;
      return new THREE.Vector2(0.31 + 0.2 * Math.pow(Math.sin(t * pi), 0.69), t - 0.5);
    }),
    14,
  );
  function plantTexture(i) {
    let e = document.createElement("canvas");
    ((e.width = i ? 256 : 512), (e.height = i ? 512 : 256));
    let t = e.getContext("2d"),
      n = seed;
    seed = i ? 9182 : 563;
    function s(o, a, l, c, h, u) {
      (t.beginPath(), t.ellipse(o, a, l, c, h, 0, tau), (t.fillStyle = u), t.fill());
    }
    if (((t.strokeStyle = "#3b5531"), (t.lineWidth = 4), t.beginPath(), i)) {
      (t.moveTo(132, 0), t.quadraticCurveTo(155, 160, 123, 489), t.stroke());
      for (let o = 0; o < 136; o++) {
        let a = o / 136,
          l = 126 + 15 * Math.sin(a * 4) + (random() - 0.5) * (1 - a) * 182,
          c = a * 463 + 11,
          h = 9 + (1 - a) * 14,
          u = 249 + random() * 38,
          f = 41 + 23 * a + 22 * random();
        s(l, c + 11, h * 0.66, h * 0.99, 0.21, "hsl(" + u + ",46%," + f + "%)");
        for (let p of [-1, 1])
          s(l + p * h * 0.56, c + 1, h * 0.77, h * 0.61, p * -0.49, "hsl(" + u + ",66%," + (f + 11) + "%)");
        s(l, c, h * 0.19, h * 0.29, 0, "#fff0cb");
      }
    } else {
      (t.moveTo(0, 205), t.quadraticCurveTo(234, 60, 502, 124), t.stroke());
      for (let o = 0; o < 23; o++) {
        let a = random() * 375,
          l = 194 - 0.58 * a + 0.00105 * a * a,
          c = (o % 2 ? 1 : -1) * (37 + random() * 88);
        (t.beginPath(),
          t.moveTo(a, l),
          t.quadraticCurveTo(a + 29, l + c * 0.69, a + 116, l + c),
          t.quadraticCurveTo(a + 19, l + c * 0.29, a, l),
          (t.fillStyle = "hsl(" + (94 + random() * 62) + ",42%," + (24 + random() * 32) + "%)"),
          t.fill());
      }
    }
    seed = n;
    let r = new THREE.CanvasTexture(e);
    return ((r.anisotropy = 4), r);
  }
  var leafCard = new THREE.PlaneGeometry(1, 1),
    plantMaterial = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        leaves: { value: plantTexture(!1) },
        bloom: { value: plantTexture(!0) },
        clock: timeUniform,
        pulse: pulseUniform,
      },
      vertexShader: `varying vec2 v;varying vec3 info;uniform float clock;varying float distanceV;
 void main(){
 v=uv;info=instanceColor;
 vec3 mid=(modelMatrix*instanceMatrix[3]).xyz;
 vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
 w.xyz=mix(w.xyz,mid,smoothstep(55.,72.,length(mid-cameraPosition)));
 w.x+=(1.-uv.y)*sin(clock*1.27+w.z*2.)*.038;
 vec4 p=viewMatrix*w;distanceV=-p.z;
 gl_Position=projectionMatrix*p;
 }`,
      fragmentShader: `varying vec2 v;varying vec3 info;varying float distanceV;
 uniform sampler2D leaves,bloom;uniform float pulse;
 void main(){
 vec4 c=info.x>18.?texture2D(bloom,v):texture2D(leaves,v);
 if(c.a<.31)discard;
 c.rgb*=.76+info.y*.24+pulse*.22;
 gl_FragColor=vec4(mix(c.rgb,vec3(.13,.09,.15),smoothstep(8.,69.,distanceV)),1.);
 }`,
    });
  function sprig(i, e, t, n, s, r, o, a) {
    let l = quat().setFromEuler(new THREE.Euler(0, r, o, "YXZ"));
    (addTimber(i, e, t, n, s, 0.01, a, random(), 0, l), (planParts.at(-1).plant = !0));
  }
  function instances(i, e = unitBoxGeometry) {
    let t = new THREE.InstancedMesh(e, woodMaterial, i.length);
    return (
      i.forEach(({ matrix: n, code: s }, r) => {
        ((i[r].batch = t),
          (i[r].slot = r),
          t.setMatrixAt(r, n),
          t.setColorAt(r, new THREE.Color().setRGB(s[0] + (i[r].shell || i[r].plant ? 0 : 100), s[1], s[2])));
      }),
      t.computeBoundingSphere(),
      t
    );
  }
  var verse = 0;
  function poseAt(i, e) {
    let { base: t, origin: n, number: s } = i,
      r = t.clone(),
      o = n.clone();
    if (i.kind === "facade") {
      // Keep each bank together so adjoining floors stay aligned.
      const side = i.k < 4 ? -1 : 1;
      const offset = [0, 1, -1, 0][e % 4];
      o.y += offset * side * 5.8;
      o.z += side * (e % 2) * 2.3;
      return { q: r, p: o };
    }
    if (!i.home && e) {
      let a = hashCell(s, Math.floor((e + (s % 3)) / 3), 17),
        l = [axisZ, axisX, axisY][a % 3],
        c = (a >>> 5) % 4;
      (r.premultiply(quat().setFromAxisAngle(l, c * pi * 0.5)),
        o.addScaledVector([axisX, axisY, axisZ][(a >>> 8) % 3], ((a >>> 12) % 11) - 5));
    }
    return { q: r, p: o };
  }
  var mod = (i, e) => ((i % e) + e) % e;
  function path(i, e) {
    let t = mod(-i, 8),
      n = t === 0 || t === 4 || t === 5,
      s = t === 4 ? 4.85 : n ? 1.74 : 2.12;
    addTimber(0, -0.28, 0, s * 2, 0.56, 18, 7);
    for (let r of [-1, 1]) {
      let o = r * (s - 0.11);
      if (
        (addTimber(o, -0.23, 0, 0.19, 0.41, 18, 1),
        addTimber(o - r * 0.11, 0.008, 0, 0.033, 0.015, 18, 3),
        addTimber(o, -0.58, 0, 0.34, 0.38, 18, 2),
        addTimber(o, -0.49, 0, 0.4, 0.06, 18, 3),
        n)
      )
        for (let a = -8; a < 9; a += 3.4)
          (addTimber(o, -0.57, a, 0.94, 0.34, 0.34, 1),
            addTimber(o, -0.89, a, 0.68, 0.29, 0.24, 0),
            addTimber(o + r * 0.42, -0.61, a, 0.14, 0.24, 0.39, 3));
      if ((t === 4 && addTimber(r * 6.9, -0.23, 0, 4.22, 0.46, 4.35, 7), t !== 4))
        railing(o, 0, 0, 18, !0, e);
      else for (let a of [-5.91, 5.91]) railing(o, 0, a, 6.17, !0, !1);
      if (!n)
        for (let a = -9; a < 9; a += 4.5)
          (addTimber(o, 2.12, a, 0.24, 4.26, 0.24, 1),
            addTimber(o, 0.22, a, 0.32, 0.4, 0.32, 2),
            addTimber(o, 3.66, a, 0.45, 0.22, 0.44, 3),
            e && lamp(o - r * 0.54, 2.86, a, 0.73));
      if (n && t !== 4)
        for (let a of [-7.2, 6.9]) {
          (addTimber(o, 0.67, a, 0.16, 1.34, 0.16, 2),
            addTimber(o, 1.49, a, 0.45, 0.56, 0.45, 6),
            addTimber(o, 1.8, a, 0.58, 0.09, 0.58, 2),
            (planParts[planParts.length - 2].lantern = !0),
            addTimber(o, 1.157, a, 0.45, 0.092, 0.45, 2),
            addTimber(o, 1.217, a, 0.39, 0.036, 0.39, 3),
            addTimber(o, 1.874, a, 0.41, 0.074, 0.41, 2),
            addTimber(o, 1.937, a, 0.23, 0.047, 0.23, 3),
            addTimber(o, 0.99, a, 0.21, 0.32, 0.21, 1));
          for (let l of [-1, 1])
            for (let c of [-1, 1]) addTimber(o + 0.196 * l, 1.49, a + 0.196 * c, 0.03, 0.56, 0.03, 2);
        }
    }
    if (!n && e)
      for (let r = -9; r < 9; r += 4.5) {
        for (let o of [-1, 1])
          (addTimber(o * 1.95, 3.72, r, 0.64, 0.24, 0.57, 2),
            brace(vec(o * 2.03, 3.05, r), vec(o * 1.29, 3.84, r), 0.12, 1),
            addTimber(o * 1.76, 3.52, r, 0.41, 0.105, 0.42, 3));
        (addTimber(0, 3.95, r, 1.1, 0.38, 0.4, 2), addTimber(0, 3.93, r + 0.208, 1.06, 0.037, 0.025, 3));
      }
    if (!n) {
      addTimber(0, 4.29, 0, 6.15, 0.34, 18, 2);
      for (let r = -9; r < 9; r += 4.5)
        if ((addTimber(0, 3.98, r, 5.78, 0.28, 0.33, 1), addTimber(0, 3.78, r, 4.91, 0.066, 0.2, 3), e))
          for (let o = 1; o <= 4; o++) addTimber(0, 4.06, r + o * 0.9, 4.13, 0.11, 0.09, 0);
    }
  }
  function teaRoom(i) {
    addTimber(0, -0.29, 0, 13, 0.58, 12.5, 7);
    for (let e of [-1, 1]) {
      for (let t of [-1, 1]) {
        (addTimber(e * 3.58, 3.86, t * 6.58, 6.85, 0.34, 0.26, 22, 16, 1),
          addTimber(e * 3.58, 3.64, t * 6.57, 6.96, 0.077, 0.18, 3),
          addTimber(e * 3.58, 4.08, t * 6.58, 7.02, 0.12, 0.41, 2),
          addTimber(e * 3.52, 0.58, t * 5.1, 3.5, 0.8, 0.11, 22, 8, 2),
          addTimber(e * 3.52, 1.016, t * 5.18, 3.7, 0.09, 0.14, 3));
        for (let n of [1.72, 5.42])
          for (let s of [0.36, 3.05, 3.31]) addTimber(e * n, s, t * 5, 0.23, 0.061, 0.31, 3);
        for (let n of [3.09, 1.19]) addTimber(e * 3.52, n, t * 5.1, 3.58, 0.041, 0.077, 0);
        for (let n = 0; n < 4; n++) addTimber(e * (2.01 + n * 0.97), 2.08, t * 5.117, 0.042, 2.06, 0.084, 0);
        for (let n = 0; n < 3; n++) {
          let s = e * (0.42 + 0.86 * n);
          (addTimber(s, 3.33, t * 5.78, 0.835, 0.79, 0.035, 23, n, 1),
            addTimber(s, 3.699, t * 5.78, 0.86, 0.054, 0.091, 0));
        }
        for (let n = 0; n < 7; n++) {
          let s = e * (5.19 + 0.352 * n),
            r = 4.085 + Math.pow(n / 6, 2) * 0.39;
          (addTimber(
            s,
            r,
            t * 6.52,
            0.4,
            0.175,
            0.53,
            2,
            0,
            0,
            quat().setFromAxisAngle(axisZ, e * n * 0.052),
          ),
            addTimber(s, r - 0.088, t * 6.78, 0.28, 0.072, 0.11, 3));
        }
      }
      (addTimber(0, -0.22, e * 7.6, 3.6, 0.44, 2.8, 7),
        railing(e * 1.72, 0, 7.6, 2.8, !0, !1),
        railing(e * 1.72, 0, -7.6, 2.8, !0, !1));
      for (let t of [-5, 5]) {
        addTimber(e * 3.52, 1.78, t, 3.64, 3.56, 0.16, 4, 12, 10);
        for (let n of [1.72, 5.42])
          (addTimber(e * n, 2, t, 0.18, 4.08, 0.24, 0), addTimber(e * n, 0.16, t, 0.24, 0.29, 0.27, 3));
        i && lamp(e * 2.48, 2.58, t * 1.13, 1.01);
      }
      for (let t = -1; t <= 1; t++)
        (addTimber(e * 5.45, 1.79, t * 3.35, 0.16, 3.58, 3.29, t === 0 ? 9 : 4, 12, 10),
          e > 0 && t === 0 && (planParts.at(-1).east = !0));
      for (let t of [-1, 1]) addTimber(e * 5.45, 1.81, t * 1.67, 0.21, 3.66, 0.1, 0);
      (addTimber(e * 4.21, 3.94, 0, 0.15, 0.27, 11.61, 0),
        addTimber(e * 5.5, 3.7, 0, 0.29, 0.45, 11.6, 1),
        addTimber(0, 3.78, e * 5, 12, 0.45, 0.36, 1),
        addTimber(0, 3.56, e * 5.13, 11, 0.07, 0.17, 3),
        addTimber(0, 4.6, e * 3.4, 14, 0.31, 7, 2, 0, 0, quat().setFromAxisAngle(axisX, e * 0.142)));
    }
    if (i) {
      for (let e of [-1, 1])
        for (let t of [-5.31, 5.31]) {
          for (let n = 0; n < 4; n++) {
            let s = e * (1.68 + n * 1.23);
            (addTimber(s, 3.86, t, 0.85, 0.18, 0.66, 2),
              addTimber(s, 3.69, t, 0.51, 0.16, 0.54, 1),
              addTimber(s, 3.58, t, 0.23, 0.08, 0.41, 3));
          }
          addTimber(e * 2.8, 4.035, t, 5.5, 0.035, 0.49, 3);
        }
      for (let e = -12; e <= 12; e++) addTimber(e * 0.531, 4.014, 5.93, 0.123, 0.197, 1.54, 0);
      (addTimber(0, 3.92, 6.54, 13.6, 0.19, 0.17, 2), addTimber(0, 3.84, 6.61, 13.6, 0.033, 0.08, 3));
    }
    (addTimber(8.37, -0.29, 0, 3.75, 0.58, 9, 7), railing(10.18, 0, 0, 8.98, !0, i));
    for (let e of [-1, 1])
      (railing(7.82, 0, e * 4.44, 4.83, !1, i),
        addTimber(9.83, 2.28, e * 4.39, 0.18, 4.7, 0.18, 1),
        lamp(9.38, 2.7, e * 3.88, 0.8));
    if (
      (addTimber(8.23, 4.32, 0, 4.3, 0.24, 9.12, 2),
      addTimber(0, 4.14, 0, 12, 0.19, 12, 2),
      addTimber(0, 5.21, 0, 14.5, 0.34, 0.35, 0),
      addTimber(0, 1.77, -5, 3.31, 3.54, 0.098, 9, 12, 10),
      (planParts.at(-1).screen = !0),
      !!i)
    ) {
      for (let e = -2; e <= 2; e++) addTimber(e * 1.95, 0.04, 0, 1.921, 0.082, 9.93, 8);
      for (let e = -5; e <= 5; e++) addTimber(e, 3.99, 0, 0.16, 0.21, 11.6, 0);
      addTimber(-2.83, 0.59, -0.12, 2.67, 0.17, 1.49, 2);
      for (let e of [-1, 1])
        (addTimber(-2.83 + e, 0.32, -0.12, 0.19, 0.5, 1.19, 0),
          addTimber(-2.83 + e * 0.72, 0.748, -0.12, 0.157, 0.16, 0.16, 3),
          addTimber(-2.83, 0.16, e * 1.46, 0.84, 0.16, 0.73, 1),
          addTimber(4.38, 0.31, e * 2.98, 0.76, 0.57, 0.72, 0),
          lamp(4.38, 1.06, e * 2.98, 1));
      (addTimber(-2.88, 0.82, 0.05, 0.34, 0.29, 0.28, 0),
        addTimber(-2.88, 0.984, 0.05, 0.18, 0.046, 0.17, 3));
      for (let e = 0; e < 4; e++) {
        addTimber(-4.96, 0.41 + e * 0.61, 0, 0.71, 0.093, 3.16, 2);
        for (let t = 0; t < 6; t++)
          addTimber(-4.88, 0.69 + e * 0.61, -1.2 + t * 0.46, 0.49, 0.4, 0.38, [2, 1, 0, 8][(t + e) % 4]);
      }
    }
  }
  function crossing(i) {
    if (i) {
      frame(-2.5, 0.1125, -2.35, 32, 3.1, !0);
      for (let e of [-1, 1]) {
        let t = -2.5 + e * 1.53;
        (brace(vec(t, -0.16, -2.1), vec(t, 7.02, -14.83), 0.23, 1),
          brace(vec(t, 0.45, -2.1), vec(t, 7.62, -14.83), 0.084, 1));
        for (let n = 0; n < 31; n += 6)
          (addTimber(t, n * 0.225 + 0.95, -2.35 - n * 0.39, 0.125, 2, 0.125, 1),
            addTimber(t, n * 0.225 + 1.88, -2.35 - n * 0.39, 0.4, 0.1, 0.43, 2),
            lamp(t, n * 0.225 + 1.55, -2.35 - n * 0.39, 0.56));
      }
    }
    addTimber(0, -0.23, 0, 18, 0.46, 4.35, 7);
    for (let e of [-1, 1]) {
      e === -1 && i
        ? (railing(-6.55, 0, -2.09, 4.9, !1, !1), railing(4.05, 0, -2.09, 9.9, !1, !1))
        : railing(0, 0, e * 2.09, 18, !1, !1);
      for (let t of [-6, 3])
        (addTimber(t, 1.15, e * 2.09, 0.16, 2.55, 0.16, 2),
          addTimber(t, 2.42, e * 2.09, 0.67, 0.1, 0.14, 1),
          lamp(t + 0.47, 1.73, e * 2.09, 0.57));
    }
  }
  function px(i, e, t, n) {
    let s = 14 + (hashCell(i, 0, t) % 5);
    for (let r of [-1, 1])
      (addTimber(0, 0, r * 5.88, s, 13.01, 0.24, 2),
        addTimber(r * (s / 2 - 0.12), 0, 0, 0.24, 13.01, 11.6, 2));
    for (let r of [-4.5, 0, 4.5]) {
      for (let o of [-1, 1])
        (addTimber(0, r, 6.09 * o, s - 0.26, 2.86, 0.24, 4, s * 3, 9),
          addTimber((s * 0.5 + 0.05) * o, r, 0, 0.22, 2.86, 11.68, 4, 31, 10),
          addTimber((s * 0.5 + 0.8) * o, r - 1.05, 0, 0.12, 0.19, 13.38, 1),
          addTimber(0, r - 1.05, 6.73 * o, s + 1, 0.19, 0.12, 1));
      ((subdivide = !1),
        addTimber(0, r - 1.78, 0, s + 2.7, 0.41, 14.7, 0),
        addTimber(0, r + 1.67, 0, s + 4, 0.29, 15.18, 2),
        (subdivide = n));
    }
    for (let r of [-0.5, 0, 0.5]) for (let o of [-1, 1]) addTimber(r * s, 0, o * 6.37, 0.56, 13.2, 0.67, 1);
  }
  function tf(i, e, t, n, s, r, o) {
    addTimber(i, e, t, n, r, r, o, 0, 0, quat().setFromAxisAngle(axisZ, s));
  }
  function Uc(i, e, t = 0) {
    addTimber(0, t - 0.21, 0, i, 0.42, e, 7);
    for (let n of [-1, 1]) addTimber(0, -0.21, n * (e / 4 + 4.5), 3.95, 0.42, 9 - e / 2, 7);
  }
  function moonGarden(i) {
    addTimber(0, -0.16, 0, 3, 0.32, 18, 7);
    for (let e of [-1, 1]) {
      (addTimber(4.42 * e, -0.29, 0, 5.84, 0.16, 15.6, 13),
        addTimber(7.6 * e, -0.13, 0, 0.79, 0.26, 16.2, 2),
        railing(e * 7.76, 0, 0, 16, !0, !1),
        addTimber(5.55 * e, 2.44, -0.2, 4.85, 4.97, 0.26, 14, 16, 16));
      for (let t of [5.12, 5.38]) addTimber(e * 5.47, t, -0.2, 5.5, 0.18, 0.75, 2);
      for (let t of [-7.9, 7.9]) addTimber(4.74 * e, -0.12, t, 6.51, 0.31, 0.46, 2);
      for (let t of [-6.2, 4.9])
        (addTimber(e * 2.24, 0.24, t, 0.71, 0.94, 0.77, 2),
          addTimber(e * 2.24, 0.78, t, 0.94, 0.18, 0.94, 3),
          lamp(e * 2.24, 1.22, t, 0.8),
          addTimber(e * 2.24, 1.69, t, 0.85, 0.13, 0.85, 2));
    }
    for (let e = 0; e < 36; e++) {
      let t = (e * tau) / 36;
      for (let [n, s, r, o] of [
        [3.15, 0.41, 2, -0.2],
        [3.03, 0.07, 3, 0.039],
        [3.28, 0.063, 3, 0.04],
      ])
        2.46 + n * Math.sin(t) < -0.12 ||
          tf(n * Math.cos(t), 2.46 + n * Math.sin(t), o, 0.58, t + pi / 2, s, r);
    }
    if (i)
      for (let e of [-1, 1]) {
        for (let t = 0; t < 18; t++) {
          let n = (4 + random() * 2.97) * e,
            s = (random() - 0.5) * 12,
            r = 3 + random() * 6,
            o = vec(n + (random() - 0.5) * 1.2, r, s + 0.64);
          brace(vec(n, -0.3, s), o, 0.075 + random() * 0.07, 15);
          for (let a = 0; a < 4; a++) {
            let l = vec(n, 0, s).lerp(o, 0.39 + a * 0.17),
              c = a % 2 ? 1 : -1;
            (brace(l, l.clone().add(vec(c * 0.87, 0.54, 0.12)), 0.039, 15),
              sprig(
                l.x + 0.74 * c,
                l.y + 0.42,
                l.z,
                1.8,
                1.14,
                (c < 0 ? pi : 0) + random() * 0.41,
                0.24,
                16,
              ));
          }
        }
        for (let t = 0; t < 13; t++) {
          let n = (2.8 + random() * 4) * e,
            s = (random() - 0.5) * 13;
          addTimber(
            n,
            0.04,
            s,
            0.35 + random() * 0.87,
            0.28 + random() * 0.44,
            0.5 + random(),
            2,
            0,
            0,
            quat().setFromEuler(new THREE.Euler(0.21, random(), 0.16)),
          );
        }
      }
  }
  function library(i) {
    (Uc(14, 15), addTimber(0, 8.38, 0, 15, 0.37, 16, 2));
    for (let e of [-1, 1]) {
      (addTimber(e * 6.95, 4, 0, 0.17, 8, 15, 5, 42, 18),
        addTimber(e * 5.45, 3.91, 0, 3.4, 0.29, 15, 0),
        railing(e * 3.8, 4.05, 0, 15, !0, !1));
      for (let t of [-7.27, 7.27]) {
        (addTimber(0, 6.12, t, 13.9, 4.12, 0.2, 4, 43, 14),
          addTimber(0, 3.99, t, 14, 0.31, 0.64, 1),
          addTimber(e * 4.67, 2, t, 4.62, 4, 0.23, 22, 7, 6));
        for (let n of [2.42, 6.89]) addTimber(e * n, 2.01, t, 0.31, 4.05, 0.35, 1);
        for (let n of [0.24, 3.71]) addTimber(e * 4.67, n, t, 4.79, 0.113, 0.31, 3);
        for (let n = 0; n < 4; n++)
          addTimber(e * (3.07 + n * 0.96), 2.68, t + Math.sign(t) * 0.178, 0.871, 2, 0.059, 4, 4, 8);
      }
      for (let t of [-6.9, -3.5, 0, 3.5, 6.9])
        (addTimber(e * 6.25, 4.07, t, 0.32, 8.14, 0.29, 1),
          addTimber(e * 3.8, 5.96, t, 0.21, 4.18, 0.21, 0),
          !(e === 1 && t === 0) &&
            (lamp(e * 3.15, 3.07, t, 0.79), addTimber(e * 3.2, 3.96, t, 1.47, 0.18, 0.19, 3)));
      if (i)
        for (let t of [0, 4.05])
          for (let n = 0; n < 6; n++) {
            let s = t + n * 0.572 + 0.29;
            addTimber(e * 6.55, s, 0, 0.89, 0.092, 13.79, 0);
            for (let r = 0; r < 26; r++) {
              let o = 0.26 + random() * 0.21;
              addTimber(e * 6.48, s + o / 2 + 0.045, r * 0.519 - 6.49, 0.64, o, 0.46, 17, 0, 0);
            }
          }
    }
    (frame(2.57, 0.113, 4.55, 18, 1.94, !0),
      addTimber(2.84, 3.93, -3.37, 2.58, 0.24, 2.53, 7),
      addTimber(0, 3.93, -5.74, 8, 0.24, 2.3, 7),
      railing(-0.85, 4.05, -4.59, 5.12, !1, !0));
    for (let e = -3; e <= 3; e++) addTimber(0, 8.02, e * 2, 14, 0.25, 0.24, 0);
    for (let e of [-3, 2]) {
      addTimber(-3.47, 0.66, e, 2.87, 0.13, 1.37, 0);
      for (let t of [-1, 1]) addTimber(-3.47 + t * 1.19, 0.34, e, 0.16, 0.68, 1, 2);
      (addTimber(-3.47, 0.735, e, 0.84, 0.017, 0.71, 8), lamp(-4.4, 1.05, e, 0.61));
    }
  }
  function theatre(i) {
    (Uc(16, 15), addTimber(0, 6.86, 0, 17, 0.32, 16.4, 2), addTimber(0, 0.108, 0, 11, 0.216, 9, 7));
    for (let e of [-1, 1]) {
      addTimber(7.91 * e, 3.21, 0, 0.2, 6.45, 14.85, 9, 32, 14);
      for (let t of [-6.8, -3.45, 0, 3.45, 6.8]) {
        addTimber(5.92 * e, 3.35, t, 0.46, 6.7, 0.46, 1);
        for (let n of [0.55, 5.32]) addTimber(e * 5.92, n, t, 0.6, 0.18, 0.6, 3);
        lamp(e * 5.24, 4.14, t, 1.36);
      }
      for (let t of [-6.85, 6.85])
        (addTimber(e * 4.76, 2.93, t, 5.65, 5.9, 0.21, 18), addTimber(0, 5.95, t, 15.6, 0.57, 0.47, 1));
      for (let t = 0; t < 5; t++) {
        let n = t * 0.19 - 0.14;
        addTimber(
          e * (2.35 + t * 0.72),
          1.91,
          -3.34 + t * 0.38,
          0.91,
          3.4,
          0.12,
          19,
          t,
          0,
          quat().setFromAxisAngle(axisY, e * (t % 2 ? 0.72 : -0.14)),
        );
      }
      for (let t = 0; t < 9; t++) {
        let n = -4 + t * 1.09;
        addTimber(e * 4.58, 0.34, n, 0.78, 0.17, 0.72, 18);
      }
    }
    for (let e = -4; e <= 4; e++)
      (addTimber(0, 6.52, e * 1.66, 16, 0.16, 0.16, 3), addTimber(e * 1.78, 6.48, 0, 0.15, 0.16, 15, 0));
    for (let e = -3; e <= 3; e++)
      (addTimber(e * 1.26, 5.14, -3.6, 1.245, 2.56, 0.075, 18),
        addTimber(e * 1.26, 3.9, -3.56, 1.24, 0.052, 0.06, 3));
    if (i)
      for (let e = 0; e < 13; e++) {
        let t = (e / 12) * pi,
          n = 3.28 * Math.cos(t),
          s = 1.14 + 3.28 * Math.sin(t);
        lamp(n, s, -4.29, 0.54);
      }
  }
  function arbour(i) {
    Uc(11.4, 15.8);
    for (let e of [-1, 1]) {
      railing(e * 5.56, 0, 0, 15.7, !0, !1);
      for (let t = -3; t <= 3; t++) {
        let n = t * 2.55;
        (addTimber(4.41 * e, 2.63, n, 0.23, 5.26, 0.28, 15),
          brace(vec(4.41 * e, 3.72, n), vec(e * 3.18, 5, n), 0.15, 15),
          e > 0 && addTimber(0, 5.08, n, 11, 0.16, 0.17, 0),
          t % 2 && lamp(e * 2.41, 2.83, n, 0.69));
      }
      (addTimber(3.9 * e, 0.22, 0, 1.88, 0.48, 13.81, 2), addTimber(3.9 * e, 0.51, 0, 1.92, 0.15, 13.88, 15));
    }
    for (let e = -5; e <= 5; e++) addTimber(e, 5.23, 0, 0.096, 0.13, 15.64, 15);
    if (i) {
      for (let e = 0; e < 252; e++) {
        let t = (random() - 0.5) * 10.6,
          n = (random() - 0.5) * 15.18,
          s = (Math.abs(t) < 1.65 ? 1.78 : 2.77) * (0.29 + random() * 0.92),
          r = random() * pi;
        for (let o of [r, r + pi * 0.5])
          sprig(t, 5.16 - s * 0.5, n, 0.42 + random() * 0.39, s, o, 0.14 * random() - 0.07, 20);
        sprig(t, 5.11, n, 1.11, 0.67, r, 0.3, 16);
      }
      for (let e = -3; e <= 3; e++)
        for (let t of [-1, 1]) {
          addTimber(t * 3.62, 0.98, e * 2, 0.13, 0.91, 0.13, 15);
          for (let n = 0; n < 10; n++)
            sprig(
              t * 3.62 + Math.cos(n) * 0.44,
              1.23 + 0.31 * Math.sin(n),
              e * 2 + 0.59 * Math.sin(n * 4),
              1.75,
              1.01,
              n * 0.8,
              0.24 + Math.sin(n * 17) * 0.56,
              16,
            );
        }
    }
  }
  var destinations = ["moon", "books", "stage", "vine"],
    placeNames = {
      bellTower: "五重楼",
      moon: "\u6708\u95E8\u6C34\u5EAD",
      books: "\u85CF\u4E66\u9601",
      stage: "\u91D1\u6247\u620F\u53F0",
      vine: "\u85E4\u82B1\u5ECA",
      tea: "\u8336\u5BA4",
      cross: "\u5929\u6865",
      upper: "\u60AC\u697C",
      walk: "\u706F\u5ECA",
      span: "\u4E07\u706F\u6E0A",
      facade: "\u697C\u6D77",
    };
  function pathStyle(i, e) {
    let t = mod(-e, 8),
      n = [3, 5, 6, 7].indexOf(t);
    return n < 0
      ? t === 1
        ? "tea"
        : "walk"
      : destinations[mod(n + Math.floor(-e / 8) + Math.round(i / 6), 4)];
  }
  function spireStyle(i, e) {
    return mod(Math.floor((i + 3) / 6) + Math.floor((e + 2) / 4), 4);
  }
  function spire(i, e, t, n) {
    let s = spireStyle(i, t),
      r = subdivide;
    if (!s) {
      px(i, e, t, n);
      return;
    }
    if (((subdivide = !1), s === 1))
      for (let o of [-3.25, 3.25]) {
        let a = 5.26 + 0.53 * Math.cos(e * 1.71 + o);
        for (let l = 0; l < 8; l++) {
          let c = (l * pi) / 4,
            h = Math.cos(c),
            u = Math.sin(c),
            f = quat().setFromAxisAngle(axisY, c),
            p = (g, _, m, d, T, E) => addTimber(u * g, o + _, h * g, m, d, T, E, 14, 10, f);
          (p(a, 0, a * 0.83, 5.76, 0.17, 21),
            p(a + 0.91, -2.63, (a + 1) * 0.84, 0.55, 2.45, 2),
            p(a + 1.89, -2.29, (a + 1.88) * 0.83, 0.15, 0.17, 3),
            p(a + 0.15, 0.68, a * 0.86, 0.17, 0.21, 1),
            n && p(a + 1.64, -1.7, (a + 1.64) * 0.83, 0.14, 0.14, 1));
        }
      }
    else if (s === 2) {
      for (let o of [-1, 1]) {
        let a = o * 5.55;
        (addTimber(a, 0, 0, 4.8, 13.03, 7, 1), addTimber(a, 0, 0, 5.3, 9.7, 7.44, 4, 19, 24));
        for (let l of [-3.6, 3.6]) addTimber(a, 0, l, 0.41, 13.09, 0.48, 2);
        addTimber(a, 4.23, 0, 7, 0.54, 9.3, 2);
      }
      if (
        (addTimber(0, -3.8, 0, 15.23, 0.56, 6.88, 2), addTimber(0, -2.15, 0, 8.46, 2.73, 4.73, 9, 16, 8), n)
      )
        for (let o of [-3, 3]) addTimber(0, -2.92, o, 9.33, 0.21, 0.18, 1);
    } else {
      let o = 6.2 - mod(e, 3) * 0.89;
      (addTimber(0, 0, 0, 2.77, 13.2, 2.77, 1), addTimber(0, -1.45, 0, 2 * o, 6.74, 2 * o, 4, 32, 13));
      for (let a of [-1, 1]) {
        (addTimber(
          0,
          2.78,
          a * (o * 0.54),
          o * 2 + 2.4,
          0.28,
          o + 1.58,
          15,
          0,
          0,
          quat().setFromAxisAngle(axisX, a * 0.36),
        ),
          addTimber(0, 1.52, a * (o + 1.26), 2 * o + 3, 0.19, 0.19, 3),
          addTimber(a * o, -1.37, 0, 0.34, 7.67, 2 * o + 0.4, 2));
        for (let l of [-1, 1])
          (addTimber(a * (o - 0.17), -1.48, l * o, 0.4, 7.27, 0.46, 1),
            tf(a * (o + 2), 1.88, l * (o + 1.24), 2, a * 0.39, 0.31, 15));
      }
      (addTimber(0, -4.98, 0, o * 2 + 4, 0.58, o * 2 + 4, 2),
        addTimber(0, -4.58, 0, o * 2 + 3.9, 0.17, o * 2 + 3.87, 3),
        addTimber(0, 4.03, 0, o * 2 + 3, 0.38, 0.53, 2));
    }
    subdivide = r;
  }
  function hall(i, e) {
    let t = (i >>> 5) % 6;
    if (t < 3) {
      teaHouse(e, t, !1);
      return;
    }
    if (t === 3) {
      addTimber(0, 0.08, 0, 12, 0.37, 7.7, 7);
      for (let n of [-1, 1])
        (addTimber(4.96 * n, 3.22, 0, 0.77, 7.42, 0.77, 1),
          addTimber(4.96 * n, 6.18, 0, 2.4, 0.31, 1.46, 3),
          addTimber(0, 6.44, 2.14 * n, 14, 0.29, 5.02, 15, 0, 0, quat().setFromAxisAngle(axisX, 0.37 * n)),
          e && railing(n * 5.5, 0.22, 0, 7.5, !0, !1));
      if ((addTimber(0, 5.48, 0, 12.79, 0.63, 0.86, 1), addTimber(0, 3.66, 0, 4.16, 3.07, 0.21, 18), e))
        for (let n = -3; n <= 3; n++) lamp(n * 1.4, 4.09, 1.21, 0.83);
    } else if (t === 4) {
      for (let n of [-1, 1])
        (addTimber(n * 3.6, n * 1.57, 0, 5.52, 0.54, 10, 0),
          addTimber(n * 3.6, n * 1.57 + 2.19, 0, 4.47, 4, 8.36, 21, 12, 10),
          addTimber(n * 3.6, n * 1.57 + 4.36, 0, 6, 0.28, 10.29, 2),
          addTimber(n * 3.6, n * 1.57 + 4.01, 0, 5.84, 0.12, 10, 3));
      e && frame(0, -1.26, -3.42, 14, 1.93);
    } else
      for (let n = 0; n < 3; n++) {
        let s = n * 2.54 - 3,
          r = (n - 1) * 3;
        (addTimber(r, s, 0, 5, 0.35, 11, 1),
          addTimber(r, s + 1.14, 0, 4.08, 2.03, 8.72, n === 1 ? 9 : 4, 14, 7),
          addTimber(r, s + 2.27, 0, 5.8, 0.27, 11.24, 2),
          e && railing(r, s, 5.26, 5, !1, !1));
      }
  }
  function gallery(i, e, t) {
    let n = mod(i, 6) === 1 ? 1 : -1,
      s = n * 3,
      r = mod(t, 2) ? -1.7 : 1.5,
      o = mod(t, 2) ? 1 : -1,
      a = r + 3.2 * o;
    ((subdivide = !1),
      addTimber(s, a - 0.24, 7.7, 6, 0.47, 2.68, 0),
      addTimber(s, r - 3.2 * o - 0.24, -7.7, 6, 0.47, 2.68, 0));
    for (let c = 0; c < 26; c++)
      addTimber(s, r + o * (c - 12.5) * 0.245, -6.15 + c * 0.49, 3.4, 0.21, 0.5, 0);
    for (let c of [-1, 1]) {
      let h = s + c * 1.7,
        u = (f) =>
          brace(
            vec(h, r - 3.2 * o + f, -6.45),
            vec(h, r + 3.2 * o + f, 6.45),
            f < 0 ? 0.38 : 0.12,
            f < 0 ? 2 : 1,
          );
      (u(-0.3), u(0.4), u(0.99));
      for (let f = -6; f <= 6; f += 2) addTimber(h, r + 0.54 + f * o * 0.495, f, 0.104, 1.14, 0.104, 1);
      for (let f of [-7.74, 7.74]) {
        let p = s + c * 2.41;
        (addTimber(p, 0, f, 0.4, 13, 0.38, 1),
          addTimber(p, r + Math.sign(f) * o * 3.2 - 0.68, f, 0.76, 0.53, 0.77, 2));
      }
      addTimber(s, a + 3.6 * c, 7.73, 6.2, 0.33, 2.72, 2);
    }
    let l = s - n * 2.41;
    for (let c of [-7.73, 7.73])
      (addTimber(l, r + 4.83, c, 0.6, 0.21, 0.73, 3),
        addTimber(l - n * 0.61, r + 4.61, c, 2, 0.17, 0.16, 2),
        lamp(l - n * 1.14, r + 3.35, c, 0.98),
        addTimber(l - n * 0.48, r + 1.2, c, 0.85, 3.94, 0.063, 23));
  }
  function bridge(i) {
    let e = i === -1 ? 3.24 : 1.21;
    if (i === -2) {
      // Brocade and brass wind chimes hanging clear of the walkway.
      for (const side of [-1, 1]) {
        const x = -2.3,
          z = side * 7.57;
        addTimber(x, 10.6, z, 0.055, 8, 0.055, 2);
        addTimber(x, 6.56, z, 0.15, 0.15, 2.17, 3);
        addTimber(x, 4.29, z, 0.067, 4.48, 1.72, 23);
        addTimber(x, 2.05, z, 0.12, 0.082, 1.84, 3);
        for (const sign of [-1, 1]) {
          const edge = z + sign * 0.79;
          addTimber(x, 1.82, edge, 0.032, 0.48, 0.032, 3);
          addTimber(x, 1.5, edge, 0.15, 0.19, 0.15, 3);
          addTimber(x, 1.07, edge, 0.06, 0.72, 0.059, 1);
        }
      }
    }
    if (i === -1)
      for (let t of [-1, 1])
        (addTimber(-8.937, 0.174, t * 2.22, 0.125, 0.378, 2.04, 2),
          addTimber(-8.937, 0.38, t * 2.22, 0.142, 0.038, 2.04, 1));
    if (i === -2) {
      for (let t = 0; t < 27; t++)
        if (
          (addTimber(-5.4, -0.335 - t * 0.225, -1.39 - t * 0.39, 3.52, 0.225, 0.392, 0),
          addTimber(-5.4, -0.22 - t * 0.225, -1.21 - t * 0.39, 3.52, 0.01, 0.022, 3),
          t % 3 === 0)
        )
          for (let n of [-7.08, -3.72])
            addTimber(n, 0.274 - t * 0.225, -1.36 - t * 0.39, 0.083, 1.1, 0.083, 1);
      for (let t of [-7.08, -3.72])
        (brace(vec(t, 0.815, -1.32), vec(t, -5.27, -11.85), 0.083, 1),
          brace(vec(t, -0.41, -1.32), vec(t, -6.49, -11.85), 0.21, 2));
      addTimber(-5.4, -6.23, -13.68, 5.1, 0.31, 4.1, 7);
      for (let t of [-6.25, 6.25])
        for (let n = 0; n < 3; n++) {
          let s = 4.2 - n * 6.03,
            r = 2.8 + n * 1.74;
          (addTimber(s, 9.4, t, 0.041, 18.8 - 2 * r, 0.041, 2),
            lamp(s, r, t, 0.95),
            addTimber(s, r - 3.8, t, 0.026, 6.73, 0.026, 1),
            addTimber(s, r - 7.88, t, 0.49, 1.85, 0.05, 23),
            addTimber(s, r - 8.86, t, 0.54, 0.057, 0.08, 3));
        }
    }
    if (i === -3 || i === -5) {
      const archStart = planParts.length;
      for (let t of [-1.46, 1.46])
        (addTimber(0, 2.81, t, 0.41, 6.21, 0.42, 1),
          addTimber(0, 5.18, t, 0.64, 0.34, 1.12, 2),
          addTimber(0, 4.94, t, 0.52, 0.076, 0.68, 3));
      (addTimber(0, 5.52, 0, 0.62, 0.29, 6.2, 1),
        addTimber(0, 5.93, 0, 0.74, 0.31, 7, 2),
        addTimber(0, 4.64, 0, 0.23, 0.25, 5.24, 1));
      for (let t of [-2.35, 2.35]) lamp(0, 3.39, t, 1.25);
      for (let k = archStart; k < planParts.length; k++) planParts[k].arch = true;
    }
    addTimber(0, -0.2, 0, 18, 0.4, e * 2, 7);
    for (let t of [-1, 1]) {
      let n = t * (e - 0.081);
      (addTimber(0, -0.55, n, 18, 0.72, 0.31, 2), addTimber(0, -0.11, n, 18, 0.095, 0.36, 1));
      let s = i === -2 && t === -1,
        r = s
          ? [
              [-8.1, 1.8],
              [2.7, 12.6],
            ]
          : [[0, 18]];
      for (let [o, a] of r)
        (addTimber(o, 0.81, n, a, 0.074, 0.085, 1),
          addTimber(o, 0.86, n, a, 0.019, 0.095, 3),
          addTimber(o, 0.265, n, a, 0.044, 0.068, 1));
      for (let o = -9; o < 8.99; o += 1.8)
        if (!(s && Math.abs(o + 5.4) < 0.7)) {
          if (
            (addTimber(o, 0.46, n, 0.087, 1.03, 0.095, 2),
            addTimber(o, 0.954, n, 0.13, 0.078, 0.129, 3),
            addTimber(o, 0.78, n, 0.16, 0.074, 0.146, 1),
            addTimber(o, 0.24, n, 0.137, 0.099, 0.14, 1),
            !s || Math.abs(o + 7.2) > 0.2)
          )
            for (let a of [0.36, 0.72, 1.08, 1.44]) addTimber(o + a, 0.53, n, 0.027, 0.5, 0.031, 0);
          addTimber(o, -0.54, 0, 0.23, 0.24, e * 2 + 1, 0);
        }
      for (let o of [-7.2, 5.4])
        i === -1
          ? (addTimber(o, 5.4, n, 0.27, 20, 0.27, 2),
            addTimber(o, 1.1, n, 0.3, 0.58, 0.3, 1),
            addTimber(o, 1.39, n, 0.31, 0.066, 0.31, 3),
            addTimber(o, 4.29, n, 0.98, 0.24, 0.87, 1),
            addTimber(o, 4.58, n, 1.21, 0.16, 1.01, 2),
            addTimber(o, 4.1, n - t * 0.56, 0.13, 0.16, 1.84, 2),
            lamp(o, 3.06, n - t * 1.12, 0.91))
          : (addTimber(o, 1.04, n, 0.12, 0.43, 0.12, 1),
            addTimber(o, 1.42, n, 0.28, 0.42, 0.28, 6),
            (planParts.at(-1).lantern = !0),
            addTimber(o, 1.65, n, 0.38, 0.088, 0.38, 2));
    }
    if (i === -1)
      for (let t of [-7.2, 5.4])
        (addTimber(t, 4.92, 0, 0.48, 0.38, 8.85, 2), addTimber(t, 4.64, 0, 0.31, 0.13, 8.31, 1));
  }
  function facade(i, e, t) {
    let n = t < 4 ? 1 : -1,
      s = i === -1 ? 11.3 : 15.5,
      o = i === -1 ? -2 : 0;
    for (let a of [-4.33, 0, 4.33]) {
      let l = n * (2.25 + Math.sin(e * 2.3 + a) * 0.8);
      (addTimber(o, a, l, s, 3.5, 0.21, 4, s * 3.1, 11),
        addTimber(o, a - 1.84, l, s + 1.2, 0.54, 5.6, 2),
        addTimber(o, a + 1.85, l, s + 2.1, 0.18, 6.5, 0),
        addTimber(o, a - 1.49, l + n * 2.79, s + 1.4, 0.14, 0.165, 1),
        railing(o, a - 1.64, l + n * 2.52, s + 0.91, !1, !1));
      for (let c = -2; c <= 2; c++) {
        let h = o + c * (s / 4);
        (addTimber(h, a, l + 0.28 * n, 0.28, 4.37, 0.32, 2),
          addTimber(h, a + 1.52, l + n * 0.63, 0.73, 0.15, 1.42, 1),
          c % 2 && e % 2 === 0 && lamp(h, a + 0.79, l + n * 1.22, 0.72));
      }
    }
    for (let a of [-1, 1])
      (addTimber(o + a * s * 0.5, 0, -2 * n, 0.46, 13.1, 8.81, 2),
        addTimber(o + a * (s * 0.5 - 0.24), 0, n * 4.2, 0.31, 13.12, 0.35, 1));
  }
  // One structural assembly, not a stack of unrelated scenery cells.
  // The whole roof, hanging lamps and all five floors share a cut.
  function bellTower() {
    subdivide = false;
    const buildSide = (angle) => {
      const basis = quat().setFromAxisAngle(axisY, angle);
      return (x, y, z, w, h, d, k, u = 0, v = 0, slope = 0, roll = 0) => {
        const p = vec(x, y, z).applyQuaternion(basis);
        const rotation = basis.clone().multiply(quat().setFromEuler(new THREE.Euler(slope, 0, roll, "ZXY")));
        addTimber(p.x, p.y, p.z, w, h, d, k, u, v, rotation);
      };
    };
    for (let floor = 0; floor < 5; floor++) {
      const y = -17 + 7 * floor,
        wall = 6.54 - floor * 0.687,
        roof = wall + 3.62;
      addTimber(0, y - 0.25, 0, wall * 2 + 4.3, 0.62, wall * 2 + 4.3, 2);
      addTimber(0, y + 0.059, 0, wall * 2 + 4.39, 0.066, wall * 2 + 4.39, 3);
      addTimber(0, y + 5.42, 0, wall * 2 + 0.87, 0.68, wall * 2 + 0.87, 1);
      for (let s = 0; s < 4; s++) {
        const a = (s * pi) / 2,
          side = buildSide(a);
        const world = (x, y, z) => vec(x, y, z).applyAxisAngle(axisY, a);
        side(0, y + 2.28, wall, wall * 2, 4.33, 0.21, 4, wall * 6, 12);
        side(0, y + 4.39, wall + 0.25, wall * 2 + 0.81, 0.4, 0.59, 1);
        side(0, y + 3.89, wall + 0.23, wall * 2, 0.68, 0.23, 22, 26, 2);
        side(0, y + 0.48, wall + 0.04, wall * 2 + 0.44, 0.92, 0.4, 2);
        side(0, y + 0.98, wall + 0.31, wall * 2 + 0.41, 0.089, 0.15, 3);
        side(0, y + 1.31, wall + 2, wall * 2 + 4, 0.145, 0.19, 1);
        side(0, y + 1.4, wall + 2, wall * 2 + 4, 0.042, 0.19, 3);
        side(0, y + 0.53, wall + 2, wall * 2 + 4, 0.093, 0.11, 1);
        for (let i = -2; i < 2; i++) {
          const x = i * wall * 0.5;
          side(x, y + 2.45, wall + 0.19, 0.42, 5.1, 0.53, 1);
          side(x, y + 3.48, wall + 0.22, 0.49, 0.14, 0.57, 3);
          side(x, y + 4.26, wall + 0.51, 0.88, 0.29, 2.44, 2);
          side(x, y + 4.62, wall + 0.89, 1.47, 0.28, 3.04, 1);
          if (i % 2 !== 0) {
            const p = world(x, y + 3.14, wall + 1.52);
            lamp(p.x, p.y, p.z, 1.04);
          }
        }
        for (let j = -5; j < 5; j++) side((j * (wall + 2)) / 5, y + 0.71, wall + 2, 0.145, 1.43, 0.17, 2);
        // Double-curved eaves. Pitch decreases toward the rim while the
        // final span on each side kicks the corner up to the ridge.
        for (let k = 0; k < 5; k++) {
          const depth = roof / 5,
            r = (k + 0.5) * depth,
            t = r / roof;
          const h = y + 4.64 + 2.35 * (1 - t) ** 2;
          const slope = Math.atan2(4.7 * (1 - t), roof);
          side(0, h, r, 2 * r + depth, 0.286, depth / Math.cos(slope) + 0.06, 24, 0, 0, slope);
        }
        const rim = roof - 0.2;
        side(0, y + 4.56, rim, roof * 1.58, 0.38, 0.47, 2);
        side(0, y + 4.48, rim + 0.21, roof * 1.58, 0.105, 0.12, 3);
        for (let sign of [-1, 1]) {
          const cx = sign * roof * 0.908,
            theta = sign * 0.209;
          side(cx, y + 4.91, rim - 0.85, roof * 0.286, 0.35, 2.34, 24, 0, 0, 0, theta);
          side(cx, y + 4.806, rim, roof * 0.293, 0.35, 0.46, 2, 0, 0, 0, theta);
          side(cx, y + 4.731, rim + 0.21, roof * 0.293, 0.105, 0.12, 3, 0, 0, 0, theta);
          side(cx, y + 4.18, rim - 0.32, 0.096, 1.35, 0.096, 3);
          side(cx, y + 3.38, rim - 0.32, 0.36, 0.68, 0.36, 3);
          side(sign * (wall - 0.66), y + 2.03, wall + 0.653, 0.62, 2.78, 0.074, 23);
        }
        brace(world(0, y + 6.84, 0), world(roof, y + 4.98, roof), 0.32, 3);
      }
    }
    addTimber(0, 21, 0, 0.36, 7.24, 0.36, 3);
    for (let i = 0; i < 7; i++)
      addTimber(
        0,
        19.4 + i * 0.56,
        0,
        2.45 - i * 0.302,
        0.21,
        2.45 - i * 0.302,
        i % 2 ? 2 : 3,
        0,
        0,
        quat().setFromAxisAngle(axisY, 0.785),
      );
    for (let z of [-4.5, 4.5])
      for (let x of [-4.5, 4.5]) {
        addTimber(x, -22, z, 0.77, 10, 0.77, 1);
        addTimber(x, -25.2, z, 1.58, 0.65, 1.58, 3);
        addTimber(x, -23, z, 1.32, 0.36, 1.32, 2);
        brace(vec(x, -25, z), vec(x * 1.71, -17, z * 1.71), 0.49, 2);
      }
    addTimber(0, -27, 0, 11.6, 0.96, 11.6, 2);
  }
  function abyssLayout(i, e, t) {
    return e === 4 && t === 0 && i === 0
      ? "walk"
      : e === 4 && t === 0 && i < 0 && i >= -5
        ? "span"
        : Math.abs(t) > 5 || i > 0 || i < -5 || e < 1 || e > 7
          ? null
          : i === -2 && t === -1 && e === 3
            ? "refuge"
            : (i === -2 && e === 5 && t <= 2) ||
                (i === -1 && e === 5 && t >= -1) ||
                (i === -3 && e === 2 && t <= 0) ||
                (i === -4 && e === 3 && t >= 2)
              ? "facade"
              : t === -3 && e === 4
                ? "cross"
                : i === -3 && t === -2 && e === 4
                  ? "hanging"
                  : e === 3 && t === 1 && i === -2
                    ? "hall"
                    : "air";
  }
  function layout(i, e, t) {
    if (i === -4 && e === 0 && t === 6) return "bellTower";
    let n = abyssLayout(i, t, e);
    if (n) return n === "air" ? void 0 : n;
    let s = Math.abs(i - 6 * Math.round(i / 6)),
      r = mod(-t, 8) === 4;
    if (e !== 0 && mod(e, 4) === 1 && s === 0) return "walk";
    if ((t === 4 && e === 3) || (e !== 0 && mod(e, 4) === 1 && r && !(t === 4 && e === 1))) return "cross";
    if (!e && !s) return pathStyle(i, t);
    if (!e && r) return "cross";
    if (mod(i, 6) === 1 && e === 1 && mod(-t, 8) === 5) return "upper";
    if (s === 3 && mod(t, 4) === 2) return "spire";
    if (mod(t, 4) === 2 && mod(e, 4) === 2 && s !== 3) return "highway";
    if ((s === 0 && Math.abs(e) < 5) || (r && Math.abs(e) < 2)) return;
    if (s === 1 && !r && mod(-t, 8) !== 5 && e >= -1 && e <= 1 && mod(-t, 4) !== 0) return "hanging";
    if ((!e && s === 1) || (s === 1 && Math.abs(e) < 3 && mod(t, 8) !== 2)) return;
    let o = hashCell(i, e, t),
      a = mod(t, 8) === 6 || mod(t, 8) === 5 || s === 3;
    if (o % 100 < (a ? 67 : 26)) return "hall";
  }
  function gateStyle(i, e, t) {
    return !e && mod(-t, 8) === 4 && i !== 0 ? mod(i / 6 + Math.floor(t / 8), 3) : -1;
  }
  function gate(i) {
    let e = 5.87 + i * 0.43;
    for (let t of [-1, 1]) {
      for (let n of [-2.32, 2.32])
        (addTimber(n, e * 0.5, t * 2.62, 0.44, e, 0.44, 1),
          addTimber(n, 0.32, t * 2.62, 0.71, 0.64, 0.71, 2),
          addTimber(n, 1.15, t * 2.62, 0.49, 0.078, 0.49, 3),
          addTimber(n, e - 0.64, t * 2.62, 0.76, 0.17, 1.24, 3),
          addTimber(n, e - 0.33, t * 2.62, 1.02, 0.33, 1.7, 2),
          lamp(n, t === 1 ? e - 1.72 : e - 1.93, t * 1.86, 1.34));
      (addTimber(0, e - 0.2, t * 2.62, 7.6, 0.47, 0.6, 1),
        addTimber(t * 2.86, e - 0.33, 0, 0.41, 0.45, 8, 2),
        addTimber(t * 2.86, e - 0.65, 0, 0.16, 0.16, 7.9, 3),
        addTimber(t * 2.8, e - 0.98, 0, 0.13, 0.52, 3.37, 23),
        (planParts.at(-1).lintel = t));
    }
    for (let t = 0; t < (i ? 2 : 1); t++) {
      let n = 4.68 - t * 0.72,
        s = e + t * 2.64;
      addTimber(0, s + 0.13, 0, n * 1.72, 0.42, n * 2.21, 2);
      for (let r of [-1, 1])
        (addTimber(
          r * n * 0.51,
          s + 0.89,
          0,
          n * 1.15,
          0.26,
          n * 2.31,
          15,
          0,
          0,
          quat().setFromAxisAngle(axisZ, -r * 0.25),
        ),
          addTimber(0, s + 0.55, r * n * 1.09, n * 1.92, 0.13, 0.15, 3),
          addTimber(r * n * 0.98, s + 0.48, 0, 0.093, 0.114, n * 2.24, 3),
          t === 0 && i && addTimber(r * n * 0.49, s + 1.91, 0, 0.16, 1.7, n * 1.28, i === 1 ? 21 : 4, 18, 6));
      t === 0 && i && addTimber(0, s + 1.9, 0, n * 0.9, 1.65, n * 1.19, 4, 12, 6);
    }
    addTimber(0, e + (i ? 4.6 : 1.96), 0, 0.14, 1.24, 0.14, 3);
  }
  var plans = new Map();
  function roomPlan(i, e, t, n) {
    let s = [i, e, t].join(),
      r = hashCell(i, e, t),
      o = vec(i * 18, e * 13, t * 18),
      a = o.clone(),
      l = quat(),
      c = seed;
    seed = r;
    let h = n;
    if (
      (n === "hall" &&
        (a.add(vec(random() * 4 - 2, random() * 4 - 2, random() * 4 - 2)),
        l
          .setFromAxisAngle([axisZ, axisZ, axisX, axisY][r % 4], [0, 1, -1, 2, 0][(r >>> 6) % 5] * pi * 0.5)
          .multiply(quat().setFromAxisAngle(axisY, Math.floor(random() * 4) * pi * 0.5)),
        (h += ":" + ((r >>> 5) % 6))),
      n === "upper" && a.add(vec(-2.5, -5.86, -2.04)),
      n === "refuge" && a.add(vec(-5.4, 6.86, -2.83)),
      n === "walk" && (h += ":" + [mod(-t, 8), e !== 0, gateStyle(i, e, t)].join()),
      n === "cross" && (h += ":" + (!e && mod(i, 6) === 1)),
      n === "hanging" && (h += ":" + (mod(i, 6) === 1) + ":" + mod(t, 2)),
      n === "span" && (h += ":" + i),
      n === "facade" && (h += ":" + s),
      n === "spire")
    ) {
      let u = spireStyle(i, t);
      h += ":" + u + ":" + (u === 0 ? hashCell(i, 0, t) % 5 : u === 1 ? mod(e, 12) : u === 3 ? mod(e, 3) : 0);
    }
    return (
      (seed = c),
      {
        id: s,
        i,
        j: e,
        k: t,
        number: r,
        center: o,
        origin: a,
        base: l,
        kind: n,
        plan: h,
        home: n !== "hall" && n !== "facade",
        pose: { p: a, q: l },
      }
    );
  }
  function makeRoom(i) {
    if (plans.has(i.plan)) return plans.get(i.plan);
    let { i: e, j: t, k: n, kind: s, number: r } = i,
      o = !0,
      a = seed;
    seed = 1777;
    for (let l of i.plan) seed = hashCell(seed, l.charCodeAt(0), 191);
    if (((planParts = []), (subdivide = o), s === "hanging" && gallery(e, t, n), s === "refuge")) {
      teaHouse(!0, 0, !1, !0);
      for (let l of [-3.85, 3.85])
        (addTimber(l, -3.1, 0, 0.3, 6, 0.3, 1), addTimber(l, -2, 2, 0.69, 3.57, 0.12, 23));
    }
    if (s === "bellTower") bellTower();
    if ((s === "span" && bridge(e), s === "facade" && facade(e, t, n), s === "walk")) {
      path(n, o);
      let l = gateStyle(e, t, n);
      if (l >= 0) {
        const archStart = planParts.length;
        gate(l);
        for (let k = archStart; k < planParts.length; k++) planParts[k].arch = true;
      }
    }
    if (s === "walk" && t !== 0) {
      for (let l of [-1.5, 1.5])
        (addTimber(l, -0.64, 0, 0.35, 0.28, 18, 2), addTimber(l, -0.77, 0, 0.31, 0.054, 18, 3));
      for (let l = -8.5; l < 9; l += 3.4) {
        addTimber(0, -0.68, l, 4.6, 0.32, 0.31, 1);
        for (let c of [-1, 1]) addTimber(1.52 * c, -0.97, l, 0.73, 0.23, 0.5, 0);
      }
    }
    if (
      (s === "tea" && teaRoom(o),
      s === "moon" && moonGarden(o),
      s === "books" && library(o),
      s === "stage" && theatre(o),
      s === "vine" && arbour(o),
      s === "cross" && crossing(!t && mod(e, 6) === 1),
      s === "upper")
    ) {
      (teaHouse(o, 0, !1, !0), addTimber(0, -0.08, 5.46, 4, 0.16, 0.72, 7));
      for (let l of [-1, 1]) {
        railing(1.94 * l, 0.02, 5.75, 1.32, !0, !1);
        for (let c of [-3.4, 3.4])
          (addTimber(4.9 * l, -3.89, c, 0.42, 6.66, 0.39, 1),
            addTimber(4.9 * l, -1.04, c, 0.76, 0.39, 0.72, 2),
            brace(vec(4.9 * l, -3.6, c), vec(2 * l, -0.7, c), 0.24, 0));
        addTimber(4.97 * l, -3.6, 3.38, 0.85, 5, 0.08, 23);
      }
    }
    if ((s === "spire" && spire(e, spireStyle(e, n) === 1 ? mod(t, 12) : t, n, o), s === "highway")) {
      addTimber(0, -0.45, 0, 18, 1, 3, 2);
      for (let l of [-1, 1]) {
        addTimber(0, 0.6, l * 1.52, 18, 0.14, 0.12, 1);
        for (let c of [-9, -3, 3]) addTimber(c, 0.3, l * 1.52, 0.15, 0.75, 0.16, 1);
        addTimber(0, -0.64, l * 1.51, 18, 0.22, 0.06, 3);
      }
    }
    (s === "hall" && hall(r, o), (subdivide = !1));
    for (let l of planParts) l.plant && (l.shell = !1);
    return (plans.set(i.plan, planParts), (seed = a), planParts);
  }
  function loadRoom(i, e, t, n, s) {
    let r = city.cells.get([i, e, t].join()),
      o = makeRoom(r).map((u) => ({ ...u })),
      a = new THREE.Group(),
      l = instances(o.filter((u) => !u.lantern && !u.plant)),
      c = o.filter((u) => u.plant);
    if (c.length) {
      let u = instances(c, leafCard);
      ((u.material = plantMaterial), a.add(u));
    }
    let h = o.filter((u) => u.lantern);
    (h.length && a.add(instances(h, lampGeometry)),
      a.add(l),
      scene.add(a),
      Object.assign(r, {
        g: a,
        mesh: l,
        detail: n,
        list: o,
        lamps: o.filter((u) => u.lantern),
      }),
      poseRoom(r));
    for (let u of removed.get(r.id) || []) hidePart(r, u);
    return r;
  }
  function unloadRoom(i) {
    scene.remove(i.g);
    for (let e of i.g.children) e.isInstancedMesh && e.dispose();

    i.g = i.list = i.lamps = i.mesh = null;
  }
  var buildQueue = [];
  function cellRadius(i) {
    if (i === "bellTower") return 32;
    return i === "walk" ? 22 : i === "hall" ? 27 : i === "cross" || i === "upper" || i === "refuge" ? 24 : 16;
  }
  var city = streamRooms(scene, woodMaterial, roomPlan, makeRoom, layout, cellRadius, removed);
  function streamCity(i) {
    city.update(i);
    let e = i
      .toArray()
      .map((n) => Math.round(n / 3))
      .join();
    if (streamCity.last !== e) {
      ((streamCity.last = e), (buildQueue.length = 0));
      let n = Math.round(i.x / 18),
        s = Math.round(i.y / 13),
        r = Math.round(i.z / 18);
      for (let [o, a] of rooms)
        i.distanceToSquared(a.center) > (detailDistance + cellRadius(a.kind) + 14) ** 2 &&
          (unloadRoom(a), rooms.delete(o));
      for (let o = n - 7; o <= n + 7; o++)
        for (let a = s - 9; a <= s + 9; a++)
          for (let l = r - 7; l <= r + 7; l++) {
            let c = layout(o, a, l);
            if (!c) continue;
            let h = Math.hypot(o * 18 - i.x, a * 13 - i.y, l * 18 - i.z) - cellRadius(c);
            if (h > detailDistance + 8) continue;
            let u = [o, a, l].join();
            rooms.has(u) || buildQueue.push({ id: u, i: o, j: a, k: l, kind: c, distance: h });
          }
      buildQueue.sort((o, a) => a.distance - o.distance);
    }
    let t = performance.now();
    for (
      ;
      buildQueue.length && !(buildQueue.at(-1).distance > detailDistance + 4 && performance.now() - t > 2.8);
    ) {
      let { id: s, i: r, j: o, k: a, kind: l } = buildQueue.pop(),
        c = loadRoom(r, o, a, !0, l);
      rooms.set(s, c);
    }
  }
  var unitBounds = new THREE.Box3(vec(-0.5, -0.5, -0.5), vec(0.5, 0.5, 0.5));
  function hidePart(i, e) {
    let t = i.list[e];
    t &&
      ((t.gone = !0),
      t.batch.setMatrixAt(t.slot, mat4().makeScale(0, 0, 0)),
      (t.batch.instanceMatrix.needsUpdate = !0));
  }
  var audioCtx,
    foley,
    echo,
    muted = !1,
    notes = [146.83, 196, 220, 164.81, 207.65, 130.81],
    plucks = new Map();
  // Synthesise the six plucks off the render thread. Keep the synchronous
  // path for an immediate first input or a page that prohibits blob workers.
  function cachePluck(index, samples) {
    const buffer = audioCtx
      ? audioCtx.createBuffer(1, samples.length, 32000)
      : new AudioBuffer({ length: samples.length, sampleRate: 32000 });
    buffer.copyToChannel(samples, 0);
    plucks.set(index, buffer);
  }
  function preparePlucks() {
    if (!window.Worker || !window.AudioBuffer) return;
    const source =
      synthesizeString.toString() +
      `
            onmessage=({data})=>{
              data.forEach((hz,index)=>{
                const samples=synthesizeString(32000,hz,index%3);
                postMessage({index,samples},[samples.buffer]);
              });
              close();
            };`;
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    try {
      const worker = new Worker(url);
      worker.onmessage = ({ data }) => {
        if (!plucks.has(data.index)) cachePluck(data.index, data.samples);
      };
      worker.postMessage(notes);
    } catch {
      // Fx computes individual notes on demand if workers are unavailable.
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (window.AudioContext) preparePlucks();
  function pluckNote(i) {
    if (!audioCtx || muted) return;
    const index = (i - 1) % notes.length;
    if (!plucks.has(index)) cachePluck(index, synthesizeString(32000, notes[index], index % 3));
    const source = audioCtx.createBufferSource();
    source.buffer = plucks.get(index);
    source.connect(foley.bus);
    source.connect(echo);
    source.start(audioCtx.currentTime);
  }

  // Chrome may synchronously initialise its audio device on construction.
  // Do this before the first frame, keeping playback behind user input.
  function createAudio() {
    if (audioCtx || !window.AudioContext) return;
    try {
      const audio = new AudioContext(),
        delay = audio.createDelay(),
        gain = audio.createGain();
      delay.delayTime.value = 0.155;
      gain.gain.value = 0.208;
      delay.connect(gain);
      gain.connect(delay);
      foley = Chord.Foley.create(audio);
      gain.connect(foley.bus);
      echo = delay;
      audioCtx = audio;
    } catch {
      // A browser may require a gesture even to construct the context.
    }
  }
  createAudio();
  if (audioCtx?.state === "running") audioCtx.suspend().catch(() => {});
  function effect(kind, pan = 0, gain = 1) {
    if (!muted && audioCtx) foley.play(kind, pan, gain);
  }
  function wakeAudio() {
    if (muted) return;
    createAudio();
    if (audioCtx?.state === "suspended") audioCtx.resume().catch(() => {});
  }
  function chime(i, e = 0, t = 0.5) {
    if (!audioCtx || muted) return;
    let n = audioCtx.sampleRate,
      s = audioCtx.createBuffer(1, Math.floor(n * 2.6), n),
      r = s.getChannelData(0),
      o = Math.round(n / i),
      a = new Float32Array(o);
    for (let c = 0; c < o; c++) a[c] = Math.random() * 2 - 1;
    for (let c = 0; c < r.length; c++) {
      let h = c % o,
        u = c / n,
        f = a[h];
      a[h] = 0.4968 * (f + a[(h + 1) % o]);
      let p = tau * i * u;
      r[c] =
        t *
        (f * 0.67 * Math.exp(-u * 1.5) +
          0.21 * Math.sin(p) * Math.exp(-u * 3.1) +
          0.12 * Math.sin(p * 2.012) * Math.exp(-u * 4) +
          0.18 * (Math.random() - 0.5) * Math.exp(-u * 54));
    }
    let l = audioCtx.createBufferSource();
    ((l.buffer = s), l.connect(foley.bus), l.connect(echo), l.start(audioCtx.currentTime + e));
  }
  function whoosh() {
    if (!audioCtx || muted) return;
    let i = audioCtx.sampleRate,
      e = audioCtx.createBuffer(1, i * 0.55, i),
      t = e.getChannelData(0),
      n = 0;
    for (let r = 0; r < t.length; r++) {
      let o = r / i;
      ((n = 0.69 * n + 0.31 * (Math.random() - 0.5)),
        (t[r] =
          n * Math.exp(-Math.abs(o - 0.09) * 23) +
          0.055 * Math.sin(tau * o * (1790 - 1090 * o)) * Math.exp(-o * 9)));
    }
    let s = audioCtx.createBufferSource();
    ((s.buffer = e), s.connect(foley.bus), s.start(audioCtx.currentTime));
  }
  var autoPlay = !1,
    autoTimer = 8.8,
    pluckAge = 30,
    chops = 0,
    pluckOrigin = vec();
  function interpolateRoom(i) {
    if (
      i.home ||
      (i.verse !== verse &&
        ((i.previous = poseAt(i, Math.max(0, verse - 1))),
        (i.next = poseAt(i, verse)),
        (i.delay = Math.min(0.52, i.previous.p.distanceTo(pluckOrigin) * 0.007)),
        (i.pose = { p: vec(), q: quat() }),
        (i.verse = verse),
        (i.finished = !1)),
      i.finished)
    )
      return;
    let e = clamp((pluckAge - i.delay) / 1.12, 0, 1),
      t = ease(e);
    (i.pose.p.lerpVectors(i.previous.p, i.next.p, t),
      i.pose.q.slerpQuaternions(i.previous.q, i.next.q, t),
      (i.previous.p.distanceToSquared(i.next.p) > 1e-4 || i.previous.q.angleTo(i.next.q) > 0.005) &&
        (i.pose.p.y += Math.sin(e * pi) * 1.4),
      (i.finished = e >= 1));
  }
  function poseRoom(i) {
    (interpolateRoom(i), i.g.position.copy(i.pose.p), i.g.quaternion.copy(i.pose.q));
  }
  function pluck() {
    pluckAge < 1.65 ||
      ((pluckAge = 0),
      verse++,
      (autoTimer = 8.8),
      pluckOrigin.copy(player),
      pluckNote(verse),
      battle.pulse());
  }
  function animateCity(i) {
    for (let e of rooms.values()) if (!e.home) poseRoom(e);
  }
  const handScene = new THREE.Scene(),
    hands = new THREE.Group();
  handScene.add(hands);
  var lightSprites = new THREE.BufferGeometry(),
    lightPositions = new Float32Array(512 * 3);
  lightSprites.setAttribute("position", new THREE.BufferAttribute(lightPositions, 3));
  var glow = new THREE.Points(
    lightSprites,
    new THREE.ShaderMaterial({
      uniforms: { pulse: pulseUniform },
      transparent: !0,
      blending: THREE.AdditiveBlending,
      depthWrite: !1,
      vertexShader: `varying float weight;void main(){
 vec4 p=viewMatrix*vec4(position,1.);
 float d=max(.01,-p.z);weight=1.-smoothstep(12.,36.,length(p.xyz));
 p.z+=min(.57,d*.5);
 gl_Position=projectionMatrix*p;
 gl_PointSize=clamp(1860./d,2.,520.);
 }`,
      fragmentShader: `uniform float pulse;varying float weight;
 void main(){float r=length(gl_PointCoord-.5)*2.;
 float v=(exp(-r*r*5.)*.135+exp(-r*5.)*.23)*(1.-smoothstep(.67,1.,r));
 gl_FragColor=vec4(1.,.37,.045,v*weight*(1.+pulse*.51));}`,
    }),
  );
  glow.frustumCulled = !1;
  scene.add(glow);
  function updateLights() {
    let i = 0,
      e = [];
    for (let t of rooms.values())
      if (!(t.g.position.distanceToSquared(player) > 58 ** 2)) {
        for (let n of t.lamps) {
          let s = vec().setFromMatrixPosition(n.matrix);
          if (
            !n.gone &&
            (s
              .applyQuaternion(t.g.quaternion)
              .add(t.g.position)
              .toArray(lightPositions, i++ * 3),
            s.distanceToSquared(player) < 22 ** 2 && e.push(s),
            i === 512)
          )
            break;
        }
        if (i === 512) break;
      }
    (e.sort((t, n) => t.distanceToSquared(player) - n.distanceToSquared(player)),
      lamps.forEach((t, n) => (e[n] ? t.copy(e[n]) : t.set(0, -900, 0))),
      (lightSprites.attributes.position.needsUpdate = !0),
      lightSprites.setDrawRange(0, i));
  }
  var embers = [];
  for (let i = 0; i < 2200; i++)
    embers.push((random() - 0.5) * 60, (random() - 0.5) * 60, (random() - 0.5) * 60);
  var emberGeom = new THREE.BufferGeometry();
  emberGeom.setAttribute("position", new THREE.Float32BufferAttribute(embers, 3));
  var dust = new THREE.Points(
    emberGeom,
    new THREE.ShaderMaterial({
      uniforms: { clock: timeUniform },
      transparent: !0,
      depthWrite: !1,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float clock;varying float alpha;
void main(){vec3 p=position+vec3(sin(clock*.35+position.x),-clock*.38,cos(clock*.25+position.z));
p=mod(p-cameraPosition+30.,60.)-30.;alpha=1.3*max(0.,1.-length(p)/28.)*(.68+.32*sin(clock+position.x));
vec4 v=viewMatrix*vec4(p+cameraPosition,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(79./-v.z,1.,6.);}`,
      fragmentShader:
        "varying float alpha;void main(){gl_FragColor=vec4(1.,.48,.12,alpha*(1.-2.*distance(vec2(.5),gl_PointCoord)));}",
    }),
  );
  dust.frustumCulled = !1;
  scene.add(dust);
  var player = vec(-26.32, 1.62, 72),
    velocity = vec(),
    cameraRoll = quat(),
    gravityBasis = quat(),
    yaw = pi / 2,
    pitch = -0.091,
    dashTime = 0,
    keys = {},
    looking = !1,
    waiting = !0,
    statusText = "",
    statusTimer = 0;
  function notifyPlayer(i) {
    ((statusText = i), (statusTimer = 1.25));
  }
  var eyeHeight = 1.62,
    headMargin = 0.17,
    playerRadius = 0.236,
    grounded = !1,
    jumpBuffer = 0,
    coyote = 0,
    stepOffset = 0,
    stride = 0,
    fallTime = 0,
    checkpoint = vec(-26.32, eyeHeight, 72),
    obstacles = [],
    playerLocal = vec();
  function colliders() {
    obstacles.length = 0;
    battle.colliders(obstacles, player, playerRadius, eyeHeight, headMargin);
    let i = mat4().makeRotationFromQuaternion(gravityBasis.clone().invert());
    playerLocal.copy(player).applyMatrix4(i);
    let e = mat4();
    for (let t of rooms.values()) {
      if (t.g.position.distanceToSquared(player) > 26 ** 2) continue;
      let n = mat4().multiplyMatrices(i, t.g.matrixWorld);
      for (let s of t.list) {
        if (s.gone || s.plant) continue;
        e.multiplyMatrices(n, s.matrix);
        let r = e.elements,
          o = (Math.abs(r[0]) + Math.abs(r[4]) + Math.abs(r[8])) * 0.5,
          a = (Math.abs(r[1]) + Math.abs(r[5]) + Math.abs(r[9])) * 0.5,
          l = (Math.abs(r[2]) + Math.abs(r[6]) + Math.abs(r[10])) * 0.5;
        Math.abs(playerLocal.x - r[12]) > o + 3 ||
          Math.abs(playerLocal.y - r[13]) > a + 5 ||
          Math.abs(playerLocal.z - r[14]) > l + 3 ||
          obstacles.push([
            r[12] - o - playerRadius,
            r[13] - a - headMargin,
            r[14] - l - playerRadius,
            r[12] + o + playerRadius,
            r[13] + a + eyeHeight,
            r[14] + l + playerRadius,
          ]);
      }
    }
  }
  function overlap(x, y, z) {
    outer: for (const b of obstacles) {
      if (x <= b[0] || x >= b[3] || y <= b[1] || y >= b[4] || z <= b[2] || z >= b[5]) continue;
      if (b.planes)
        for (const plane of b.planes) {
          const n = plane.normal;
          const hi = n.y > 0 ? headMargin : -eyeHeight;
          const far =
            n.x * x + n.y * (y + hi) + n.z * z + plane.constant + playerRadius * Math.hypot(n.x, n.z);
          if (far <= 0) continue outer;
        }
      return b;
    }
  }
  function hasFloor() {
    return !!overlap(playerLocal.x, playerLocal.y - 0.008, playerLocal.z);
  }
  function moveAxis(i, e) {
    if (!e) return !1;
    let t = playerLocal[i];
    playerLocal[i] += e;
    let n = overlap(playerLocal.x, playerLocal.y, playerLocal.z);
    if (!n) return !1;
    if (i !== "y" && grounded && n[4] - playerLocal.y <= 0.315) {
      let o = playerLocal.y;
      for (let a = 0; a < 6 && n && n[4] - o <= 0.315; a++)
        ((playerLocal.y = n[4] + 1e-5), (n = overlap(playerLocal.x, playerLocal.y, playerLocal.z)));
      if (!n) return ((stepOffset += playerLocal.y - o), !1);
      playerLocal.y = o;
    }
    let s = 0,
      r = 1;
    for (let o = 0; o < 12; o++) {
      let a = (s + r) * 0.5;
      ((playerLocal[i] = t + e * a),
        overlap(playerLocal.x, playerLocal.y, playerLocal.z) ? (r = a) : (s = a));
    }
    return ((playerLocal[i] = t + e * s), (velocity[i] = 0), !0);
  }
  function warp(i = -5) {
    statusTimer = 0;
    if (passage.active && !passageMove) passage.end();
    battle.relocate();
    (player.set(0, eyeHeight + (i === -19.35 ? 0.081 : 0), i),
      velocity.setScalar(0),
      cameraRoll.identity(),
      gravityBasis.identity(),
      (grounded = !0),
      (stepOffset = jumpBuffer = fallTime = dashTime = stride = coyote = 0),
      (yaw = i === -72 ? -0.77 : 0),
      (pitch = i === -72 ? -0.101 : -0.076),
      checkpoint.copy(player),
      streamCity(player));
  }
  var qx = [-47, -83, -101, -119];
  function travel(i) {
    (warp(qx[i]), (pitch = i === 2 ? -0.049 : -0.106), notifyPlayer(placeNames[destinations[i]]));
  }
  function brightness(i) {
    ((exposure.value = clamp(i, 0.77, 1.42)),
      (ui("#exposure").value = Math.round(exposure.value * 100)),
      (ui("#lux").textContent = Math.round(exposure.value * 100) + "%"));
    try {
      localStorage.setItem("chord-light", String(exposure.value));
    } catch {}
  }
  ui("#exposure").oninput = (i) => brightness(i.target.value / 100);
  try {
    brightness(Number(localStorage.getItem("chord-light")) || 1);
  } catch {}
  function abyss() {
    (warp(72),
      (player.x = -26.32),
      (player.z = 72),
      (yaw = pi / 2),
      (pitch = -0.091),
      checkpoint.copy(player),
      streamCity(player));
  }
  function viewTower() {
    warp(72);
    player.x = -50.8;
    player.z = 72;
    yaw = Math.atan2(player.x + 72, player.z - 108);
    pitch = -0.024;
    checkpoint.copy(player);
    streamCity(player);
    battle.survey();
  }
  function eastWindow() {
    (warp(-19.35), (player.x = 2.3), (player.z = -17.05), (yaw = -1.27), (pitch = -0.04));
  }
  function rescue() {
    if (
      (velocity.setScalar(0),
      cameraRoll.identity(),
      gravityBasis.identity(),
      (keys = {}),
      player.copy(checkpoint),
      streamCity(player),
      scene.updateMatrixWorld(),
      colliders(),
      !hasFloor() || overlap(player.x, player.y, player.z))
    )
      for (
        let i = 1;
        i <= 64 &&
        (player.set(
          108 * Math.round(checkpoint.x / 108),
          eyeHeight,
          18 * (Math.round(checkpoint.z / 18) + i),
        ),
        streamCity(player),
        scene.updateMatrixWorld(),
        colliders(),
        !(hasFloor() && !overlap(player.x, player.y, player.z)));
        i++
      );
    ((stepOffset = jumpBuffer = fallTime = dashTime = coyote = 0),
      (grounded = !1),
      streamCity(player),
      notifyPlayer("\u56DE\u5230\u843D\u811A\u5904"));
  }
  function safeFloor() {
    if (
      Math.abs(player.x - 108 * Math.round(player.x / 108)) > 1.13 &&
      Math.abs(player.z + 72 - 144 * Math.round((player.z + 72) / 144)) > 1.3
    )
      return !1;
    for (let i of [-0.68, 0, 0.68])
      for (let e of [-0.68, 0, 0.68]) {
        let t = overlap(player.x + i, player.y - 0.11, player.z + e);
        if (!t || Math.abs(t[4] - player.y) > 0.13) return !1;
      }
    return !0;
  }
  function movePlayer(i) {
    const lastFoot = Math.floor(stride / pi),
      wasGrounded = grounded,
      downSpeed = velocity.y;
    if ((colliders(), overlap(playerLocal.x, playerLocal.y, playerLocal.z))) {
      let r = !1;
      e: for (let o = 1; o <= 26; o++)
        for (let [a, l, c] of [
          [0, 1, 0],
          [1, 0, 0],
          [-1, 0, 0],
          [0, 0, 1],
          [0, 0, -1],
          [0, -1, 0],
        ]) {
          let h = o * 0.09;
          if (!overlap(playerLocal.x + a * h, playerLocal.y + l * h, playerLocal.z + c * h)) {
            (playerLocal.addScaledVector(vec(a, l, c), h), (r = !0));
            break e;
          }
        }
      if (!r) {
        (notifyPlayer("B\u3000\u8FD4\u56DE\u843D\u811A\u5904"), velocity.setScalar(0));
        return;
      }
    }
    let e = vec(inputAxis("KeyD", "KeyA") + axisXStick, 0, inputAxis("KeyS", "KeyW") + axisZStick)
        .clampLength(0, 1)
        .applyAxisAngle(axisY, yaw),
      t = keys.ShiftLeft || keys.ShiftRight || fastStick,
      n = Math.max(1, Math.ceil(i * 120)),
      s = i / n;
    for (let r = 0; r < n; r++) {
      ((grounded = hasFloor() && velocity.y <= 0),
        (coyote = grounded ? 0.105 : coyote - s),
        jumpBuffer > 0 && coyote > 0 && ((velocity.y = 7.6), (grounded = !1), (coyote = jumpBuffer = 0)),
        (jumpBuffer -= s));
      let o = grounded ? 17 : 5.8,
        a = t ? 8.2 : 3.85;
      if (dashTime > 0.69) {
        let c = e.lengthSq() ? e : vec(0, 0, -1).applyAxisAngle(axisY, yaw);
        ((velocity.x = 14 * c.x), (velocity.z = 14 * c.z));
      } else
        for (let c of ["x", "z"])
          velocity[c] = THREE.MathUtils.lerp(velocity[c], e[c] * a, 1 - Math.exp(-o * s));
      velocity.y = Math.max(-35, velocity.y - 22 * s);
      let l = Math.max(1, Math.ceil((velocity.length() * s) / 0.075));
      for (let c = 0; c < l; c++) {
        (moveAxis("x", (velocity.x * s) / l), moveAxis("z", (velocity.z * s) / l));
        let h = velocity.y < 0;
        moveAxis("y", (velocity.y * s) / l) && h && (grounded = !0);
      }
      (grounded && (stride += Math.hypot(velocity.x, velocity.z) * s * 1.86),
        (stepOffset *= Math.exp(-s * 15)));
    }
    const foot = Math.floor(stride / pi);
    if (grounded && foot !== lastFoot) effect("step", foot % 2 ? 0.21 : -0.21, t ? 0.94 : 0.67);
    if (!wasGrounded && grounded && downSpeed < -6) effect("landing", 0, 0.34);
    (player.copy(playerLocal).applyQuaternion(gravityBasis),
      grounded
        ? ((fallTime = 0),
          gravityBasis.angleTo(quat()) < 0.01 &&
            Math.abs(player.y - eyeHeight) < 0.24 &&
            safeFloor() &&
            checkpoint.copy(player))
        : (fallTime += i),
      fallTime > 1.55 && notifyPlayer("B\u3000\u8FD4\u56DE\u843D\u811A\u5904"));
  }
  function restart() {
    passage.end();
    battle.reset();
    verse = 0;
    for (let i of city.cells.values()) i.verse = -1;
    for (let i of rooms.values()) unloadRoom(i);
    (rooms.clear(),
      removed.clear(),
      (streamCity.last = null),
      abyss(),
      velocity.setScalar(0),
      (yaw = pi / 2),
      (pitch = -0.091),
      cameraRoll.identity(),
      gravityBasis.identity(),
      (verse = chops = 0),
      (autoTimer = 8.8),
      (pluckAge = 20),
      (keys = {}),
      (statusTimer = 0),
      streamCity(player));
  }
  const stick = ui("#stick"),
    thumb = stick.querySelector("span");
  let touchStick = null,
    lookPointer = null,
    axisXStick = 0,
    axisZStick = 0,
    fastStick = false;
  function resetStick() {
    axisXStick = axisZStick = 0;
    fastStick = false;
    touchStick = null;
    thumb.style.transform = "";
  }
  function steer(event) {
    if (touchStick !== event.pointerId) return;
    const box = stick.getBoundingClientRect(),
      radius = box.width * 0.36;
    const x = (event.clientX - box.left - box.width * 0.5) / radius;
    const y = (event.clientY - box.top - box.height * 0.5) / radius;
    const dist = Math.hypot(x, y);
    const gain = dist < 0.17 ? 0 : 1 / Math.max(1, dist);
    axisXStick = x * gain;
    axisZStick = y * gain;
    fastStick = dist > 1.21;
    thumb.style.transform = "translate(" + axisXStick * 33 + "px," + axisZStick * 33 + "px)";
  }
  stick.onpointerdown = (e) => {
    if (touchStick !== null || battle.dead) return;
    startInput();
    touchStick = e.pointerId;
    stick.setPointerCapture(touchStick);
    steer(e);
  };
  stick.onpointermove = steer;
  stick.onlostpointercapture = (e) => {
    if (e.pointerId === touchStick) resetStick();
  };
  let hudHidden = false;
  function toggleMenu(i = !document.body.classList.contains("expanded")) {
    if (i !== document.body.classList.contains("expanded")) {
      frameStart = null;
      frameCount = 0;
    }
    if (i && !document.body.classList.contains("expanded")) {
      hudHidden = ui("#hud").hidden;
      ui("#hud").hidden = false;
      keys = {};
      looking = false;
      lookPointer = null;
      resetStick();
      battle.suspend();
    }
    if (!i && document.body.classList.contains("expanded")) ui("#hud").hidden = hudHidden;
    document.body.classList.toggle("expanded", i);
    ui("#pause").hidden = !i;
    ui("#menu").setAttribute("aria-expanded", String(i));
    if (i) ui("#pause").scrollTop = 0;
  }
  function playString() {
    if (passage.active || battle.dead) return;
    if (!battle.destination) {
      pluck();
      return;
    }
    const to = battle.destination;
    keys = {};
    resetStick();
    velocity.setScalar(0);
    battle.suspend();
    lookPointer = null;
    looking = false;
    pluckNote(verse + 1);
    passage.start(to);
  }
  ui("#menu").onclick = () => toggleMenu(true);
  ui("#resume").onclick = () => {
    toggleMenu(false);
    if (!matchMedia("(pointer:coarse)").matches && battle.hostile)
      canvas.requestPointerLock?.()?.catch(() => {});
  };
  ui("#pause").onclick = (e) => {
    if (e.target === e.currentTarget) toggleMenu(false);
  };
  ui("#abyss").onclick = abyss;
  ui("#spire").onclick = viewTower;
  ui("#entry").onclick = () => warp();
  ui("nav").addEventListener("click", () => toggleMenu(false), true);
  function startInput() {
    (wakeAudio(), (waiting = !1), (ui("#hint").style.opacity = 0));
  }
  function look(i, e) {
    ((yaw -= i), (pitch = clamp(pitch - e, -1.55, 1.55)));
  }
  canvas.onpointerdown = (e) => {
    if (battle.dead || passage.active) return;
    toggleMenu(false);
    startInput();
    if (battle.focus.active) {
      if (e.button === 0) battle.focus.down(e);
      else if (e.button === 2) battle.focus.end();
      return;
    }
    looking = true;
    lookPointer = e.pointerId;
    if (e.pointerType === "touch") {
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button === 0) battle.hold(true);
    if (e.button === 2) {
      battle.parry();
    }
    if (!document.pointerLockElement) canvas.requestPointerLock?.()?.catch(() => {});
  };
  // Pointer events report only the first pressed and last released
  // mouse button. Listen to the intermediate transitions too, otherwise
  // pressing guard while the attack button is held gets lost.
  canvas.addEventListener("mousedown", (e) => {
    if (e.buttons !== 3 || battle.dead) return;
    if (e.button === 0 && battle.focus.active) battle.focus.down(e);
    if (e.button === 2 && !battle.focus.active) {
      battle.parry();
    }
  });
  window.addEventListener("mouseup", (e) => {
    if (e.buttons === 0) return;
    if (e.button === 0) {
      battle.focus.up(e);
      battle.hold(false);
    } else if (e.button === 2) battle.unguard();
  });
  canvas.oncontextmenu = (e) => e.preventDefault();
  window.addEventListener("pointerup", (e) => {
    if (battle.focus.up(e)) return;
    if (lookPointer === e.pointerId) {
      looking = false;
      lookPointer = null;
    }
    if (e.button === 0 && e.pointerType !== "touch") battle.hold(false);
    if (e.button === 2) battle.unguard();
  });
  window.addEventListener("pointercancel", (e) => {
    if (e.pointerId === lookPointer) {
      looking = false;
      lookPointer = null;
    }
    if (e.pointerId === touchStick) resetStick();
    if (e.target === canvas) battle.focus.cancel();
  });
  canvas.onpointermove = (e) => {
    if (passage.active || battle.focus.aim(e) || battle.locked) return;
    if (document.pointerLockElement || (looking && lookPointer === e.pointerId)) {
      const speed = e.pointerType === "touch" ? 0.0043 : 0.002;
      look(e.movementX * speed, e.movementY * speed);
    }
  };
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (passage.active || e.ctrlKey || battle.focus.wheel(e) || battle.locked) return;
      e.preventDefault();
      look(-0.00255 * e.deltaX, -0.00255 * e.deltaY);
    },
    { passive: false },
  );
  document.onpointerlockchange = () => {
    if (document.pointerLockElement) toggleMenu(false);
    else {
      keys = {};
      ui("#hint").style.opacity = waiting ? 1 : 0;
    }
  };
  ui("#focusKey").onclick = () => {
    startInput();
    battle.focus.toggle();
  };
  ui("#sendWave").onpointerdown = (e) => {
    e.preventDefault();
    startInput();
    battle.wave();
  };
  ui("#reverb").onclick = () => {
    startInput();
    playString();
  };
  ui("#focusToggle").onclick = () => {
    toggleMenu(false);
    startInput();
    battle.focus.toggle();
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        e.target.tagName === "INPUT" &&
        ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.code)
      ) {
        e.stopImmediatePropagation();
        return;
      }
      if (
        e.target.tagName === "BUTTON" &&
        (e.key === "Enter" || (e.code === "Space" && document.body.classList.contains("expanded")))
      ) {
        e.stopImmediatePropagation();
        return;
      }
      if (passage.active && !["KeyR", "KeyM", "KeyH", "Escape", "KeyI"].includes(e.code)) {
        e.stopImmediatePropagation();
        return;
      }
      if (battle.dead && e.code !== "KeyR") {
        e.stopImmediatePropagation();
        return;
      }
      if (e.code === "Escape" && !document.pointerLockElement && !battle.dead) {
        if (battle.focus.active) battle.focus.end();
        else toggleMenu();
        e.stopImmediatePropagation();
        return;
      }
      if (document.body.classList.contains("expanded")) {
        if (e.code.startsWith("Digit") || ["KeyB", "KeyC", "KeyE"].includes(e.code)) toggleMenu(false);
        else if (!["KeyI", "KeyR", "KeyM", "KeyL"].includes(e.code)) {
          e.stopImmediatePropagation();
          return;
        }
      }
      if (!e.repeat && e.code === "KeyC") {
        startInput();
        battle.focus.toggle();
      }
      if (!e.repeat && e.code === "KeyZ") {
        startInput();
        battle.focus.key(true);
      }
    },
    true,
  );
  window.onkeydown = (i) => {
    i.metaKey ||
      i.ctrlKey ||
      i.altKey ||
      (i.code === "Space" && i.preventDefault(),
      !i.repeat &&
        ([
          "KeyW",
          "KeyS",
          "KeyA",
          "KeyD",
          "KeyV",
          "KeyQ",
          "KeyF",
          "KeyX",
          "KeyE",
          "Space",
          "ArrowRight",
          "ArrowLeft",
          "ArrowUp",
          "ArrowDown",
        ].includes(i.code) && startInput(),
        (keys[i.code] = !0),
        i.code === "Space" && (jumpBuffer = 0.16),
        i.code === "Digit8" && abyss(),
        i.code === "Digit9" && (toggleMenu(false), viewTower()),
        i.code === "Digit0" && warp(),
        i.code === "KeyI" && (document.pointerLockElement ? document.exitPointerLock() : toggleMenu()),
        i.code === "Digit1" && warp(-19.35),
        i.code === "Digit2" && warp(-72),
        i.code === "Digit3" && eastWindow(),
        /^Digit[4-7]$/.test(i.code) && travel(+i.code.slice(-1) - 4),
        i.code === "BracketLeft" && brightness(exposure.value - 0.08),
        i.code === "BracketRight" && brightness(exposure.value + 0.08),
        i.code === "KeyE" && playString(),
        i.code === "KeyR" && (toggleMenu(false), restart()),
        i.code === "KeyB" && rescue(),
        i.code === "KeyL" && ui("#quality").click(),
        i.code === "KeyF" && (battle.focus.active ? battle.focus.strike() : battle.hold(true)),
        i.code === "KeyV" && battle.wave(),
        i.code === "KeyQ" && battle.parry(),
        i.code === "KeyH" && (ui("#hud").hidden = !ui("#hud").hidden),
        i.code === "KeyP" && ui("#auto").click(),
        i.code === "KeyM" && ui("#sound").click(),
        i.code === "KeyX" && battle.dash()));
  };
  window.onkeyup = (i) => {
    if (i.code === "KeyZ") battle.focus.key(false);
    keys[i.code] = false;
    if (i.code === "KeyQ") battle.unguard();
    if (i.code === "KeyF") battle.hold(false);
  };
  window.onblur = () => {
    resetStick();
    lookPointer = null;
    ((keys = {}), (looking = !1), velocity.setScalar(0));
  };
  for (let i of document.querySelectorAll("[data-k]"))
    ((i.onpointerdown = (e) => {
      (startInput(),
        i.setPointerCapture(e.pointerId),
        i.dataset.k === "Space" && (jumpBuffer = 0.16),
        (keys[i.dataset.k] = !0));
    }),
      (i.onlostpointercapture = () => (keys[i.dataset.k] = !1)));
  ui("#pluck").onclick = () => {
    (toggleMenu(false), startInput(), playString());
  };
  ui("#cut").onpointerdown = (i) => {
    startInput();
    i.target.setPointerCapture(i.pointerId);
    if (battle.focus.active) battle.focus.strike();
    else battle.hold(true);
  };
  ui("#cut").onlostpointercapture = () => battle.hold(false);
  ui("#turn").onpointerdown = (e) => {
    startInput();
    e.currentTarget.setPointerCapture(e.pointerId);
    battle.parry();
  };
  ui("#turn").onlostpointercapture = () => battle.unguard();
  ui("#rush").onclick = () => {
    (startInput(), battle.dash());
  };
  ui("#east").onclick = eastWindow;
  document.querySelectorAll("[data-place]").forEach((i) => (i.onclick = () => travel(+i.dataset.place)));
  ui("#back").onclick = () => {
    toggleMenu(false);
    rescue();
  };
  ui("#home").onclick = () => {
    toggleMenu(false);
    restart();
  };
  ui("#tea").onclick = () => warp(-19.35);
  ui("#view").onclick = () => warp(-72);
  ui("#auto").onclick = () => {
    (startInput(),
      (autoPlay = !autoPlay),
      (ui("#auto").innerText = "自动变阵 " + (autoPlay ? "开" : "关")),
      autoPlay && (wakeAudio(), (autoTimer = 2)));
  };
  ui("#sound").onclick = () => {
    ((muted = !muted),
      (ui("#sound").innerText = muted ? "\u58F0\u97F3 \u5173" : "\u58F0\u97F3 \u5F00"),
      muted ? audioCtx?.suspend() : (wakeAudio(), chime(196)));
  };
  ui("#quality").onclick = () => {
    economy = !economy;
    renderScale = 1;
    stable = budgetFrames = budgetMiss = 0;
    resize();
    ui("#quality").textContent = economy ? "画质 轻量" : "画质 精细";
    notifyPlayer(economy ? "轻量画质" : "精细画质");
  };
  if (!document.fullscreenEnabled) ui("#full").hidden = true;
  document.addEventListener("fullscreenchange", () => {
    ui("#full").textContent = document.fullscreenElement ? "窗口" : "全屏";
  });
  ui("#full").onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  const battle = Chord.Battle.create({
    renderer,
    scene,
    camera,
    canvas,
    player,
    velocity,
    hands,
    rooms,
    removed,
    hidePart,
    woodMaterial,
    unitBoxGeometry,
    lampGeometry,
    unitBounds,
    eyeHeight,
    chime,
    wakeAudio,
    whoosh,
    menu: toggleMenu,
    restart,
    strum: pluck,
    crossing: () => passage.active,
    effect,
    waiting: () => waiting,
    grounded: () => grounded,
    economy: () => economy,
    yaw: () => yaw,
    stride: () => stride,
    dashTime: () => dashTime,
    resetWait: () => {
      waiting = true;
    },
    triggerDash: () => {
      dashTime = 0.92;
    },
    cancelMovement: () => {
      keys = {};
      velocity.setScalar(0);
      looking = false;
      lookPointer = null;
      resetStick();
    },
  });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ui("#fault").hidden = false;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    ui("#fault").hidden = true;
    resize();
    paintRequested = true;
  });
  let passageMove = false;
  const passage = Chord.Passage.create({
    wood: woodMaterial,
    box: unitBoxGeometry,
    lamp: lampGeometry,
    audio: effect,
    move(place) {
      passageMove = true;
      try {
        if (place === "五重楼") viewTower();
        else if (place === "万灯渊") abyss();
        else travel({ 月门水庭: 0, 藤花廊: 3, 金扇戏台: 2 }[place]);
        pluckOrigin.copy(player);
        verse++;
        pluckAge = 0;
        autoTimer = 8.8;
        pluckNote(verse + 2);
      } finally {
        passageMove = false;
      }
    },
  });
  var fpsLabel = ui("#fps"),
    frameStart = null,
    frameCount = 0;
  function resetFps() {
    ((frameStart = null), (frameCount = 0), (fpsLabel.textContent = "\u2014"));
  }
  document.addEventListener("visibilitychange", resetFps);
  function queueFrame(i) {
    if (!document.hidden)
      if (frameStart === null) frameStart = i;
      else {
        frameCount++;
        let e = i - frameStart;
        e >= 500 &&
          ((fpsLabel.textContent = String(Math.round((1e3 * frameCount) / e))),
          (frameCount = 0),
          (frameStart = i));
      }
    requestAnimationFrame(stepFrame);
  }
  var lastFrame = performance.now(),
    inputAxis = (i, e) => +!!keys[i] - +!!keys[e];

  fogUniforms.echoOrigin = { value: pluckOrigin };
  fogUniforms.echoAge = { value: pluckAge };
  let firstFrame = true,
    idleFor = 0,
    paintRequested = true;
  for (const name of ["resize", "focus", "pointerdown", "keydown", "input", "fullscreenchange", "click"])
    window.addEventListener(
      name,
      () => {
        paintRequested = true;
        idleFor = 0;
      },
      { passive: true },
    );
  function stepFrame(i) {
    const elapsed = (i - lastFrame) / 1000;
    const stopped =
      !document.hasFocus() || document.hidden || document.body.classList.contains("expanded") || battle.dead;
    if (!firstFrame && !paintRequested && (stopped || (waiting && idleFor > 8 && elapsed < 0.039))) {
      if (stopped) lastFrame = i;
      requestAnimationFrame(stepFrame);
      return;
    }
    if (!paintRequested && !stopped && (!waiting || idleFor < 8)) adapt(elapsed);
    if (waiting) idleFor += Math.min(0.075, elapsed);
    firstFrame = false;
    paintRequested = false;
    let e = Math.min(0.075, Math.max(0, (i - lastFrame) / 1e3));
    if (!stopped) passage.update(e);
    e = battle.timeStep(e);
    ((lastFrame = i), (timeUniform.value += e), (pluckAge += e), (dashTime -= e), (statusTimer -= e));
    updatePalace(e);
    fogUniforms.echoAge.value = pluckAge;
    fogUniforms.economy.value = economy;
    fogUniforms.nearDuel.value = battle.depthOfField;
    renderFrame(i);
  }
  function updatePalace(e) {
    (autoPlay && !waiting && ((autoTimer -= e), autoTimer <= 0 && pluck()),
      (pulseUniform.value = Math.exp(-pluckAge * 2.85)),
      animateCity(e),
      look(inputAxis("ArrowRight", "ArrowLeft") * 1.58 * e, inputAxis("ArrowDown", "ArrowUp") * 1.38 * e),
      cameraRoll.slerp(gravityBasis, 1 - Math.exp(-e * 5.4)),
      camera.quaternion.copy(cameraRoll).multiply(quat().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"))),
      (camera.fov = THREE.MathUtils.lerp(
        camera.fov,
        dashTime > 0.69 ? 82 : 67 - 4.5 * battle.arrival,
        1 - Math.exp(-e * 9),
      )),
      camera.updateProjectionMatrix(),
      streamCity(player),
      scene.updateMatrixWorld(),
      e > 0 && movePlayer(e),
      camera.position
        .copy(player)
        .addScaledVector(
          axisY.clone().applyQuaternion(gravityBasis),
          -stepOffset + (grounded ? 0.02 * Math.sin(stride) * Math.min(1, velocity.length() / 4) : 0),
        ),
      camera.updateMatrixWorld(),
      battle.update(e),
      (ui("#state").textContent =
        statusTimer > 0 ? statusText : "\u659C\u6708\u3000\uFF0F\u3000" + String(chops).padStart(2, "0")),
      (ui("#phrase").textContent =
        ["\u521D\u5F26", "\u79FB\u5ECA", "\u5012\u5F71", "\u56DE\u5EAD"][
          verse === 0 ? 0 : 1 + ((verse - 1) % 3)
        ] +
        "\u3000" +
        String(verse).padStart(2, "0")),
      (ui("#beat").style.transform = "scaleX(" + (autoPlay ? autoTimer / 8.8 : 0) + ")"));
    let t = rooms.get(
      [Math.round(player.x / 18), Math.round(player.y / 13), Math.round(player.z / 18)].join(),
    );
    ((ui("#place").textContent = battle.viewTower
      ? "五重楼"
      : t?.kind === "walk" && mod(Math.round(-player.z / 18), 8) === 4
        ? "\u671B\u697C"
        : placeNames[t?.kind] || "\u6D6E\u57CE"),
      (ui("#coord").textContent = player
        .toArray()
        .map((n) => Math.round(n))
        .join(" / ")),
      document.body.classList.toggle("attacking", statusTimer > 0));
    for (let n of rooms.values())
      n.g.visible = n.center.distanceToSquared(player) < (hazeEnd + cellRadius(n.kind)) ** 2;
    updateLights();
    city.draw(camera, rooms, interpolateRoom);
  }
  function renderFrame(i) {
    focusUniform.value = battle.focusLevel;
    impactUniform.value = Math.max(battle.shock, passage.dip * 0.035);
    battle.shadowPass();
    // Resolve bloom only on the last layer. Fog, the moving blade,
    // the hand and the flash all share a single output texture.
    renderer.initRenderTarget(colourTarget);
    colourTarget.texture.generateMipmaps = !hands.visible;
    const impact = !passage.active && battle.flashing;
    if (
      (renderer.setRenderTarget(sceneTarget),
      renderer.render(scene, camera),
      scatter(),
      renderer.setRenderTarget(colourTarget),
      renderer.render(fogPass, screenCamera),
      hands.visible)
    ) {
      renderer.autoClear = false;
      if (passage.active) passage.render(renderer, camera.aspect);
      hands.position.y = -0.987 * passage.dip;
      if (!passage.active && battle.surf.children.length) {
        renderer.clearDepth();
        renderer.render(battle.surf, camera);
      }
      renderer.clearDepth();
      let n = camera.position.clone(),
        s = camera.quaternion.clone();
      (camera.position.setScalar(0),
        camera.quaternion.identity(),
        (colourTarget.texture.generateMipmaps = !impact),
        renderer.render(handScene, camera),
        camera.position.copy(n),
        camera.quaternion.copy(s),
        camera.updateMatrixWorld(),
        (colourTarget.texture.generateMipmaps = true),
        impact && battle.impactPass(renderer, camera),
        (renderer.autoClear = !0));
    }
    (renderer.setRenderTarget(null), renderer.render(gradePass, screenCamera), queueFrame(i));
  }
  streamCity(player);
  requestAnimationFrame(stepFrame);
})().catch((error) => {
  console.error(error);
  document.querySelector("#fault").hidden = false;
});
