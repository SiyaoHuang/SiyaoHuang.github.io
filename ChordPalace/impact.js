/* Short, directional contact flashes. These are projected from the actual
   world-space bind. A separate clock lets hot steel dissipate in hit stop. */
Chord.Impact = (() => {
  const { vec } = Chord.Atelier;
  function create() {
    const scene = new THREE.Scene();
    const uniforms = {
      anchor: { value: vec() },
      t: { value: 0 },
      force: { value: 1 },
      slant: { value: 0 },
      hot: { value: vec() },
      splinter: { value: 0 },
      salt: { value: 1 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform vec3 anchor;uniform float t,force,slant;varying vec2 st;
      void main(){
        st=uv*2.-1.;
        vec4 p=viewMatrix*vec4(anchor,1.);
        float a=slant+.14*t;
        vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
        p.xy+=q*force*clamp(-p.z*.62,.26,1.3);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
        varying vec2 st;
        uniform float t,salt,splinter;
        uniform vec3 hot;
        const float TAU=6.28318531;
        float hash(float x){return fract(sin(x*462.1+salt*19.)*7845.381);}
        float glints(float a,float r,float n,float freq){
          float v=a*n+.1*freq;
          float cell=floor(v),seed=hash(cell+freq);
          float delta=abs(fract(v)-(.21+.53*seed));
          float ray=clamp(1.-delta*(4.7+seed*12.),0.,1.);
          float head=(.036+(1.-pow(1.-t,2.4))*(.21+.75*seed));
          float span=(.032+.23*seed)*(1.-t)+.011;
          float point=1.-smoothstep(0.,span,abs(r-head+.29*span));
          return ray*point*(.46+seed);
        }
        void main(){
          float r=length(st);
          if(r>.999)discard;
          float a=atan(st.y,st.x)/TAU+.5;
          float gleam=exp(-abs(st.y)*175.-abs(st.x)*3.27)+.49*exp(-abs(st.x)*256.-abs(st.y)*6.);
          float star=glints(a,r,27.,.34)+glints(a,r,16.,4.7);
          float q=.04+.57*(1.-pow(1.-t,3.));
          float contour=abs(r-q+.008*sin(a*TAU*13.+salt));
          float arc=exp(-contour*152.)*smoothstep(-.25,.71,sin(a*TAU*3.-.76)+sin(a*TAU*7.+.28));
          float outer=exp(-r*4.)*.56;
          float light=(1.-t)*(star*2.14+splinter*arc*1.3+outer)
                     +pow(1.-t,4.)*(exp(-r*17.)*5.2+gleam*4.);
          vec3 col=mix(hot,vec3(1.,.978,.83),smoothstep(.81,2.71,light));
          gl_FragColor=vec4(col*light,1.-smoothstep(.82,1.,r));
        }`,
    });
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    flash.frustumCulled = false;
    scene.add(flash);
    let age = 10,
      ttl = 0.19;
    function show(point, kind, side = 1) {
      const high = ["repel", "deflect", "break"].includes(kind);
      const mild = ["guard", "block", "wound"].includes(kind);
      uniforms.anchor.value.copy(point);
      uniforms.t.value = 0.016;
      uniforms.force.value = high ? 1.22 : mild ? 0.54 : 0.82;
      uniforms.salt.value = (uniforms.salt.value + 1) % 196;
      uniforms.slant.value = side * (kind === "deflect" ? 0.61 : kind === "repel" ? 0.14 : 0.335);
      uniforms.hot.value.set(
        ...(kind === "deflect"
          ? [1, 0.63, 0.135]
          : kind === "break"
            ? [0.14, 0.92, 1]
            : kind === "wound"
              ? [1, 0.103, 0.017]
              : mild
                ? [0.76, 0.32, 0.12]
                : [1, 0.275, 0.027]),
      );
      uniforms.splinter.value = high ? 1 : 0;
      age = 0;
      ttl = high ? 0.238 : mild ? 0.115 : 0.153;
    }
    function advance(dt) {
      age += dt;
      uniforms.t.value = Math.min(1, (age + 0.005) / ttl);
    }
    function render(renderer, camera) {
      if (age < ttl) renderer.render(scene, camera);
    }
    return {
      show,
      advance,
      render,
      get visible() {
        return age < ttl;
      },
      clear() {
        age = 10;
      },
    };
  }
  return { create };
})();
