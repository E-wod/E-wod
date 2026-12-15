// Dead Reckoning • index-only WebGL 2 renderer.
const common = `#version 300 es
precision highp float;
precision highp int;
uniform float T,flash,frameRatio,shipScale;
uniform int shot;
uniform vec4 R;
uniform sampler2D plate,weather,clouds;
uniform vec2 screen;
float sat(float k){return clamp(k,0.,1.);}
float sq(float x){return x*x;}
float spot(vec2 p,vec2 rad){p/=rad;return exp(-dot(p,p));}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec2 turn(vec2 p,vec2 center,float angle){
 vec2 ax=vec2(frameRatio,1.);
 return (rot(angle)*((p-center)*ax))/ax+center;
}
vec2 uv(vec2 xy){return (xy-.5)*R.zw+R.xy;}
vec4 screenPos(vec2 p){return vec4(2.*((p-R.xy)/R.zw)*vec2(1,-1),0.,1.);}
float hash(float id){return fract(sin(mod(id,899.3)*14.57)*16519.39);}
float coast(){return shot==1?.472:shot==4?.384:shot==0?.735:shot==2?.684:.764;}
`;
const backgroundV =
  common +
  `
layout(location=0) in vec2 a;
out vec2 st;
out vec2 world;
void main(){
 vec2 p=uv(a);
 st=p; world=p;gl_Position=vec4((a-.5)*vec2(2.,-2.),0.,1.);
}
`;
const figureV =
  common +
  `
layout(location=0) in vec2 a;
out vec2 st;
out vec2 world;
void main(){
 bool sailor=shot==1||shot==4;
 vec2 p=sailor?a*1.14-.07:a;
 st=p;
 if(sailor){
  bool mobile=shot==4;
  vec2 face=mobile?vec2(.544,.344):vec2(.521,.307);
  vec2 local=(p-face)*(mobile?vec2(.98,3.05):vec2(1));
  float head=1.-smoothstep(.83,1.25,length(local/vec2(.216,.415)));
  vec2 neck=mobile?vec2(.54,.436):vec2(.519,.632);
  vec2 effort=turn(p,neck,-.023*sin(1.92*T-.4)) - p;
  effort+=vec2(.003*cos(T*1.97),.006*sin(T*1.94)+.002*sin(T*4.31))*vec2(1.,mobile?.33:1.);
  p+=head*effort*(1.-smoothstep(.17,.35,local.y));
  float hair=spot(local-vec2(-.272,.054),vec2(.105,.174));
  float beard=spot(local-vec2(.015,.239),vec2(.065,.095));
  p.y+=hair*(.006*sin(42.*local.x+T*7.)+.004*sin(78.*local.x+T*10.))*(mobile?.39:1.);
  p.x-=beard*(.003*sin(6.1*T+local.y*14.)+.0013*sin(10.*T+local.x*98.));
  vec2 mouth=mobile?vec2(.56,.385):vec2(.534,.443);
  p.y+=spot((st-mouth)*vec2(1.,mobile?3.:1.),vec2(.032,.035))*(.0018-.0029*sin(T*3.21))*(mobile?.34:1.);
 }else{
  float roll=.036*sin(1.96*T+.73)+.019*sin(2.54*T);
  float lift=.015*sin(T*2.19)+.008*sin(3.33*T+.2);
  float fabric=spot(p-vec2(.51,.373),vec2(.14,.125))+spot(p-vec2(.397,.47),vec2(.048,.085));
  float flag=(1.-smoothstep(.38,.453,p.x))*(1.-smoothstep(.184,.21,p.y));
  p.y+=.012*flag*sin(p.x*156.+T*11.)+.0036*fabric*sin(p.x*48.+T*3.);
  p.x+=.0019*fabric*sin(p.y*43.-T*4.);
  p=mix(vec2(.483,.735),p,shipScale);
  p=turn(p,vec2(.483,.735),roll)+vec2(.008*sin(1.2*T),lift);
 }
 world=p;gl_Position=screenPos(p);
}
`;
const photoF =
  common +
  `
in vec2 st;
in vec2 world;
uniform int layer;
out vec4 color;
uniform sampler2D lightning,helm;
vec3 steer(vec2 p, bool phone, vec3 base){
 vec2 hub=phone?vec2(.511,.762):vec2(.497,1.73);
 float twist=.56*sin(1.92*T)+.34*sin(3.21*T+.5)+.1*sin(T*4.2);
 float angle=twist*(phone?.033:.017);
 vec2 src=turn(p,hub,-angle);
 float moving=texture(helm,src).r;
 // Fill the narrow strip exposed behind a grip from its trailing edge.
 float rest=texture(helm,p).r;
 vec2 behind=turn(p,hub,-sign(angle)*(phone?.043:.023));
 vec3 back=mix(base,texture(plate,behind).rgb,rest*smoothstep(0.,.004,abs(angle)));
 return mix(back,texture(plate,src).rgb,moving);
}
// Place the entire discharge in open sky, in physical pixels independent of the rig.
float strike(){
 vec2 pos=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);
 float x=shot==3?.215:shot==1?.85:shot==4?.836:shot==2?.754:.79;
 float end=shot==3?.53:shot==1?.41:shot==4?.365:shot==2?.365:.60;
 float bottom=min(.66,.5+(end-R.y)/R.w);
 float size=min((bottom-.035)*screen.y,1.8*min(x,1.-x)*screen.x);
 if(size<8.)return 0.;
 vec2 q=(pos-vec2(x*screen.x,.035*screen.y))/size;
 float glow=spot(q-vec2(.0,.22),vec2(.32,.21));
 return .46*glow+2.1*texture(lightning,clamp(q+vec2(.5,0.),0.,1.)).r;
}
void main(){
 vec2 p=st;
 vec2 u=fract(p*.5)*2.;u=1.-abs(1.-u);
 if(p.y<0.)u.y=0.; // Never reflect the lighthouse into the extended sky.
 vec3 c=texture(plate,u).rgb;
 float alpha=1.;
 if(shot==0 && layer==0){
  c=texture(clouds,vec2(.51+.81*(p.x-.5)+.045*sin(.16*T),.48+.56*(p.y-.17))).rgb*.77;
  c=mix(c,vec3(.19,.256,.30),smoothstep(.56,.758,p.y)*.62);
 }
 if(shot==0 && layer==1){
  if(p.y>.775||p.x<.30||p.x>.71||p.y<.09)discard;
  float start=p.y<.275?.377:p.y<.38?.349:.323;
  float right=p.y<.194?.516:p.y<.33?.598:p.y<.418?.635:.696;
  float lum=dot(c,vec3(.25,.58,.17));
  float silhouette=1.-smoothstep(.114,.202,lum);
  float deck=smoothstep(.548,.62,p.y)*(1.-smoothstep(.577,.641,p.x))*smoothstep(.331,.346,p.x);
  float light=step(c.b*1.14,c.r);
  float canvas=spot(p-vec2(.448,.151),vec2(.047,.031));
  alpha=max(silhouette,max(deck,max(light,smoothstep(.465,.67,canvas)*(1.-smoothstep(.443,.452,p.x)))));
  float sail=spot(p-vec2(.51,.392),vec2(.071,.063));
  alpha=max(alpha,smoothstep(.32,.46,sail));
  alpha*=smoothstep(start,start+.012,p.x)*(1.-smoothstep(right-.007,right,p.x));
  alpha*=1.-smoothstep(.735,.764,p.y);
  c*=1.17;
 }
 if(shot==1||shot==4){
  bool phone=shot==4;
  if(p.y>(phone?.413:.48))c=steer(p,phone,c);
  vec2 lantern=phone?vec2(.10,.333):vec2(.069,.307);
  float flicker=.122+.021*sin(T*14.)+.028*sin(T*7.32);
  c+=vec3(1.,.45,.09)*spot(p-lantern,phone?vec2(.131,.085):vec2(.089,.19))*flicker;
  vec2 eyes=phone?vec2(.55,.332):vec2(.53,.276);
  vec2 gaze=(p-eyes)*vec2(1.,phone?3.04:1.);
  float blink=pow(max(0.,cos(T*1.93-1.6)),118.);
  c*=1.-blink*.71*(spot(gaze-vec2(-.038,.001),vec2(.015,.009))+spot(gaze-vec2(.043,-.002),vec2(.013,.01)));
  float jaws=spot((p-(phone?vec2(.56,.384):vec2(.535,.442)))*vec2(1.,phone?3.:1.),vec2(.026,.008));
  c+=jaws*vec3(.078,.064,.053)*(.65+.35*sin(3.21*T));
  c+=vec3(.22,.31,.38)*flash*(.21+.79*p.x)*(.39+.61*smoothstep(.025,.34,c.b));
 }else{
  if(shot!=0){
   vec3 upper=texture(clouds,vec2(.51+(p.x-.5)*.91+.022*sin(.17*T),.44+p.y*.69)).rgb*.48;
   float blend=shot==3?.065+.13*smoothstep(.05,.29,abs(p.x-.484)):.196;
   c=mix(upper,c,smoothstep(0.,blend,p.y));
  }
  if(shot!=0||layer==0){
   float sk=shot==2?1.-smoothstep(.24,.36,u.y):1.-smoothstep(.42,.68,u.y);
   if(shot==3)sk*=.28+.72*smoothstep(.05,.19,c.b);
   if(shot==0)sk=1.-smoothstep(.57,.73,p.y);
   vec3 veil=texture(weather,p*vec2(.28,.47)+vec2(.017*T,.005*T)).rgb;
   c+=sk*(veil.r-.49)*.046;
   c+=flash*sk*vec3(.64,.78,1.)*(.21+veil.r*.11);
  }
  if(shot==2){
   vec2 fire=(p-vec2(.551,.681))*vec2(1.77,-1.);
   float x=fire.x,z=fire.y;
   vec2 n=texture(weather,vec2(1.94*x+.37*sin(6.*T+z*67.)*z,.87*z-.163*T)).rg;
   n=.74*n+.26*texture(weather,vec2(5.25*x+.31*cos(T*8.+24.*z)*z,1.65*z-.28*T)).gb;
   float shape=(1.-smoothstep(.019,.067,abs(x)))*smoothstep(-.004,.006,z);
   float heat=shape*sat((.038-z+.066*(n.r-.56)+.038*(n.g-.48)+.007*sin(211.*x+6.*T)+.009*cos(91.*x+4.*T))/.036);
   c+=vec3(1.,.276,.039)*spot(fire-vec2(0,.023),vec2(.086,.065))*(.31+.09*n.r+.03*sin(T*8.));
   c+=vec3(sat(heat*2.7),heat*1.14,sq(heat)*.53);
   float smoke=spot(fire-vec2(-.011,.091),vec2(.036,.065))*texture(weather,vec2(x*1.86-.031*T,z*.91-.083*T)).r;
   c+=smoke*vec3(.14,.111,.094);
  }
  if(shot==3){
   vec2 l=(p-vec2(.4835,.1425))*vec2(1.777,1.);
   float sn=sin(.62+T*1.029),cs=cos(.62+T*1.029);
   float d=l.x*sign(cs);
   float far=1.38*abs(cs)+.008,h=d/far;
   float spread=.009+.084*sat(h);
   float beam=exp(-sq((l.y-.054*h)/spread)*1.73)*sat(1.-h)*smoothstep(.009,.046,d);
   float cloud=texture(weather,p*vec2(.91,.49)+vec2(T*.061,.0)).r;
   c+=vec3(1.,.69,.36)*((.62+.32*sn)*beam*(.77+.42*cloud));
   float glare=pow(max(sn,0.),40.);
   c+=vec3(1.,.615,.218)*spot(l,vec2(.061,.043))*(.4+glare*1.62);
   c+=vec3(.83,.62,.42)*glare*spot(l,vec2(.35,.006));
  }
 }
 if(flash>.001 && (layer==0||shot==1||shot==4))c+=vec3(.69,.83,1.)*flash*strike();
 c*=1.+.11*(1.-smoothstep(.0,.52,c.g));
 color=vec4(c,alpha);
}`;
const seaV =
  common +
  `
layout(location=0) in vec2 a;
out vec3 P;
out vec3 N;
out vec3 foam;
out vec2 proj;
void main(){
 float deep=a.y;
 float y=coast()-.024+deep*(R.y+.5*R.w-coast()+.364);
 float inv=max(.041,.104+y-coast());
 float d=5.1/inv;
 float X=(uv(a).x-.5)*1.777*d*1.18;
 vec2 point=vec2(X,d);
 float H=0.,C=0.;
 vec2 grad=vec2(0.),push=vec2(0.);
 float k=.549;float amplitude=.326;
 for(int i=0;i<18;i++){
  float j=float(i);float angle=sin(j*93.414+.34)*(.49+.048*j);
  if(i==1)angle=-.57;
  vec2 dir=vec2(sin(angle),cos(angle));
  float phase=k*dot(dir,point)-sqrt(9.81*k)*T+j*3.74;
  float s=sin(phase),c=cos(phase);
  H+=amplitude*c;
  grad+=amplitude*k*s*dir;
  C+=amplitude*sqrt(k)*c;
  push-=dir*amplitude*.36*s;
  k*=1.274;amplitude*=.765;
 }
 point+=push;H+=.056*C*C;
 float face=1./max(point.y,2.3);
 vec2 p=vec2(.5+point.x*face/1.777,coast()-.104+(5.1-H*1.06)*face);
 proj=p;
 N=vec3(grad.x,grad.y,1.);
 P=vec3(point,H);
 foam=vec3(C,deep,H);
 gl_Position=screenPos(p);
 gl_Position.z=sat((point.y-1.)/75.)*1.96-.98;
}`;
const seaF =
  common +
  `
in vec3 P;in vec3 N;in vec3 foam;in vec2 proj;
out vec4 color;
void main(){
 float z=proj.y-coast();
 bool captain=shot==1||shot==4;
 float seaGate=1.;
 if(captain){
   bool m=shot==4;
   vec2 q=proj;
   float outer=m?(.388+(q.x-.672)*.47):(.398+(q.x-.625)*.762);
   float edge=m?(.42+max(0.,q.x-.797)*.62):(.462+max(0.,q.x-.829)*1.27);
   seaGate=smoothstep(m?.68:.73,m?.76:.79,q.x)*(1.-smoothstep(min(outer,edge)-.038,min(outer,edge),q.y));
   if(seaGate<.002)discard;
 }
 vec2 flow=P.xy*vec2(.183,.223)-vec2(.046,.28)*T;
 vec3 n1=texture(weather,flow*.27).rgb;
 vec3 n2=texture(weather,flow*.089+vec2(.023,-.109)*T).rgb;
 float crest=foam.x;
 vec3 V=normalize(vec3(-P.xy,5.1-P.z));
 vec3 nn=normalize(N*vec3(.63,.63,1.)+vec3((n1.gb-.5)*.56+(n2.rg-.5)*.38,0.));
 vec3 ref=reflect(-V,nn);
 vec2 env=vec2(.5+.53*ref.x,.38-.32*ref.z);
 vec3 sky=texture(clouds,vec2(env.x,.012+env.y*.56)).rgb;
 float f=pow(1.-sat(dot(nn,V)),4.);
 float bright=smoothstep(-.03,.46,ref.z);
 vec3 deep=mix(vec3(.012,.051,.071),vec3(.028,.144,.164),sat(.43+crest*.61+nn.y*.31));
 vec3 c=deep*(.64+.36*n1.g)+sky*(.14+.47*f)*(.21+.79*bright);
 c+=vec3(.26,.37,.42)*pow(sat(dot(ref,normalize(vec3(shot==3?-.43:.41,1.,.33)))),40.)*(.31+.66*n1.b);
 float shore=exp(-abs(z)*42.);
 float comb=crest+.31*nn.y+.33*(n2.r-.5)+.37*(n1.r-.5)+.48*(n1.b-.5);
 float cap=smoothstep(.40,.94,comb+shore*.35);
 float lace=smoothstep(.61,.925,n2.r*.6+n1.g*.42+crest*.17);
 float froth=sat(cap+lace*.64);
 c=mix(c,vec3(.69,.825,.86)*(.52+.42*n1.r+.16*n2.r),froth);
 float focus=shot==2?.551:shot==3?.484:.47;
 float w=shot==0?.11:.026;
 float path=spot(vec2(proj.x-focus+.029*nn.x,z),vec2(w+max(0.,z)*.24,.209));
 float blink=shot==3?.48+.49*sin(T*1.029+.62):shot==2?.84+.16*sin(12.*T):.16;
 c+=vec3(1.,.492,.152)*path*blink*smoothstep(.34,.94,n1.r*.5+.35*n1.b+.38*nn.y+.16);
 c+=flash*(.081+bright*.166)*vec3(.71,.85,1.);
 float edge=smoothstep(-.022,.014,z+(n1.g-.5)*.014);
 if(captain)c=c*.76+vec3(.06,.087,.107);color=vec4(c,edge*seaGate*(captain?.66:1.));
}`;
const vaporV =
  common +
  `
out float power;
out float spark;
uniform int kind;
void main(){
 float i=float(gl_VertexID);
 float m=hash(i+18.61),n=hash(i*.157+41.6),q=hash(i*.637+7.6),h=hash(i*.741+18.);
 spark=0.;
 if(kind==2){
   float life=fract(m+T*(.51+.74*q));
   gl_Position=screenPos(vec2(.55+.041*(n-.5)-.023*life*life+.003*sin(T*8.+n*314.),.678-.116*life*h));
   power=(1.-life)*.89;gl_PointSize=1.+q*2.;spark=1.;
 }else{
  float j=mod(i,5.);
  float local=j==0.?.246:j==1.?.361:j==2.?.662:j==3.?.775:.871;
  if(shot==0)local=mix(.483,.36+j*.054,shipScale);
  if(shot==3)local=.185+j*.15;
  float ht=shot==0?.042+j*.014:shot==3?.083+.102*sin(j*2.5)*sin(j*2.5):.055+.046*abs(sin(j*4.3));
  float cycle=shot==0?1.93:2.64+.38*sin(j*4.);
  float age=mod(T+j*.79+(m+q-1.)*.45,cycle);
  float duration=sqrt(ht)*3.94;
  float u=age/duration;
  float up=4.*u*(.47+.62*n-u);
  float x=local+(h+q-1.)*.061+u*(m-.54)*.039-.024*u*u;
  float y=coast()+.013-ht*up;
  power=sat((up-.019)*4.)*(1.-u*.81)*(.29+.42*h);
  gl_Position=screenPos(vec2(x,y));
  gl_PointSize=clamp((.0008+.0039*h*h)*screen.y/R.w,1.,7.);
 }
}`;
const vaporF =
  common +
  `
in float power;in float spark;
out vec4 color;
void main(){
 vec2 p=gl_PointCoord-.5;
 float alpha=power*exp(-dot(p,p)*12.);
 color=vec4(mix(vec3(.76,.846,.89),vec3(1.,.43,.09),spark),alpha);
}`;

