/* Lighting for inked contours, cloth, exposed wood and a differential
   temper on polished steel. The only other light sources are palace lamps. */
Chord.Light = (() => {
  "use strict";
  const {
    Vector3,
    Vector4,
    Matrix4,
    OrthographicCamera,
    DepthTexture,
    WebGLRenderTarget,
    ShaderMaterial,
    DoubleSide,
  } = THREE;
  const shadow = `
    uniform mat4 fromLight;
    uniform sampler2D shadows;
    uniform bool casts;
    float castShadow(vec3 w,float bias){
      if(!casts)return 1.;
      vec3 pos=(fromLight*vec4(w,1.)).xyz*.5+.5;
      if(any(lessThan(pos,vec3(.002)))||any(greaterThan(pos,vec3(.998))))return 1.;
      vec2 size=1./vec2(textureSize(shadows,0));
      float z=pos.z-bias;
      float f=0.;
      for(int i=0;i<4;i++){
        vec2 o=vec2((i&1)*2-1,(i>>1)*2-1)*.61;
        f+=step(z,texture2D(shadows,pos.xy+size*o).r);
      }
      return .25*f;
    }
    uniform vec4 swordLight;
    uniform vec3 swordTint;
    uniform vec4 incandescent;
    uniform float sectionHeat;
    vec3 exposedEdge(vec3 p, float scale) {
      float d=abs(dot(incandescent,vec4(p,1.)))/scale;
      return vec3(1.,.27,.036)*exp(-d*68.)*sectionHeat+vec3(1.,.82,.44)*exp(-d*320.)*sectionHeat;
    }
    vec3 bounceLight(vec3 point,vec3 normal){
      vec3 delta=swordLight.xyz-point;
      float d2=dot(delta,delta);
      return swordTint*(swordLight.w/(1.+d2*1.28))*(.48+.52*max(0.,dot(normal,delta*inversesqrt(.001+d2))));
    }
  `;
  const vertex = `
    attribute vec3 surface;
    uniform vec3 sun;
    varying float lightSide;
    varying vec3 objectPoint,worldPoint,worldN,data;
    varying vec2 st;
    void main(){
      data=surface;
      st=uv;
      lightSide=dot(sun,normalize(modelMatrix[0].xyz));
      objectPoint=position;
      worldPoint=(modelMatrix*vec4(position,1.)).xyz;
      worldN=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const fragment =
    shadow +
    `
    uniform sampler2D brocade,paintAtlas;
    varying float lightSide;
    uniform float expression;
    uniform vec3 sun;
    uniform bool firstPerson;
    uniform float tick,heat,flash,accent;
    uniform vec4 scar[3];
    uniform vec3 scarDecay;
    varying vec3 objectPoint,worldPoint,worldN,data;
    varying vec2 st;
    float sat(float x){return clamp(x,0.,1.);}
    float grain(vec2 st){return fract(52.982*fract(dot(st,vec2(.06711056,.00583715))));}
    void main(){
      vec3 N=normalize(worldN);
      if(!gl_FrontFacing)N=-N;
      vec3 V=normalize(cameraPosition-worldPoint);
      vec3 P=objectPoint;
      int kind=int(floor(data.x+.5));
      vec3 base=vec3(mod(data.y,256.),floor(data.y/256.),data.z)/255.;
      float u=st.x,t=st.y;
      vec3 weave=texture2D(brocade,st*vec2(1.5,1.)).rgb;
      vec3 leather=texture2D(brocade,vec2(P.x+P.z*.53,P.y)*1.5).rgb;
      float rough=grain(floor((P.xy+P.zz*.84)*3350.));
      float silk=weave.b-.5;
      vec3 L=firstPerson?normalize(vec3(-.47,.77,.42)):sun;
      float nl=dot(N,L);
      float exposed=firstPerson?1.:castShadow(worldPoint,.00072+.0015*(1.-sat(nl)));
      float form=sat(.15+.85*nl);
      float cel=.24*form+.43*smoothstep(-.15,-.08,nl)+.21*smoothstep(.46,.53,nl)+.12*smoothstep(.77,.8,nl);
      float lit=cel*(.18+.82*exposed);
      float rim=pow(1.-sat(dot(N,V)),3.);
      vec3 R=reflect(-V,N);
      float hv=sat(dot(normalize(L+V),N));
      vec3 side=normalize(vec3(-.46,.36,-.76));
      float fire=pow(sat(dot(side,N)),3.)*.74+sat(dot(normalize(vec3(.99,-.18,.14)),N))*.35;
      vec3 warm=vec3(1.,.39,.092);
      vec3 cold=vec3(.34,.56,.91);
      vec3 ambient=vec3(.345,.358,.49)+.112*N.y;
      float eyeFacing=sat(dot(N,V));
      // A narrow warm key grazes the far edge of the silhouette.
      // Cool occlusion shadows keep the folds readable against orange paper.
      float back=sat(dot(N,-V+normalize(vec3(.08,.6,-.74))));
      float lineArt=1.-smoothstep(.015,.19,eyeFacing);
      vec3 lamp=warm*(.67*fire+.098);
      float edge=min(min(u,1.-u),min(t,1.-t));
      float spec=.048*pow(hv,17.);
      if(kind==40 || kind==41 || kind==55){
        base*=1.+.24*silk;
        float thread=weave.r*.16;
        if(kind==41){
          float border=step(.959,t)+step(t,.046);
          bool jade=base.b>base.r*1.44;
          vec2 fine=fract(st*vec2(1.18,.88)+vec2(.071,.058));
          vec3 stitch=texture2D(paintAtlas,fine*vec2(.493,.986)+vec2(jade?.503:.003,.006)).rgb;
          float foil=smoothstep(.53,.80,stitch.r)*smoothstep(.44,.72,stitch.g);
          base*=1.+weave.r*.13;
          float weight=(jade?.56:.33)+.29*smoothstep(.17,.41,base.r);
          base=mix(base,stitch,weight);
          base=mix(base,vec3(.94,.65,.231),clamp(.83*foil+.22*weave.g+.79*border,0.,1.));
          spec+=.14*foil;
          spec+=.18*weave.g*pow(hv,7.);
        }
        if(kind==55){
          float d=abs(fract(u*34.+.5)-.5)+abs(t-.5);
          base=mix(base,vec3(.97,.72,.32),1.-smoothstep(.04,.074,abs(d-.35)));
        }
        base+=.032*thread;
        spec+=.023*pow(hv,4.);
      }else if(kind==42||kind==43){
        float horizon=1.-smoothstep(.048,.17,abs(R.y-.23));
        float glint=1.-smoothstep(.01,.042,abs(R.y+.41));
        base*=.64+.36*lit+.19*rough+.061*silk;
        spec=(.2*horizon+.43*glint+.8*pow(hv,51.)+.32*pow(hv,7.))*(.82+.25*rough);
        if(kind==43){
          spec*=1.22;
          base+=vec3(.14,.056,.011);
        }
      }else if(kind==45||kind==51){
        if(kind==51){
          float ridges=sin(t*152.+.27*sin(7.*u));
          base=mix(base*vec3(.21,.11,.14),base,smoothstep(.12,.96,t));
          base*=.93+.086*ridges;
        }
        if(kind==45){
          float side=abs(P.x);
          float hollow=length((vec2(side,P.y)-vec2(.051,.013))/vec2(.061,.037));
          float sockets=1.-smoothstep(.51,1.18,hollow);
          float cheek=smoothstep(-.135,-.06,P.y)*(1.-smoothstep(.006,.03,P.y));
          base*=vec3(1.,.974,.94)*(1.-.48*sockets);
          base*=1.-.22*cheek*smoothstep(.064,.117,side);
          ambient+=vec3(.125,.081,.061);
          lit=.63*lit+.37*smoothstep(-.32,-.24,nl)*exposed;
        }
        base*=.978+.044*rough;
        spec+=.18*pow(hv,40.);
      }else if(kind==47||kind==52){

        base*=.87+.19*leather.b+.13*rough;
        if(kind==47)base*=.91+.12*sin(u*31.4+t*69.);
        spec+=.083*pow(hv,31.);
      }else if(kind==48||kind==56){
        if(kind==56){
          float crease=abs(t-.48);
          float lateral=sin(u*6.28);
          base*=.88+.16*smoothstep(.19,.38,t);
          base*=.96+.08*max(0.,lateral);
          base*=1.-.26*(1.-smoothstep(.003,.012,abs(crease-.015)));
          base*=.76+.24*smoothstep(.14,.46,t);
        }
        base*=.883+.129*rough+.043*(leather.b-.5);
        ambient+=vec3(.097,.018,.019);
        lamp*=.32;
        spec*=.44;
      }
      if(firstPerson){
        lamp*=.71;
        ambient*=.94;
      }
      vec3 c=base*(ambient+lamp+lit*vec3(.76,.72,.66));
      c+=spec*mix(vec3(.85,.91,1.),vec3(1.25,.71,.22),kind==43?.97:.25)*(.38+.62*exposed);
      c+=rim*mix(cold,warm,smoothstep(-.4,.24,N.x))*(.28+.43*fire);
      c+=warm*pow(sat(dot(N,side)),7.)*.31;
      if(kind==48||kind==52)c*=.96;
      if(kind==56){
        float side=abs(cos(u*6.28318));
        float under=1.-smoothstep(.61,.93,side);
        float crease=abs(fract(t*3.1+.27+.018*cos(u*11.))-.5);
        float knuckle=1.-smoothstep(.01,.04,crease);
        c=mix(c*vec3(.57,.45,.53),c,.23+.77*under);
        c*=1.-.21*knuckle*under;
        c=mix(c,vec3(.25,.066,.052),lineArt*.86);
        c+=vec3(.18,.068,.029)*pow(eyeFacing,4.)*under;
      }
      if(kind==49){
        float s=st.y;
        float fold=smoothstep(.14,.175,u)*(1.-smoothstep(.82,.85,u));
        float band=.5+.5*cos(R.y*6.1+R.x*3.+t*5.+.65*sin(1.6*tick));
        float edgeLine=abs(u-.235-.043*sin(s*43.)-.018*sin(s*96.));
        float polish=pow(band,12.);
        c=mix(vec3(.035,.062,.117),vec3(.43,.58,.74),band*.86)*(.64+.36*fold);
        c+=vec3(.41,.28,.12)*polish+.021*rough;
        if(u<.235+.043*sin(s*43.)+.018*sin(s*96.))c=mix(vec3(.45,.66,.82),vec3(.96,1.,1.),band);
        c+=vec3(.59,.72,.82)*exp(-edgeLine*109.);
        c+=vec3(1.,.36,.075)*pow(max(0.,cos(s*9.+R.x*3.)),14.)*.34;
        float fuller=abs(u-.821);
        c*=1.-.72*(1.-smoothstep(.011,.054,fuller));
        c+=vec3(.36,.41,.5)*exp(-abs(fuller-.046)*176.);
        float ripple=exp(-abs(u-.628+.028*sin(t*107.))*138.)+exp(-abs(u-.62+.029*sin(t*107.+1.2))*155.);
        c+=vec3(.16,.151,.108)*ripple*(1.-smoothstep(.16,.46,t));
        float flick=abs(fract(.21*tick-.44*t)-.53);
        c+=vec3(.59,.72,1.)*(exp(-flick*140.)+.33*exp(-flick*31.));
        // One sharpened edge. The squared spine has a dark blue flat
        // and can only catch a thin reflection along the bevel.
        c=mix(c,vec3(.031,.043,.086)+vec3(.19,.177,.164)*band,smoothstep(.888,.973,u));
        c+=vec3(.17,.215,.24)*exp(-abs(u-.918)*172.);
        if(u<.057)c=vec3(.93,.985,1.);
        if(u>.988)c*=.67;
      }
      if(kind!=49&&kind!=56){
        float rimGain=(firstPerson?.53:.88)*(.5+.5*exposed);
        c+=rimGain*vec3(1.,.39,.09)*(pow(back,6.)*.51+.37*rim)*(1.-lineArt);
        c=mix(c,vec3(.038,.016,.043),lineArt*(kind==45?.87:.55));
      }
      if(kind==44){
        // Restrained colour bands, grouped by lock. Keep a fine broken
        // shine on the crown and inked blade-shaped tips in silhouette.
        bool pale=base.b>.495;
        float streak=.5+.5*cos(6.28318*u);
        float threads=smoothstep(.837,.93,cos(u*81.+.74*sin(11.*t)))*(1.-smoothstep(.011,.04,fwidth(u)));
        float facet=step(.61,streak);
        float shade=.83+.14*facet+.074*threads+.155*sat(.5+.5*nl);
        float lightBand=smoothstep(.08,.116,nl)*exposed;
        float crown=smoothstep(.59,.638,nl)*exposed;
        float inkEdge=1.-smoothstep(.031,.278,eyeFacing);
        float tip=smoothstep(.65,.986,t);
        vec3 dark=pale?vec3(.221,.235,.424):vec3(.068,.029,.095);
        vec3 middle=pale?vec3(.38,.39,.647):vec3(.176,.048,.136);
        vec3 light=pale?vec3(.729,.721,.855):vec3(.339,.065,.158);
        vec3 body=mix(dark,middle,.416+.545*lightBand);
        body=mix(body,light,crown*.86+.103);
        body=mix(body,pale?vec3(.239,.402,.609):vec3(.512,.038,.074),tip*.82);
        body+=.122*base;
        float part=(1.-smoothstep(.34,.81,eyeFacing))*.43;
        body*=shade*(1.-part);
        float slash=1.-smoothstep(.002,.013,abs(t-.566+.11*streak-.03*cos(27.*u)));
        body+=slash*(pale?vec3(.041,.067,.116):vec3(.072,.017,.032));
        float lacquer=smoothstep(.31,.393,abs(N.z))*(1.-smoothstep(.61,.76,abs(N.z)));
        body+=(pale?vec3(.091,.056,.104):vec3(.064,.018,.039))*lacquer;
        float border=1.-smoothstep(.03,.134,abs(streak-.335));
        body*=1.-.18*border;
        float broken=smoothstep(.19,.265,streak+.096*cos(21.*u));
        float wave=.548-.076*streak+.024*sin(u*23.);
        float shard=(1.-smoothstep(.018,.027,abs(t-wave)))*broken;
        c=body+(pale?vec3(.143,.176,.196):vec3(.186,.036,.06))*shard*(.507+.445*lightBand);
        c+=.071*warm*fire+.167*mix(cold,warm,step(0.,N.x))*rim;
        c=mix(c,pale?vec3(.196,.135,.321):vec3(.045,.014,.066),inkEdge*.841);
      }
      if(kind==53)c=base;
      if(kind==46)c=base*1.28*(1.+.28*accent);
      if(kind==54)c=base*1.72+vec3(.24,.071,.042)*accent;
      if(kind==50){
        float line=sin((u+t)*68.+sin(t*73.)*.65);
        c=base*(.64+.27*rough+.13*line)+vec3(.92,.052,.005)*heat;
        c+=vec3(.35,.035,.04)*pow(hv,22.);
      }
      if(kind==59){
        float hem=min(1.-st.x,st.x);
        float inlay=1.-smoothstep(.018,.046,hem);
        float stripe=(1.-smoothstep(.006,.019,abs(hem-.085)));
        float petal=texture2D(paintAtlas,st*vec2(.133,.988)+vec2(base.g>base.r?.71:.035,.006)).r;
        c*=.66+.27*petal+.39*smoothstep(.38,.84,t);
        c+=vec3(.4,.16,.039)*smoothstep(.52,.68,petal);
        c=mix(c,vec3(.965,.646,.23)*(.61+.64*lit),sat(inlay+.76*stripe));
      }
      if(kind==57||kind==58){
        // Skin and mobile lids share a continuous lighting field in the
        // neutral head coordinates. No rectangular material border at a lid.
        vec2 p=(st-.5)*vec2(320.,360.);
        float side=abs(p.x);
        float lightDir=mix(1.,-1.,smoothstep(-.16,.16,lightSide));
        float x=p.x*lightDir;
        float bridge=smoothstep(1.,2.3,x+.146*p.y)*(1.-smoothstep(9.,10.4,x-.121*p.y));
        float high=smoothstep(39.,44.,p.y+.089*side+5.*sin(.106*p.x));
        float temple=smoothstep(82.,88.,side+.16*abs(p.y+9.));
        float nose=bridge*smoothstep(-11.,9.,-p.y)*(.51+.49*abs(lightSide));
        float brow=smoothstep(17.,23.,p.y-.22*(side-51.))*(1.-smoothstep(24.,42.,p.y))
                   *smoothstep(4.,18.,side)*(1.-smoothstep(80.,90.,side));
        float arch=smoothstep(27.,30.,p.y+.28*abs(p.x+23.)+3.*sin(p.x*.19));
        float shadow=1.-smoothstep(.21,.83,exposed);
        float cheek=1.-smoothstep(.37,1.,length((vec2(side,p.y)-vec2(65.,-25.))/vec2(31.,19.)));
        float sweep=smoothstep(66.,71.,x+max(0.,p.y+8.)*.54)*(.36+.61*abs(lightSide));
        float key=sat(.58*high+.45*temple+.72*nose+.47*brow+.25*arch+.17*shadow+.51*sweep);
        float shade=1.-.011*shadow;
        c=base*mix(vec3(.87,.873,.915),vec3(.512,.349,.527),key)*shade;
        c*=mix(vec3(1.),vec3(1.,.897,.91),cheek);
        c+=vec3(.043,.027,.021)*(1.-temple)*(1.-high);
        c=mix(c,vec3(.112,.041,.07),lineArt*.736*smoothstep(92.,113.,side));
      }
      if(kind==60||kind==61){
        bool pale=kind==61;
        float facet=.5+.5*dot(N,normalize(vec3(-.71,.35,.54)));
        float key=.317+.29*smoothstep(-.21,-.15,nl)+.19*smoothstep(.47,.51,nl)*exposed+.27*step(.63,facet);
        c=base*(pale?.40+.464*key:1.276*key)+vec3(.019,.017,.051);
        c+=pale?vec3(.002,.019,.044):vec3(.039,.012,.031);
        c+=warm*fire*(pale?.094:.127)+vec3(.21,.235,.336)*pow(max(0.,R.y),11.);
        c+=vec3(.088,.098,.17)*smoothstep(.837,.859,facet);
        c+=.091*vec3(.28,.56,.78)*smoothstep(.74,.77,R.x);
        c=mix(c,vec3(.019,.009,.039),lineArt*.81);
      }
      if(kind==62){
        float reflection=pow(.5+.5*cos(R.y*6.8-R.x*4.6),5.);
        c=base*(.78+.34*lit+.062*rough)+vec3(.18,.19,.163)*reflection;
        c=mix(c,vec3(.18,.049,.022),lineArt*.41);
      }
      if(kind==63)c=base*(.87+.13*lit)+pow(hv,49.)*.102*vec3(1.,.72,.62);
      if(kind==64)c=base*mix(vec3(.941,.949,.968),vec3(.54,.481,.619),smoothstep(.69,.74,t));
      if(kind==65){
        float underBrow=1.-smoothstep(.333,.395,t);
        float lower=1.-smoothstep(.139,.379,t);
        float fibre=step(.791,cos(atan(t-.5,u-.5)*22.));
        c=base*(.733+.21*underBrow+.38*lower+.108*fibre+.285*expression);
        c+=.163*base*lower;
      }
      for(int k=0;k<3;k++){
        float sd=dot(scar[k],vec4(P,1.));
        float d=abs(sd);
        float width=.0055+.002*(rough-.5);
        float w=1.-smoothstep(width*.7,width*1.3,d);
        c=mix(c,vec3(.18,.004,.013),w*.94);
        c+=vec3(.94,.125,.013)*exp(-d*100.)*scarDecay[k];
        c+=vec3(.6,.36,.18)*exp(-abs(sd-.006)*880.);
      }
      if(kind==56)c+=vec3(.052,.016,.009)*smoothstep(.58,.85,t);
      c+=mix(vec3(.65,.20,.035),vec3(.26,.57,.81),accent)*flash;
      if(!firstPerson)c+=bounceLight(worldPoint,N)*(.46+.83*base);
      else c+=swordTint*swordLight.w*.096;
      c+=exposedEdge(worldPoint,1.);
      gl_FragColor=vec4(c,firstPerson?1.:.36);
    }`;
  function setup(renderer, world, camera) {
    const brocade = { value: Chord.Atelier.jacquard() };
    const sun = { value: new Vector3(-0.59, 0.73, 0.51).normalize() };
    const target = new WebGLRenderTarget(1536, 1536, {
      depthTexture: new DepthTexture(1536, 1536),
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    const lightCamera = new OrthographicCamera(-2.82, 2.82, 2.82, -2.82, 0.1, 22);
    lightCamera.layers.set(2);
    const depth = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    const common = {
      incandescent: { value: new Vector4(0, 0, 0, 1) },
      sectionHeat: { value: 0 },
      brocade,
      paintAtlas: { value: Chord.Lacquer.paint() },
      sun,
      shadows: { value: target.depthTexture },
      fromLight: { value: new Matrix4() },
      casts: { value: true },
      tick: { value: 0 },
      swordLight: { value: new Vector4(0, 0, 0, 0) },
      swordTint: { value: new Vector3(0.24, 0.65, 1) },
    };
    function drawShadows(t, enabled) {
      common.tick.value = t;
      common.casts.value = enabled;
      if (!enabled) return;
      const center = camera.getWorldDirection(new Vector3()).multiplyScalar(2.2).add(camera.position);
      center.y -= 0.56;
      lightCamera.position.copy(center).addScaledVector(sun.value, 10);
      lightCamera.lookAt(center);
      lightCamera.updateMatrixWorld();
      common.fromLight.value.multiplyMatrices(lightCamera.projectionMatrix, lightCamera.matrixWorldInverse);
      const prior = world.overrideMaterial;
      world.overrideMaterial = depth;
      renderer.setRenderTarget(target);
      renderer.render(world, lightCamera);
      world.overrideMaterial = prior;
    }
    function material(firstPerson = false) {
      return new ShaderMaterial({
        uniforms: {
          ...common,
          incandescent: { value: new Vector4(0, 0, 0, 1) },
          sectionHeat: { value: 0 },
          firstPerson: { value: firstPerson },
          expression: { value: 0 },
          flash: { value: 0 },
          heat: { value: 0 },
          accent: { value: 0 },
          scar: { value: Array.from({ length: 3 }, () => new Vector4(0, 0, 0, 4)) },
          scarDecay: { value: new Vector3() },
        },
        side: DoubleSide,
        vertexShader: vertex,
        fragmentShader: fragment,
      });
    }
    return { common, drawShadows, material };
  }
  return { setup, shadow };
})();
