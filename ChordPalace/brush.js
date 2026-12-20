/* Sumi and surf. Paint original licks of foam, curl them around the blade
   path in 3D, then let individual drops separate under gravity. */
Chord.Brush = (() => {
  "use strict";
  const {
    Vector3,
    Matrix4,
    Mesh,
    ShaderMaterial,
    DoubleSide,
    CanvasTexture,
    BufferGeometry,
    Float32BufferAttribute,
    InstancedMesh,
    PlaneGeometry,
    Quaternion,
    Color,
  } = THREE;
  const { vec, seeded } = Chord.Atelier,
    { PI, sin, cos, max, min, abs } = Math;
  const tau = 2 * PI,
    up = vec(0, 1, 0);
  function paint(fire) {
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 384;
    const c = canvas.getContext("2d");
    const r = seeded(fire ? 85211 : 3519);
    const ink = fire ? "#26071a" : "#061438",
      deep = fire ? "#910d1d" : "#102a89",
      blue = fire ? "#ff4013" : "#126de2",
      light = fire ? "#ff9d13" : "#25dcff",
      whiten = fire ? "#ffffbe" : "#f7ffff";
    c.lineCap = c.lineJoin = "round";
    function flow(path, fill, stroke = ink, w = 4) {
      c.fillStyle = fill;
      c.fill(path);
      if (w) {
        c.lineWidth = w;
        c.strokeStyle = stroke;
        c.stroke(path);
      }
    }
    function loop(x, y, scale, mirror, angle) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(scale, scale * mirror);
      const edge = new Path2D(
        "M -210 2 C -124 -3 -101 9 -58 -12 C -40 -21 -19 -43 -41 -48 C -46 -50 -51 -47 -55 -38 Q -73 -44 -62 -61 C -52 -78 -22 -70 -9 -55 C -22 -86 -7 -106 12 -111 C 33 -117 66 -94 52 -78 Q 42 -69 28 -78 C 40 -90 26 -99 14 -91 C 3 -82 12 -57 28 -51 C 43 -68 91 -69 95 -44 C 100 -17 67 -14 63 -32 C 78 -30 82 -46 68 -48 C 46 -53 35 -26 67 -15 C 93 -6 131 -6 177 -2 C 76 8 -69 18 -210 2 Z",
      );
      flow(edge, whiten, ink, 4.1);
      const fold = new Path2D(
        "M -139 1 Q -44 0 -26 -30 Q -20 -37 -28 -53 Q -11 -39 -18 -27 C -24 -16 -32 -12 -46 -7 C -9 -16 15 -33 8 -49 C 34 -36 6 -9 -27 -4 L 114 -4 C 19 2 -84 17 -139 1Z",
      );
      flow(fold, light, ink, 1.8);
      c.strokeStyle = blue;
      c.lineWidth = 2.65;
      c.stroke(
        new Path2D(
          "M -15 -50 C -39 -95 0 -125 34 -103 M 22 -28 Q 41 -72 77 -54 M 0 -59 C -8 -73 0 -104 20 -102",
        ),
      );
      c.restore();
    }
    function flame(x, y, s, flip, angle) {
      c.save();
      c.translate(x, y);
      c.scale(s, s * flip);
      c.rotate(angle);
      flow(
        new Path2D(
          "M-300 8 Q-201 -3 -150 -51 Q -139 -29 -111 -36 C -153 -74 -99 -96 -162 -133 C -91 -121 -39 -62 6 -75 Q -17 -57 -57 -60 C -2 -17 88 6 188 3 L -135 29 Z",
        ),
        blue,
        deep,
        6,
      );
      flow(
        new Path2D("M -224 11 Q -125 -4 -97 -42 Q -115 -25 -69 -16 Q -116 -58 -121 -82 Q -63 -22 115 8 Z"),
        light,
        ink,
        1.7,
      );
      flow(new Path2D("M -141 5 Q -106 -2 -43 -15 Q -52 -4 82 4Z"), whiten, light, 1.6);
      c.restore();
    }
    // The white leading edge is exactly y=192. The wake and its spirals
    // have deliberately different widths and rhythms above and below it.
    function band(y, h, bend, color, taper, phase, outline) {
      const path = new Path2D();
      for (let side of [1, -1])
        for (let j = 0; j <= 72; j++) {
          const u = side === 1 ? j / 72 : 1 - j / 72,
            x = 2048 * u;
          const t = sin(PI * u);
          const w = h * t ** taper * (1 + 0.142 * sin(u * 20 + phase) + 0.14 * sin(u * 41 + phase * 0.72));
          const v = 192 + y * t + bend * sin(u * 9 + phase) * t;
          if (j === 0 && side === 1) path.moveTo(x, v);
          else path.lineTo(x, v + side * w);
        }
      path.closePath();
      flow(path, color, ink, outline);
    }
    band(1, 68, 15, deep, 0.61, 1, 8);
    band(-3, 54, 21, blue, 0.7, 2.1, 3);
    band(-8, 35, 15, light, 0.65, 0.42, 3);
    band(27, 11, 18, deep, 0.7, 1, 1.9);
    band(-25, 9, 15, whiten, 0.54, 1.4, 2.4);
    band(13, 5, 10, whiten, 0.4, 2.1, 0);
    for (let j = 0; j < 16; j++) {
      const x = 18 + r() * 1780,
        y = 192 + (r() - 0.5) * 92;
      const line = new Path2D();
      line.moveTo(x, y);
      line.quadraticCurveTo(x + 210, y + 26 * r(), x + 440, y + 10 * r());
      c.strokeStyle = j % 3 ? whiten : ink;
      c.lineWidth = r() * 3.8 + 0.7;
      c.stroke(line);
    }
    for (let j = 0; j < 10; j++) {
      const u = (j + 0.36) / 10,
        sign = j % 2 ? 1 : -1;
      const h = sin(u * PI);
      (fire ? flame : loop)(
        u * 2048,
        192 - sign * (34 * h + 7),
        (0.53 + r() * 0.61) * (j === 4 || j === 5 ? 0.49 : 1) * (0.53 + 0.48 * h),
        sign,
        (r() - 0.5) * 0.22,
      );
    }
    for (let i = 0; i < 121; i++) {
      const x = 23 + r() * 1960,
        d = 35 + r() * 141,
        y = 192 + d * (r() > 0.5 ? 1 : -1),
        rad = (1 - d / 216) * (3 + r() * 16);
      c.save();
      c.translate(x, y);
      c.rotate((r() - 0.5) * 0.88);
      const p = new Path2D();
      p.moveTo(-rad * 2.5, 0);
      p.bezierCurveTo(-rad, -rad, rad, -rad, rad, 0);
      p.bezierCurveTo(rad * 0.9, rad, -rad, rad, -rad * 2.5, 0);
      flow(p, r() > 0.19 ? whiten : light, ink, rad * 0.29);
      c.restore();
    }
    band(0, 4.4, 0, whiten, 0.46, 0, 0);
    const tex = new CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
  }
  const vert = `
    uniform float travel,tail,spread,life,seed,layer,precisionCut;
    varying vec2 st;
    void main(){
      st=uv;
      float s=st.x;
      vec3 p=position;
      float w=(st.y-.5);
      float rolling=sin(s*13.+seed-life*8.)*.23+sin(s*22.-life*6.+seed)*.079;
      float front=1.-smoothstep(travel-.15,travel,s);
      float back=smoothstep(tail-.07,tail+.24,s);
      float along=2.*s-1.;
      float surge=smoothstep(.06,.52,life);
      float lift=sin(s*9.+seed*.27-life*6.)*.14;
      float reach=(1.-precisionCut*.64);
      float whirl=along*along*(.54+.27*surge);
      float bow=whirl*(.33+surge+lift);
      // Only the wake curls away. The bevel and its glint stay in
      // the cutting plane all the way across the target.
      if(layer<.5){
        float shoulder=1.+.53*smoothstep(.3,.74,abs(along));
        float falloff=1.-smoothstep(.06,.27,abs(w));
        float curl=(.46*bow*reach+surge*.051*rolling)*(1.-falloff);
        // Keep even the brightest line exactly on the bevel.
        float breakUp=(1.-falloff)*surge;
        curl+=breakUp*(.021*sin(31.*s+seed-life*9.)+.009*sin(s*74.+seed*2.-life*23.));
        p+=normal*(spread*w*front*back*(1.+rolling)*shoulder+curl);
      }else{
        float taper=smoothstep(.025,.37,abs(along));
        float roll=.22*bow*reach+taper*(.024+.064*surge);
        roll+=taper*.026*sin(seed+s*21.-life*13.);
        p+=normal*(roll+spread*w*(.19+.9*taper)*(1.+rolling*.73));
      }
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`;
  const frag = `
    uniform sampler2D brush;
    uniform float travel,tail,life,fire,seed,layer,precisionCut;
    varying vec2 st;
    void main(){
      float lead=1.-smoothstep(travel-.11,travel,st.x);
      float decay=smoothstep(tail-.03,tail+.13,st.x);
      float fade=lead*decay*(1.-smoothstep(.49,1.,life));
      vec2 p=st;
      p.x-=life*(.087+.037*life);
      p.x+=.011*sin(st.x*39.-life*17.+seed)*abs(st.y-.5);
      if(layer>.5){
        p.x=fract(p.x*.78+.2+life*.057);
        p.y=1.-p.y;
        fade*=smoothstep(.058,.221,abs(st.x-.5))*(1.-.62*precisionCut)*.82;
        // The secondary wave breaks behind the blade; no second
        // apparent cutting edge in front of the strike.
        fade*=1.-smoothstep(.317,.479,st.x);
        fade*=smoothstep(.012,.136,abs(st.y-.5));
      }
      p.y+=.024*sin(25.*st.x+seed-life*9.)*abs(st.y-.5);
      vec4 col=texture2D(brush,p);
      float d=abs(st.y-.5);
      float line=exp(-115.*d);
      vec3 glow=mix(vec3(.09,.67,1.),vec3(1.,.28,.04),fire);
      float thread=exp(-12.*d);
      col.rgb+=.17*glow*thread+line*.78;
      col.a=max(col.a,.33*exp(-6.5*d));
      float clearCentre=smoothstep(.186,.387,life)*(1.-smoothstep(.052,.212,abs(st.x-.5)));
      float silk=abs(st.y-.5+.109*sin(st.x*27.+seed-life*11.)+.16*sign(st.y-.5));
      col.rgb+=.109*glow*pow(.5+.5*sin(71.*st.x-life*39.+seed),5.);
      col.a+=.23*exp(-silk*67.);
      // Break the receding edges into streaks, leaving the centre free.
      col.a*=1.-smoothstep(.39,.85,life)*smoothstep(.23,.65,.5+.5*sin(96.*st.x+27.*st.y+life*18.));
      col.a*=fade*(1.-clearCentre*.87);
      if(layer<.5){
        col.rgb+=glow*.19*line;
        col.a=max(col.a,fade*line*(1.-clearCentre*.95));
      }
      if(col.a<.014)discard;
      gl_FragColor=col;
    }`;
  function setup(scene, lighting) {
    const texture = [paint(false), paint(true)],
      tracks = [],
      sparks = [];
    const rand = seeded(7235);
    const surf = new THREE.Scene();
    const waves = new GroupPool();
    function GroupPool() {
      const pool = [];
      this.get = () => {
        if (pool.length) return pool.pop();
        const g = new BufferGeometry(),
          pos = [],
          norm = [],
          uv = [],
          tri = [];
        for (let i = 0; i <= 96; i++)
          for (let j = 0; j <= 10; j++) {
            pos.push(0, 0, 0);
            norm.push(0, 1, 0);
            uv.push(i / 96, j / 10);
            if (i && j) {
              const k = i * 11 + j;
              tri.push(k - 12, k - 1, k, k - 12, k, k - 11);
            }
          }
        for (const [name, a, n] of [
          ["position", pos, 3],
          ["normal", norm, 3],
          ["uv", uv, 2],
        ])
          g.setAttribute(name, new Float32BufferAttribute(a, n));
        g.setIndex(tri);
        const uniforms = {
          layer: { value: 0 },
          precisionCut: { value: 0 },
          brush: { value: texture[0] },
          travel: { value: 0 },
          spread: { value: 0 },
          tail: { value: 0 },
          life: { value: 0 },
          fire: { value: 0 },
          seed: { value: 0 },
        };
        const mesh = new Mesh(
          g,
          new ShaderMaterial({
            uniforms,
            vertexShader: vert,
            fragmentShader: frag,
            side: DoubleSide,
            transparent: true,
            depthWrite: false,
          }),
        );
        mesh.renderOrder = 7;
        mesh.frustumCulled = false;
        return mesh;
      };
      this.recycle = (mesh) => {
        mesh.removeFromParent();
        pool.push(mesh);
      };
    }
    function begin(stroke, fire) {
      const mesh = waves.get(),
        uniforms = mesh.material.uniforms;
      uniforms.brush.value = texture[+fire];
      uniforms.fire.value = +fire;
      uniforms.seed.value = rand() * 30;
      const crest = waves.get();
      uniforms.layer.value = 0;
      crest.material.uniforms.layer.value = 1;
      mesh.renderOrder = 8;
      crest.renderOrder = 7;
      uniforms.precisionCut.value = stroke.focus ? 1 : 0;
      const track = { mesh, crest, fire, uniforms, age: -0.076, anchor: null };
      surf.add(crest, mesh);
      tracks.push(track);
      align(track, stroke);
      return track;
    }
    function align(track, stroke) {
      const { mesh } = track,
        { position, normal } = mesh.geometry.attributes;
      const flip = track.fire ? -1 : 1;
      const p = vec();
      const half = Math.min(2.45, Math.max(1.1, (stroke.width / stroke.height) * 0.89));
      for (let i = 0; i <= 96; i++) {
        const s = i / 96,
          value = s * 2 - 1;
        // Keep the central spine in the actual 3D cutting plane, moving
        // toward the camera at the tips and into the scene at impact.
        const depth = 0.925 - 0.47 * value * value;
        p.copy(stroke.aim)
          .multiplyScalar(depth)
          .addScaledVector(stroke.axis, half * value * 0.87)
          .add(stroke.eye);
        for (let j = 0; j <= 10; j++) {
          const k = i * 11 + j;
          position.setXYZ(k, p.x, p.y, p.z);
          normal.setXYZ(k, stroke.normal.x * flip, stroke.normal.y * flip, stroke.normal.z * flip);
        }
      }
      position.needsUpdate = normal.needsUpdate = true;
      track.stroke = stroke;
      const attributes = track.crest.geometry.attributes;
      for (const attr of [position, normal]) {
        const copy = attr === position ? attributes.position : attributes.normal;
        copy.array.set(attr.array);
        copy.needsUpdate = true;
      }
    }
    function rainBatch() {
      const geo = new PlaneGeometry(1, 1);
      const mat = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        vertexShader: `varying vec2 frag;varying vec3 type;
          void main(){
            vec4 center=modelViewMatrix*instanceMatrix[3];
            vec2 a=(modelViewMatrix*instanceMatrix[0]).xy;
            vec2 b=vec2(-a.y,a.x)/max(.00001,length(a))*length(instanceMatrix[1].xyz);
            center.xy+=position.x*a+position.y*b;
            gl_Position=projectionMatrix*center;frag=uv*2.-1.;type=instanceColor;
          }`,
        fragmentShader: `varying vec2 frag;varying vec3 type;
          void main(){
            vec2 q=frag;float t=type.x;
            float edge=abs(q.y)+q.x*q.x;
            float v=length(q*vec2(1.,1.-.27*q.x));
            float d=t<.5?edge:v;
            if(d>.98)discard;
            vec3 col;
            if(t<.5)col=mix(vec3(1.,.31,.022),vec3(1.7,1.4,.71),1.-smoothstep(.25,.85,d));
            else if(t<1.5)col=mix(vec3(.115,.003,.022),vec3(.78,.026,.016),smoothstep(.15,.8,1.-v)+type.z*.34);
            else if(t<2.5)col=mix(vec3(.06,.19,.46),vec3(.65,1.,1.2),1.-smoothstep(.66,.91,v));
            else col=mix(vec3(.4,.13,.03),vec3(1.,.72,.32),type.z);
            gl_FragColor=vec4(col,type.y*(1.-smoothstep(.78,.98,d)));
          }`,
      });
      const b = new InstancedMesh(geo, mat, 1152);
      b.setColorAt(0, new Color());
      b.frustumCulled = false;
      b.renderOrder = 9;
      b.count = 0;
      scene.add(b);
      return b;
    }
    const spray = rainBatch(),
      matrix = new Matrix4(),
      rotation = new Quaternion(),
      size = vec(),
      col = new Color(),
      ax = vec(1, 0, 0);
    function burst(point, axis, count = 42, kind = "steel", range = 1) {
      const dir = axis.clone().normalize();
      range = Math.max(0.26, Math.min(5.3, range));
      for (let i = 0; i < count; i++) {
        const t = rand(),
          type =
            kind === "ichor" && t < 0.53
              ? 1
              : kind === "water" && t < 0.86
                ? 2
                : kind === "wood" && t < 0.65
                  ? 3
                  : 0;
        const velocity = vec(rand() - 0.5, rand() - 0.36, rand() - 0.5).multiplyScalar(type === 0 ? 9 : 4.3);
        velocity.addScaledVector(dir, (rand() - 0.48) * (type === 0 ? 17 : 7)).multiplyScalar(range);
        const origin = point.clone().addScaledVector(axis, (rand() - 0.5) * 0.34 * range);
        const life = 0.163 + rand() * (type === 2 ? 0.4 : 0.55);
        sparks.push({
          origin,
          velocity,
          p: origin.clone(),
          type,
          life,
          max: life,
          weight: rand(),
          scale: range * (0.45 + rand()),
        });
      }
    }
    // The long tongues of spray lift off the wake rather than following
    // a second line through the target. The free droplets have 3D depth.
    function peel(track) {
      const stroke = track.stroke;
      const width = Math.min(0.73, (0.62 * stroke.width) / stroke.height);
      for (let j = 0; j < 52; j++) {
        const side = j % 2 ? 1 : -1,
          k = rand(),
          s = side * width * (0.32 + 0.71 * k),
          z = 0.65 + 0.49 * rand();
        const origin = stroke.eye
          .clone()
          .addScaledVector(stroke.aim, z)
          .addScaledVector(stroke.axis, s * z)
          .addScaledVector(stroke.normal, (rand() - 0.5) * 0.139 * z);
        const v = stroke.axis.clone().multiplyScalar(0.57 + rand() * 0.8);
        v.addScaledVector(stroke.normal, (rand() - 0.37) * (1.1 + k * 1.91));
        v.addScaledVector(up, 0.56 + rand() * 0.83);
        v.addScaledVector(stroke.aim, (rand() - 0.39) * 1.7);
        const life = 0.12 + rand() * 0.235;
        sparks.push({
          origin,
          p: origin.clone(),
          velocity: v,
          type: track.fire ? 0 : 2,
          life,
          max: life,
          weight: rand(),
          scale: 0.12 + rand() * 0.35,
        });
      }
    }
    function contact(track, point, direction, material, power) {
      const a = track.stroke.axis;
      const scale = material === "wood" ? Math.max(1, track.stroke.eye.distanceTo(point) * 0.153) : 1;
      burst(point, a, power ? 115 : 64, material, scale);
      if (!track.fire) burst(point, direction, 42, "water", scale);
      const stroke = track.stroke;
      // A few larger, nearer droplets cross the silhouette, while
      // contact sparks remain fixed in world space on the struck surface.
      if (!track.fire) {
        for (let j = -1; j <= 1; j += 2) {
          const p = stroke.eye
            .clone()
            .addScaledVector(stroke.aim, 0.77)
            .addScaledVector(a, 0.28 * j);
          burst(p, direction, 9, "water", 0.42);
        }
      }
      if (material === "wood" && scale > 2) {
        for (let j = -3; j <= 3; j++) {
          const p = point.clone().addScaledVector(a, scale * j * 0.39);
          burst(p, a, 30, "wood", scale * 0.76);
        }
      }
      peel(track);
      track.anchor = point.clone();
      track.age = 0;
      track.bonus = power ? 0.062 : 0;
    }
    // An opponent leaves a strip swept by its remaining physical edge.
    // Contact and the strip use the same positions, including a broken tip.
    const trails = new Map(),
      gleams = [],
      stripPool = [],
      flarePool = [];
    function afterImage(arm, edge, rank, elapsed = 0) {
      if (!edge?.steel) return;
      if (!trails.has(arm) && stripPool.length) {
        const mesh = stripPool.pop();
        mesh.material.uniforms.tint.value.set(
          ...(rank === 1 ? [0.066, 0.56, 1] : rank === 2 ? [1, 0.25, 0.018] : [0.9, 0.054, 0.031]),
        );
        scene.add(mesh);
        trails.set(arm, { mesh, frames: [] });
      }
      if (!trails.has(arm)) {
        const points = [],
          uv = [],
          idx = [];
        for (let j = 0; j < 14; j++) {
          points.push(0, 0, 0, 0, 0, 0);
          uv.push(0, 0, 0, 1);
          if (j) {
            const k = j * 2;
            idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
          }
        }
        const geo = new BufferGeometry();
        geo.setAttribute("position", new Float32BufferAttribute(points, 3));
        geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        const mesh = new Mesh(
          geo,
          new ShaderMaterial({
            side: DoubleSide,
            transparent: true,
            depthWrite: false,
            uniforms: {
              tint: {
                value:
                  rank === 1
                    ? vec(0.066, 0.56, 1)
                    : rank === 2
                      ? vec(1, 0.25, 0.018)
                      : vec(0.9, 0.054, 0.031),
              },
            },
            vertexShader: `varying vec2 st;varying float eye;
            void main(){st=uv;vec4 p=viewMatrix*vec4(position,1.);eye=-p.z;gl_Position=projectionMatrix*p;}`,
            fragmentShader: `uniform vec3 tint;varying vec2 st;varying float eye;
            void main(){
              float edge=1.-abs(st.y-.976)*27.;
              float fade=pow(max(0.,1.-st.x),1.56)*smoothstep(.106,.48,eye);
              float strokes=pow(.5+.5*cos(st.y*129.+sin(st.x*7.)*1.4+st.x*6.),11.);
              float band=smoothstep(.3,.88,st.y);
              float alpha=(.17*band+.81*pow(st.y,12.)+strokes*.14*band)*fade;
              vec3 col=mix(tint,vec3(1.,.92,.76),clamp(edge,0.,1.));
              if(alpha<.006)discard;
              gl_FragColor=vec4(col,alpha);
            }`,
          }),
        );
        mesh.frustumCulled = false;
        mesh.renderOrder = 4;
        scene.add(mesh);
        trails.set(arm, { mesh, frames: [] });
      }
      const frames = trails.get(arm).frames;
      // The world clock advances this strip once after all collision
      // substeps. Keep distinct ages between those blade samples.
      frames.unshift({ a: edge.a.clone(), b: edge.b.clone(), age: -elapsed });
      if (frames.length > 14) frames.pop();
    }
    function drop(effect) {
      const { mesh } = effect;
      mesh.removeFromParent();
      const pool = effect.frames ? stripPool : flarePool;
      if (pool.length < 8) pool.push(mesh);
      else {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
    function gleam(point, frost = false, power = 1) {
      if (flarePool.length) {
        const mesh = flarePool.pop(),
          u = mesh.material.uniforms;
        u.point.value.copy(point);
        u.tone.value.set(...(frost ? [0.24, 0.84, 1] : [1, 0.54, 0.082]));
        u.t.value = 0;
        u.intensity.value = power;
        scene.add(mesh);
        gleams.push({ mesh, age: 0 });
        return;
      }
      const mesh = new Mesh(
        new PlaneGeometry(1, 1),
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            point: { value: point.clone() },
            tone: { value: frost ? vec(0.24, 0.84, 1) : vec(1, 0.54, 0.082) },
            intensity: { value: power },
            t: { value: 0 },
          },
          vertexShader: `varying vec2 st;uniform vec3 point;uniform float t,intensity;
          void main(){st=uv*2.-1.;
            vec4 p=viewMatrix*vec4(point,1.);
            float a=t*.28-.31;
            mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));
            p.xy+=m*position.xy*(.48+.41*sin(t*3.14))*intensity;
            p.z+=.041;
            gl_Position=projectionMatrix*p;
          }`,
          fragmentShader: `varying vec2 st;uniform vec3 tone;uniform float t;
          void main(){vec2 uv=abs(st);float r=length(uv);
            float crossA=exp(-uv.x*127.-uv.y*5.8)+exp(-uv.y*148.-uv.x*4.);
            float star=(1.-smoothstep(.39,1.,t))*(crossA*2.5+exp(-r*5.2)*.6+exp(-r*36.)*2.);
            gl_FragColor=vec4(mix(vec3(1.),tone,smoothstep(.023,.18,r)),star*(1.-smoothstep(.82,1.,r)));
          }`,
        }),
      );
      mesh.frustumCulled = false;
      mesh.renderOrder = 8;
      scene.add(mesh);
      gleams.push({ mesh, age: 0 });
    }
    function steelTime(dt) {
      for (const [arm, effect] of trails) {
        const { mesh, frames } = effect;
        for (const f of frames) f.age += dt;
        while (frames.length && frames.at(-1).age > 0.133) frames.pop();
        if (!frames.length) {
          drop(effect);
          trails.delete(arm);
          continue;
        }
        const { position, uv } = mesh.geometry.attributes;
        for (let i = 0; i < frames.length; i++) {
          const f = frames[i];
          position.setXYZ(2 * i, f.a.x, f.a.y, f.a.z);
          position.setXYZ(2 * i + 1, f.b.x, f.b.y, f.b.z);
          uv.setX(2 * i, f.age / 0.133);
          uv.setX(2 * i + 1, f.age / 0.133);
        }
        mesh.geometry.setDrawRange(0, Math.max(0, frames.length - 1) * 6);
        position.needsUpdate = uv.needsUpdate = true;
      }
      for (let i = gleams.length - 1; i >= 0; i--) {
        const g = gleams[i];
        g.age += dt;
        if (g.age > 0.217) {
          drop(g);
          gleams.splice(i, 1);
        } else g.mesh.material.uniforms.t.value = g.age / 0.217;
      }
    }
    function update(dt, worldDt, realDt = dt) {
      steelTime(worldDt);

      const light = lighting.common.swordLight.value;
      light.w = 0;
      for (let i = tracks.length - 1; i >= 0; i--) {
        const track = tracks[i],
          { mesh, uniforms, stroke, fire } = track;
        const life = (track.age + 0.076) / (track.stopped ? 0.194 : 0.367 + (track.bonus || 0));
        if (life >= 1) {
          waves.recycle(mesh);
          waves.recycle(track.crest);
          tracks.splice(i, 1);
          continue;
        }
        uniforms.life.value = life;
        uniforms.travel.value = track.stopped
          ? 0.533 - track.age * 0.91
          : Math.min(1.21, 0.606 + track.age * 7.2);
        uniforms.tail.value = -0.34 + Math.max(0, life - 0.18) * 1.79;
        uniforms.spread.value =
          (fire ? 0.471 : 0.445) *
          (0.51 + 0.54 * sin(PI * life)) *
          (1 - 0.39 * life) *
          Math.min(1, 0.6 + (stroke.width / stroke.height) * 0.42);

        const crest = track.crest.material.uniforms;
        for (const key of ["brush", "precisionCut", "seed", "fire", "life"])
          crest[key].value = uniforms[key].value;
        crest.travel.value = uniforms.travel.value - 0.04;
        crest.tail.value = uniforms.tail.value + 0.053;
        crest.spread.value = uniforms.spread.value * 0.85;
        const intensity = Math.exp(-Math.abs(track.age) * 11) * 0.69;
        if (intensity > light.w) {
          const origin = track.anchor || stroke.aim.clone().multiplyScalar(1.45).add(stroke.eye);
          light.set(origin.x, origin.y, origin.z, intensity);
          lighting.common.swordTint.value.set(...(fire ? [1, 0.28, 0.034] : [0.071, 0.56, 1]));
        }
        if (track.stopped) uniforms.spread.value *= 0.58;
        track.age += track.stopped ? realDt : dt;
      }
      spray.count = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        if ((s.life -= dt) <= 0 || spray.count >= spray.instanceMatrix.count) {
          sparks.splice(i, 1);
          continue;
        }
        const v = s.velocity;
        v.y -= dt * 12.8;
        v.multiplyScalar(Math.exp(-dt * 1.5));
        s.p.addScaledVector(v, dt);
        const weight = Math.min(1, s.life * 8);
        const width = [0.012, 0.024, 0.029, 0.031][s.type] * weight * s.scale;
        const length =
          width * (1.35 + s.weight * 1.22) + Math.min(0.42, (s.type === 0 ? 0.039 : 0.007) * v.length());
        size.set(length, width, 1);
        rotation.setFromUnitVectors(ax, v.clone().normalize());
        matrix.compose(s.p, rotation, size);
        spray.setMatrixAt(spray.count, matrix);
        spray.setColorAt(spray.count++, col.setRGB(s.type, weight, s.weight));
      }
      spray.instanceColor.needsUpdate = spray.instanceMatrix.needsUpdate = true;
    }
    function reset() {
      for (const e of [...trails.values(), ...gleams]) drop(e);
      trails.clear();
      gleams.length = 0;
      sparks.length = 0;
      spray.count = 0;
      for (const t of tracks) {
        waves.recycle(t.mesh);
        waves.recycle(t.crest);
      }
      tracks.length = 0;
      lighting.common.swordLight.value.w = 0;
    }
    function prime(renderer, camera) {
      for (const t of texture) renderer.initTexture(t);
      const m = waves.get(),
        n = waves.get();
      surf.add(m);
      renderer.render(surf, camera);
      gleam(vec());
      afterImage(null, { a: vec(), b: up, steel: true }, 0);
      renderer.render(scene, camera);
      reset();
      waves.recycle(m);
      waves.recycle(n);
    }
    return { surf, texture, begin, align, burst, contact, update, reset, prime, gleam, afterImage };
  }
  return { setup };
})();