const aspect = 1672 / 941;
// Use the wide captain portrait on narrow screens and preserve sea below the horizon.
function composition(i, ratio) {
  if (i === 4) {
    let w = Math.min(0.99, ratio * aspect);
    let h = w / (ratio * aspect);
    return [0.5, Math.min(0.5, Math.max(h * 0.5, 0.47)), w, h];
  }
  if (i === 1) {
    let w = Math.min(0.99, ratio / aspect);
    return [0.5, 0.499, w, (w * aspect) / ratio];
  }
  const width = Math.max(
    i === 0 ? 0.46 : i === 2 ? 0.555 : 0.525,
    Math.min(1, ratio / aspect),
  );
  const h = Math.max(0.879, (width * aspect) / ratio);
  const center = i === 2 ? 0.551 : i === 3 ? 0.484 : 0.505;
  return [
    Math.min(Math.max(center, width / 2), 1 - width / 2),
    h > 1 ? 0.516 : 0.49,
    width * (h * ratio > aspect ? (ratio * h) / aspect : 1),
    h,
  ];
}
// Generate once. Both pulses follow the same branching channel.
function discharge(seed) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext("2d");
  ctx.fillRect(0, 0, 768, 768);
  const forks = [];
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.globalCompositeOperation = "lighter";
  function arc(x, y, dx, dy, strength) {
    const path = new Path2D();
    path.moveTo(x, y);
    function branch(x, y, dx, dy, depth) {
      if (!depth) {
        path.lineTo(x + dx, y + dy);
        return;
      }
      const jitter = (random() - .5) * .58;
      const a = dx / 2 + dy * jitter, b = dy / 2 - dx * jitter;
      if (strength === 1 && depth === 6) forks.push([x+a, y+b]);
      branch(x, y, a, b, depth - 1);
      branch(x + a, y + b, dx - a, dy - b, depth - 1);
    }
    branch(x, y, dx, dy, strength === 1 ? 8 : 6);
    const fade = ctx.createLinearGradient(x, y, x + dx, y + dy);
    fade.addColorStop(0, strength === 1 ? "transparent" : "white");
    fade.addColorStop(.16, "white");
    fade.addColorStop(.65, "#bbb");
    fade.addColorStop(1, "transparent");
    ctx.strokeStyle = fade;
    for (const [width, light] of [[44,.055],[13,.14],[5,.35],[2.4,1]]) {
      ctx.lineWidth = width;
      ctx.globalAlpha = light * strength;
      ctx.stroke(path);
    }
  }
  arc(384, 65, 18, 650, 1);
  forks.slice(0, 3).forEach(([x,y], i) => {
    const side = x < 360 ? 1 : -1;
    arc(x, y, side * (125 + random()*76), Math.min(710-y, 180+random()*110), .36-i*.07);
    arc(x, y, -side * 76, 123, .16);
  });
  return canvas;
}

