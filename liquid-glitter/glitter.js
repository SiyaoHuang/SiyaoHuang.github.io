(() => {
'use strict';
const canvas = document.querySelector('canvas');
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
if (!gl) { document.querySelector('p').hidden = false; return; }
const hdr = !!gl.getExtension('EXT_color_buffer_float');
const common = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 res, hand;
uniform float t;
#define TAU 6.28318530718
// A slightly tilted macro lens. The same projection drives the pigment and glints.
vec2 travel() {
    return vec2(.142*sin(t*.127)+hand.x*.27,.19*sin(t*.099)+hand.y*.12);
}
float focus(float x) {return .028+.021*sin(t*.26)+hand.y*.31+x*(.014+.033*hand.x);}
float blur(vec2 p) {
    float d=abs(p.y-focus(p.x));
    return max(0.,d-.036)*.043*res.y*(.64+1.04*d);
}
vec3 hash3(vec2 p) {
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    a+=dot(a,a.yzx+19.19);
    return fract((a.xxy+a.yzz)*a.zyx);
}
float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    vec4 q=vec4(0,1,37,38)+i.x+37.*i.y;
    q=fract(q*.1031); q*=q+33.33; q=fract(q*(q+q));
    return mix(mix(q.x,q.y,f.x),mix(q.z,q.w,f.x),f.y);
}
`;
const triangle = common + `
void main() {
    gl_Position=vec4(vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.),0.,1.);
}`;
const bed = common + `
out vec4 outColor;
float line(float d,float w){return exp(-d*d/(w*w));}
// Folding the coordinates keeps the narrow veins inside the broader current.
vec3 mineral(vec2 p) {
    float ph=t*.144+.38;
    vec2 a=p; a.x-=.23*p.y; a.x+=.082*cos(ph*1.15);
    a.x+=.14*sin(3.7*p.y-1.3*p.x+ph)+.062*cos(p.x*4.2+p.y*5.1-ph*.67);
    a.y+=.117*sin(4.*a.x+ph*.83)+.08*sin(5.9*a.x-2.8*a.y-ph*.72);
    a.x-=.24*sin(a.y*4.35+ph*.69+.68);
    a.y+=.063*sin(a.x*9.1+a.y*2.-ph*.5);
    float m=noise(a*6.+vec2(0,ph));
    float n=noise(a*15.-ph*.63);
    float d=a.x-.109+.112*sin(a.y*5.-ph)+.033*sin(10.*a.y+4.*a.x+ph)+.043*(m-.5)+.014*(n-.5);
    d=sin(2.45*d)/2.45;
    float width=.177+.067*sin(a.y*4.+ph+1.6);
    float b=(d+.015*sin(a.y*6.))/width;
    float v=.6*m+.4*n;
    vec3 deep=vec3(.013,.022,.047);
    vec3 c=deep*(.61+.68*v);
    c+=vec3(.014,.032,.125)*line(abs(d)-width-.045,.018);
    c+=vec3(.023,.052,.13)*line(d+.305,.047)*(.36+.64*m);
    c+=vec3(.043,.066,.053)*line(d+.368,.048)*(.1+.9*v);
    c+=vec3(.037,.103,.098)*line(b,1.02);
    c+=vec3(.026,.072,.037)*line(d+.355,.031)*(.6+.47*sin(6.*a.y+ph));
    c+=vec3(.039,.076,.16)*line(d+.231,.008);
    c*=.84+.24*sin(48.*d+7.*a.y+ph)+.16*cos(72.*d+11.*a.y-ph);
    c+=vec3(.021,.242,.205)*line(b+.16,.62);
    c+=vec3(.148,.217,.094)*line(b-.36,.32);
    c+=vec3(.45,.163,.051)*line(b-.62,.21);
    c+=vec3(.25,.27,.153)*line(b-.78,.09);
    c+=vec3(.036,.117,.076)*line(b-.97,.15);
    c+=vec3(.093,.198,.156)*line(b+.81,.12);
    c+=vec3(.25,.172,.135)*line(d+.343,.017)*m;
    return c*(.29+.68*v+.16*sin(21.*d+2.*a.y+ph));
}
// Two scales of independently rotating, antialiased foil facets.
vec3 chips(vec2 uv,vec3 base,float footprint,float rate) {
    vec2 id=floor(uv);
    vec3 c=base*.16;
    for (int i=0;i<4;i++) {
        vec2 cell=id+step(vec2(.5),fract(uv))+vec2(i&1,i>>1)-1.;
        vec3 r=hash3(cell);
        vec3 j=hash3(cell.yx+32.46);
        vec2 q=uv-cell-.5-(r.xy-.5)*.92;
        float angle=j.x*TAU+t*(j.z-.47)*rate;
        vec2 axis=vec2(cos(angle),sin(angle));
        q=abs(vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x))));
        float tilt=sin(angle*.87+r.z*TAU);
        float sd=max(q.x-(.31+.28*j.y),q.y-(.21+.32*abs(tilt)));
        float coverage=1.-smoothstep(-footprint,footprint,sd);
        float h=.5+.5*tilt;
        vec3 shade=mix(base,vec3(.48,.58,.77),.103*pow(j.y,7.));
        shade*=mix(vec3(.63,.82,1.24),vec3(1.32,1.,.68),r.z);
        c+=shade*(.07+3.9*h*h*h*h)*coverage;
    }
    return c;
}
void main(){
    vec2 s=(gl_FragCoord.xy-.5*res)/res.y;
    float z=1./(1.-.9*s.y);
    vec2 p=s*vec2(1.,1.65)*z+travel();
    vec2 q=p*vec2(1.,.83);
    q.x+=.016*sin(p.y*7.+t*.39)+.007*sin(12.*p.x-5.*p.y-t*.42);
    q.y+=.01577*cos(6.*p.x+t*.32);
    vec3 pigment=mineral(p);
    float foot=clamp(152.*z/res.y,.066,.49);
    vec3 c=chips(q*305.,pigment,foot,.98)*.82+chips(q*543.+11.2,pigment,foot*1.5,1.41)*.46;
    outColor=vec4(c,1.);
}`;
const lens=common+`
uniform sampler2D src;
out vec4 frag;
void main() {
    vec2 uv=gl_FragCoord.xy/res;
    vec2 p=(gl_FragCoord.xy-res*.5)/res.y;
    float coc=blur(p);
    float level=max(0.,log2(max(1.,coc*.55)));
    vec3 color=textureLod(src,uv,level).rgb;
    vec2 delta=vec2(coc*.68,0.);
    for(int i=0;i<6;i++){
        color+=textureLod(src,uv+delta/res,level).rgb;
        delta=mat2(.5,.8660254,-.8660254,.5)*delta;
    }
    frag=vec4(color/7.,1.);
}`;
// Splat the brightest reflections through the aperture separately from the pigment.
const stars=common+`
out vec3 tint;
out float edge;
out float halo;
void main(){
    float aspect=res.x/res.y;
    int i=gl_VertexID;
    vec2 seed=vec2(i%271,i/271);
    vec3 r=hash3(seed+12.37), h=hash3(seed.yx+83.17), k=hash3(seed+45.99);
    vec2 w=r.xy*vec2(aspect*1.96+.85,2.48)-vec2(aspect*.98+.425,.92);
    vec2 a=w-travel();
    a.x-=.016*sin(w.y*7.+t*.39)+.007*sin(12.*w.x-5.*w.y-t*.42);
    a.y-=.019*cos(6.*w.x+t*.32);
    float iz=1./(1.+.9*a.y/1.65);
    vec2 p=a*vec2(1.,1./1.65)*iz;
    gl_Position=vec4(p*vec2(2./aspect,2.),0.,1.);
    float phase=r.z*TAU+(.44+h.x*1.05)*t+hand.x*3.2+hand.y*2.;
    float glint=exp((cos(phase)-1.)*(3.+k.y*13.));
    float strength=(.0005+glint)*(.058+pow(k.x,5.)*13.);
    float radius=(.00091+.00143*h.y)*res.y*iz;
    float coc=blur(p);
    coc*=.60+.50*k.z;
    float disc=sqrt(radius*radius+coc*coc+.3);
    float energy=2.24*strength*pow(radius/disc,1.65);
    vec3 hue=mix(vec3(.36,.49,1.),vec3(1.,.66,.44),smoothstep(.24,.56,h.z));
    if(h.z>.87) hue=vec3(.46,1.,.85);
    tint=energy*hue;
    halo=.085;
    float size=disc*3.8+3.;
    edge=disc/size;
    gl_PointSize=size;
    if(energy<.006)gl_Position.x=4.;
}`;
const aperture=common+`
in vec3 tint;
in float edge,halo;
out vec4 frag;
void main(){
    vec2 q=(gl_PointCoord-.5)/edge;
    float d=length(q);
    float aa=clamp(.24+.74*fwidth(d),.15,.85);
    vec3 radii=vec3(1.03,1.,.962);
    vec3 shape=1.-smoothstep(radii-aa,radii+aa,vec3(d));
    shape*=.84+.16*smoothstep(.44,1.,d);
    frag=vec4(tint*(shape+halo*exp(-d*d*1.12)),0.);
}`;
const grade=common+`
uniform sampler2D src;
out vec4 frag;
void main(){
    vec2 uv=gl_FragCoord.xy/res;
    vec2 pos=uv-.5;
    vec2 ca=pos*dot(pos,pos)*.0028;
    vec3 c=vec3(texture(src,uv+ca).r,texture(src,uv).g,texture(src,uv-ca).b);
    float falloff=1.-.59*dot(pos,pos);
    c*=falloff*.85;
    vec3 a=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
    vec3 rgb=pow(min(vec3(1.),a),vec3(.4545));
    float grain=hash3(floor(gl_FragCoord.xy/1.33)+.2).x-.5;
    frag=vec4(rgb+grain*(.022+.036*rgb.g),1.);
}`;

function program(v,f) {
  const obj=gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]) {
    const s=gl.createShader(type);
    gl.shaderSource(s,source); gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(obj,s); gl.deleteShader(s);
  }
  gl.linkProgram(obj);
  if (!gl.getProgramParameter(obj,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(obj));
  const u=Object.fromEntries(['res','t','hand'].map(key=>[key,gl.getUniformLocation(obj,key)]));
  return () => {
    gl.useProgram(obj);
    gl.uniform2f(u.res,canvas.width,canvas.height);
    gl.uniform1f(u.t,time);
    gl.uniform2f(u.hand,x,y);
  };
}
const pigment=program(triangle,bed), dof=program(triangle,lens);
const specular=program(stars,aperture), finish=program(triangle,grade);
function buffer(mips) {
  const tex=gl.createTexture(), fb=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,wrap,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,hdr?gl.RGBA16F:gl.RGBA8,canvas.width,canvas.height,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  return {tex,fb};
}
let base,scene,time=0,x=0,y=0,tx=0,ty=0;
function resize() {
  const scale=Math.min(devicePixelRatio,Math.sqrt(2400000/(innerWidth*innerHeight)),gl.getParameter(gl.MAX_TEXTURE_SIZE)/Math.max(innerWidth,innerHeight));
  canvas.width=Math.max(1,Math.round(innerWidth*scale));
  canvas.height=Math.max(1,Math.round(innerHeight*scale));
  gl.viewport(0,0,canvas.width,canvas.height);
  for (const buf of [base,scene]) if(buf){gl.deleteFramebuffer(buf.fb);gl.deleteTexture(buf.tex);}
  base=buffer(true);scene=buffer(false);
}
function draw(){
  gl.bindFramebuffer(gl.FRAMEBUFFER,base.fb);
  pigment();gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindFramebuffer(gl.FRAMEBUFFER,scene.fb);
  gl.bindTexture(gl.TEXTURE_2D,base.tex);gl.generateMipmap(gl.TEXTURE_2D);
  dof();gl.drawArrays(gl.TRIANGLES,0,3);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  specular();gl.drawArrays(gl.POINTS,0,Math.floor(29500*(canvas.width/canvas.height+.43)));
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,scene.tex);
  finish();gl.drawArrays(gl.TRIANGLES,0,3);
}
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches,drag,last=0;
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,tx,ty};
};
canvas.onpointermove=e=>{
  if(!drag)return;
  const bound=n=>Math.min(1,Math.max(-1,n));
  tx=bound(drag.tx-2*(e.clientX-drag.x)/innerWidth);
  ty=bound(drag.ty-2*(e.clientY-drag.y)/innerHeight);
};
canvas.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)paused=!paused;
  drag=null;
};
canvas.onpointercancel=()=>drag=null;
window.onkeydown=e=>{if(e.code==='Space'&&!e.repeat){e.preventDefault();paused=!paused;}};
canvas.onwebglcontextlost=e=>e.preventDefault();
canvas.onwebglcontextrestored=()=>location.reload();
function frame(now){
  const dt=last?Math.min(.075,(now-last)/1000):0;last=now;
  if(!paused)time+=dt;
  if(!paused||Math.abs(x-tx)+Math.abs(y-ty)>.0001){
    x+=(tx-x)*(1-Math.exp(-dt*8));
    y+=(ty-y)*(1-Math.exp(-dt*8));
    draw();
  }
  requestAnimationFrame(frame);
}
window.onresize=()=>{resize();draw();};
resize();draw();requestAnimationFrame(frame);
})();