// Trace the hands, rim and spokes in each portrait's own reference coordinates.
// The wheel support, deck and coat stay on the stationary plate.
function helmMask(phone) {
  const canvas = document.createElement("canvas");
  canvas.width = (phone ? 470 : 836) * 2;
  canvas.height = (phone ? 836 : 470) * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  ctx.fillRect(0, 0, 836, 836);
  ctx.fillStyle = ctx.strokeStyle = "white";
  if (!phone) {
    ctx.fill(new Path2D(
      "M128 471L165 451L161 423L157 380Q100 424 103 366L111 316L119 285L120 257Q144 217 166 268L174 277Q219 281 200 313L199 369L222 422Q413 343 603 409L630 364L621 296Q615 272 647 274L656 239Q677 211 701 241L699 271Q719 288 713 318L718 373Q717 406 665 375L659 435L743 473L606 475Q421 398 238 475Z"
    ));
  } else {
    ctx.fill(new Path2D(
      "M23 711Q19 550 127 485L120 435Q83 465 86 424L95 389L99 368Q113 350 125 382L141 386L140 432L154 468Q239 435 324 468L345 432L343 387L357 382Q362 351 382 365L388 387L393 430Q392 457 363 436L351 485Q452 551 445 713L405 713Q417 490 240 487Q63 493 68 711Z"
    ));
    ctx.beginPath();
    ctx.arc(240, 635, 51, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 21;
    ctx.stroke(new Path2D("M240 485V603M157 508L220 605M323 508L262 605M85 582L202 622M395 582L278 622M65 672L196 652M401 689L285 651M0 577L46 591M470 567L427 587"));
  }
  return canvas;
}

function makeRenderer(surface, images, parity) {
  const gl = surface.getContext("webgl2", {
    antialias: false,
    preserveDrawingBuffer: false,
    alpha: false,
    depth: true,
    powerPreference: "high-performance",
  });
  if (!gl) throw Error("WebGL 2 required");
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(v, f) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, v));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, f));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p));
    let u = {};
    for (let k of [
      "R",
      "shot",
      "T",
      "flash",
      "layer",
      "kind",
      "screen",
      "frameRatio",
      "shipScale",
      "plate",
      "clouds",
      "weather",
      "lightning",
      "helm",
    ])
      u[k] = gl.getUniformLocation(p, k);
    gl.useProgram(p);
    gl.uniform1i(u.weather, 5);
    gl.uniform1i(u.clouds, 6);
    return { p, u };
  }
  const sky = program(backgroundV, photoF),
    actor = program(figureV, photoF),
    sea = program(seaV, seaF),
    particles = program(vaporV, vaporF);
  const channels = parity ? [discharge(23), discharge(97)] : [discharge(71), discharge(48)];
  [...images, ...channels].forEach((img, i) => {
    if ((i === 7 || i === 8) && parity === 0) return;
    if (i < 5 && (i === 4 ? 1 : i % 2) !== parity) return;
    gl.activeTexture(gl.TEXTURE0 + i);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_S,
      i === 5 ? gl.REPEAT : gl.MIRRORED_REPEAT,
    );
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_T,
      i === 5 ? gl.REPEAT : gl.MIRRORED_REPEAT,
    );
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
  });
  function grid(cols, rows) {
    const points = [],
      indices = [];
    for (let j = 0; j <= rows; j++)
      for (let k = 0; k <= cols; k++) {
        points.push(k / cols, j / rows);
        if (k && j) {
          let n = j * (cols + 1) + k;
          indices.push(n - cols - 2, n - 1, n, n, n - cols - 1, n - cols - 2);
        }
      }
    let vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint32Array(indices),
      gl.STATIC_DRAW,
    );
    return () => {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    };
  }
  const plane = grid(1, 1),
    rig = grid(162, 116),
    ocean = grid(340, 196);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  if (gl.getError() !== gl.NO_ERROR)
    throw Error("Voyage texture upload failed");
  return function (scene, seconds) {
    const ratio = innerWidth / innerHeight;
    const i = scene === 1 && ratio < 1.45 ? 4 : scene;
    const target = Math.min(
      devicePixelRatio,
      2560 / innerWidth,
      2160 / innerHeight,
      Math.sqrt(3700000 / innerWidth / innerHeight),
    );
    const w = Math.round(innerWidth * target),
      h = Math.round(innerHeight * target);
    if (surface.width !== w || surface.height !== h) {
      surface.width = w;
      surface.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const layout = composition(i, ratio);
    // Keep the mast clear of the nav throughout its roll. Measure in document
    // space so scrolling the header out of view never moves the camera.
    let shipScale = 1;
    if (i === 0) {
      const nav = document.querySelector(".header .nav-menu");
      if (nav) {
        const bottom = nav.getBoundingClientRect().bottom + scrollY + 14;
        const top = layout[1] + layout[3] * (bottom / innerHeight - 0.5);
        shipScale = Math.max(0.53, Math.min(1, (0.71 - top) / 0.63));
      }
    }
    const storm = (seconds + i * 1.17) % 7.89;
    const flash =
      Math.exp(-(((storm - 2.37) / 0.096) ** 2)) +
      0.52 * Math.exp(-(((storm - 2.69) / 0.075) ** 2));
    function use({ p, u }) {
      gl.useProgram(p);
      gl.uniform1i(u.shot, i);
      gl.uniform1i(u.plate, i);
      gl.uniform1i(u.helm, i === 4 ? 8 : i === 1 ? 7 : 0);
      gl.uniform1i(u.lightning, scene < 2 ? 9 : 10);
      gl.uniform1f(u.frameRatio, i === 4 ? 1 / aspect : aspect);
      gl.uniform1f(u.T, seconds);
      gl.uniform1f(u.shipScale, shipScale);
      gl.uniform1f(u.flash, flash);
      gl.uniform4fv(u.R, layout);
      gl.uniform2f(u.screen, w, h);
      return u;
    }
    if (i !== 1 && i !== 4) {
      use(sky);
      plane();
    }
    if (i === 1 || i === 4 || i === 0) {
      gl.uniform1i(use(actor).layer, 1);
      rig();
    }
    gl.enable(gl.DEPTH_TEST);
    use(sea);
    ocean();
    gl.disable(gl.DEPTH_TEST);
    if (i !== 1 && i !== 4) {
      gl.bindVertexArray(null);
      gl.uniform1i(use(particles).kind, 0);
      gl.drawArrays(gl.POINTS, 0, 16300);
      if (i === 2) {
        gl.uniform1i(particles.u.kind, 2);
        gl.drawArrays(gl.POINTS, 0, 130);
      }
    }
  };
}

// Textures 0–3 are the four shots, 4 is the phone captain, 5 and 6 are shared.
const textures = [
  "ship",
  "captain",
  "island",
  "beacon",
  "captain-phone",
  "noise",
  "sky",
];
export async function createVoyage(stage, onLoss) {
  const canvas = [
    document.createElement("canvas"),
    document.createElement("canvas"),
  ];
  if (
    !canvas[0].getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: true,
      powerPreference: "high-performance",
    })
  )
    throw Error("WebGL 2 unavailable");
  const images = await Promise.all(
    textures.map(async (name) => {
      const image = new Image();
      image.src = new URL(
        "./img/voyage/" + name + ".webp",
        import.meta.url,
      ).href;
      await image.decode();
      return image;
    }),
  );
  images.push(helmMask(false), helmMask(true));
  const renderers = canvas.map((surface, i) =>
    makeRenderer(surface, images, i),
  );
  for (const surface of canvas) {
    surface.setAttribute("aria-hidden", "true");
    surface.addEventListener("webglcontextlost", onLoss, { once: true });
    stage.append(surface);
  }
  let clock = 0;
  return {
    paint(index, edge, elapsed, mask) {
      clock += elapsed / 1000;
      const base = index % 2,
        next = 1 - base;
      canvas[base].style.cssText = "opacity:1;z-index:0;clip-path:none";
      renderers[base](index, clock);
      if (edge) {
        renderers[next](index + 1, clock);
        canvas[next].style.cssText = "opacity:1;z-index:1;clip-path:" + mask;
      } else canvas[next].style.opacity = "0";
    },
    dispose() {
      for (const surface of canvas) {
        surface.removeEventListener("webglcontextlost", onLoss);
        surface.remove();
      }
    },
  };
}
