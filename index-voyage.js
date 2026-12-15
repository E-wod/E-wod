// Dead Reckoning • WebGL 2 renderer for the homepage and contact harbor.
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
// The hull and spray must agree about the waterline, even during a resize.
const hull = `
vec2 shipAt(vec2 p,float t){
 float roll=.036*sin(1.96*t+.73)+.019*sin(2.54*t);
 float dip=.015*sin(2.19*t)+.008*sin(3.33*t+.2);
 vec2 pivot=vec2(.483,.735);
 return turn(mix(pivot,p,shipScale),pivot,roll)+vec2(.008*sin(1.2*t),dip);
}
`;
const figureV =
  common + hull +
  `
layout(location=0) in vec2 a;
out vec2 st;
out vec2 world;
void main(){
 bool sailor=shot==1||shot==4;
 vec2 p=sailor?a*1.14-.07:a;
 st=p;
 if(!sailor){
  // Keep the black canvas taut on the yards. Only the pennant flutters.
  float flag=(1.-smoothstep(.38,.453,p.x))*(1.-smoothstep(.184,.21,p.y));
  p.y+=.012*flag*sin(p.x*156.+T*11.);
  p=shipAt(p,T);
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
uniform vec3 pose;
// Sample each rigid layer in its own frame. Cover only the sliver it
// vacates, using the nearest clear sample on the trailing side.
vec3 composite(vec2 p,vec2 src,vec2 center,float angle,vec3 base,bool head){
 vec2 channel=head?vec2(0.,1.):vec2(1.,0.);
 float coverage=dot(texture(helm,src).rg,channel);
 float rest=dot(texture(helm,p).rg,channel);
 vec2 trailing=turn(p,center,-1.18*angle);
 float clear=1.-dot(texture(helm,trailing).rg,channel);
 vec3 fill=texture(plate,trailing).rgb;
 vec3 back=mix(base,fill,rest*clear);
 return mix(back,texture(plate,src).rgb,coverage);
}

vec3 captain(vec2 p, bool phone, vec3 base){
 vec2 hub=phone?vec2(.511,.762):vec2(.497,1.73);
 float rudder=pose.y*(phone?.032:.016);
 if(p.y>(phone?.414:.455)){
   base=composite(p,turn(p,hub,-rudder),hub,rudder,base,false);
 }
 if(p.x<.13||p.x>.74||p.y>(phone?.46:.68))return base;
 vec2 neck=phone?vec2(.536,.437):vec2(.515,.634);
 vec2 src=turn(p,neck,-pose.x);
 // Blue marks loose hair only. Roots follow the skull, tips lag the gust.
 float tips=texture(helm,src).b*(1.-smoothstep(.21,.39,src.x));
 float gust=.71*sin(44.*src.x+T*6.)+.29*sin(78.*src.x+T*9.3);
 src.y+=tips*(phone?.0022:.005)*gust;
 vec3 face=composite(p,src,neck,pose.x,base,true);
 // Blink with the upper lid, leaving the brow, nose and cheeks rigid.
 vec2 left=phone?vec2(.512,.333):vec2(.492,.276);
 vec2 right=phone?vec2(.594,.331):vec2(.572,.27);
 vec2 radius=phone?vec2(.018,.0036):vec2(.016,.0105);
 vec2 eye=(src-(src.x<(left.x+right.x)*.5?left:right))/radius;
 float lid=(1.-smoothstep(.56,1.04,dot(eye,eye)))*
           (1.-smoothstep(-.22,.22,eye.y+1.25-2.5*pose.z));
 vec3 skin=texture(plate,src-vec2(0.,radius.y*1.28)).rgb;
 return mix(face,skin*.76,lid);
}
// Place the entire discharge in open sky, in physical pixels independent of the rig.
float strike(){
 vec2 pos=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);
 float x=shot==3?.215:shot==1?.85:shot==4?.836:shot==2?.754:.79;
 float end=shot==3?.53:shot==1?.41:shot==4?.365:shot==2?.365:.60;
 float bottom=min(.66,.5+(end-R.y)/R.w);
 float start=.035;
 if(layer==2){
   x=.515;
   start=clamp(.5+(.12-R.y)/R.w,.2,.36);
   bottom=.61;
 }
 float size=min((bottom-start)*screen.y,1.8*min(x,1.-x)*screen.x);
 if(size<8.)return 0.;
 vec2 q=(pos-vec2(x*screen.x,start*screen.y))/size;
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
  c=captain(p,phone,c);
  vec2 lantern=phone?vec2(.10,.333):vec2(.069,.307);
  float flicker=.122+.021*sin(T*14.)+.028*sin(T*7.32);
  c+=vec3(1.,.45,.09)*spot(p-lantern,phone?vec2(.131,.085):vec2(.089,.19))*flicker;
  c+=vec3(.22,.31,.38)*flash*(.21+.79*p.x)*(.39+.61*smoothstep(.025,.34,c.b));
 }else{
  if(shot!=0){
   vec3 upper=texture(clouds,vec2(.51+(p.x-.5)*.91+.022*sin(.17*T),.44+p.y*.69)).rgb*.48;
   float blend=shot==3?.065+.13*smoothstep(.05,.29,abs(p.x-.484)):.196;
   if(layer==2){
     // Extend the harbor into open sky without repeating the island.
     vec2 view=gl_FragCoord.xy/screen;
     float ratio=screen.x/(screen.y*frameRatio);
     vec2 crop=.91*min(vec2(1.),vec2(ratio,1./ratio));
     vec2 cloudUV=vec2(.48+.022*sin(.16*T),.53)+(vec2(view.x,1.-view.y)-.5)*crop;
     vec3 storm=texture(clouds,cloudUV).rgb;
     float island=smoothstep(0.,.14,p.x)*(1.-smoothstep(.86,1.,p.x));
     float edge=.07+.2*smoothstep(.04,.3,abs(p.x-.484));
     c=mix(storm*.65,c,island*smoothstep(0.,edge,p.y));
   }else c=mix(upper,c,smoothstep(0.,blend,p.y));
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
 if(flash>.001 && (layer!=1||shot==1||shot==4))c+=vec3(.69,.83,1.)*flash*strike();
 c*=1.+.11*(1.-smoothstep(.0,.52,c.g));
 color=vec4(c,alpha);
}`;
const seaV =
  common +
  `
layout(location=0) in vec2 a;
out vec3 P;
out vec3 N;
out vec2 breaking;
out vec2 proj;
uniform vec2 cells;
void main(){
 // Filter waves by phase change across a projected cell before they alias.
 float span=R.y+.5*R.w-coast()+.43;
 float inv=.075+span*a.y*(.4+.6*a.y);
 float d=5.1/inv;
 float slope=(uv(a).x-.5)*1.777*1.18;
 vec2 point=vec2(slope*d,d);
 float dx=d*R.z*1.777*1.18/cells.x;
 float dz=d*span*(.4+1.2*a.y)/(inv*cells.y);
 float H=0.,compression=0.,wake=0.;
 vec2 grad=vec2(0.),push=vec2(0.);
 // Cross seas with deep-water dispersion and staggered wavelengths.
 for(int i=0;i<16;i++){
  float j=float(i);
  float angle=sin(j*4.17+.29)*(.65+.042*j);
  vec2 dir=vec2(sin(angle),cos(angle));
  float k=.405*exp2(.306*j+.113*sin(3.72*j));
  float stepSize=max(abs(dir.x)*dx,abs(dir.y+slope*dir.x)*dz);
  float band=1.-smoothstep(.75,2.35,k*stepSize);
  float amp=band*.406*pow(.782,j);
  float phase=k*dot(dir,point)-sqrt(9.81*k)*T+j*2.39996;
  float sn=sin(phase),cs=cos(phase);
  H+=amp*cs;
  grad+=dir*(amp*k*sn);
  push-=dir*(amp*.48*sn);
  compression+=amp*k*cs;
  wake+=amp*sqrt(k)*(.73*cs-.68*sn);
 }
 point+=push;
 float face=1./point.y;
 vec2 p=vec2(.5+point.x*face/1.777,coast()-.104+(5.1-H)*face);
 proj=p;
 N=vec3(grad,max(.45,1.-.48*compression));
 P=vec3(point,H);
 breaking=vec2(compression,wake);
 gl_Position=screenPos(p);
 gl_Position.z=sat((point.y-1.)/75.)*1.96-.98;
}`;
const seaF =
  common +
  `
in vec3 P;in vec3 N;in vec2 breaking;in vec2 proj;
uniform float harborLight;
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
 // Rotate and refract the shorter bands independently to break up tiling.
 vec2 water=P.xy-vec2(.17,.79)*T;
 vec3 drift=texture(weather,water*.018,1.).rgb-.5;
 vec2 ripple=water+drift.gb*.55;
 vec3 n1=texture(weather,mat2(.8,.6,-.6,.8)*ripple*vec2(.067,.104),.65).rgb;
 vec3 n2=texture(weather,mat2(.28,-.96,.96,.28)*(ripple*.143+vec2(.033,.057)*T)+.08*n1.rg,.7).rgb;
 vec3 fine=texture(weather,(water+.09*n2.gb)*vec2(.23,.42)+vec2(-.087,.053)*T,-.55).rgb;
 float detail=1.-smoothstep(10.,52.,P.y);
 vec2 chop=(n1.gb-.5)*.59+(n2.rg-.5)*.42+(fine.gb-.5)*.52;
 vec3 nn=normalize(N+vec3(chop*(.55+.45*detail),0.));
 vec3 V=normalize(vec3(-P.xy,5.1-P.z));
 vec3 ref=reflect(-V,nn);
 vec2 env=vec2(.5+.49*ref.x,.28-.23*ref.z);
 vec3 sky=textureLod(clouds,env,4.6).rgb;
 float f=.025+.975*pow(1.-sat(dot(nn,V)),5.);
 float bright=smoothstep(-.12,.49,ref.z);
 float light=smoothstep(-.68,.88,P.z+.44*nn.y);
 vec3 deep=mix(vec3(.011,.039,.058),vec3(.038,.194,.212),light);
 vec3 c=mix(deep,sky*(.33+.67*bright),.16+.7*f);
 vec3 sun=normalize(vec3(shot==3?-.43:.41,1.,.33));
 float glint=sat(dot(ref,sun));
 c+=vec3(.40,.53,.6)*(.31*pow(glint,19.)+.64*pow(glint,154.))*(.42+.58*light);
 // Aerated lips and fragmented streaks behind the breaker.
 float shore=exp(-abs(z)*40.);
 float bubbles=(n1.r-.5)*.69+(n2.b-.5)*.48+(fine.r-.5)*.64+drift.r*.56;
 float peak=breaking.x+.29*P.z+.14*nn.y+shore*.4;
 float cap=smoothstep(.39,.98,peak+bubbles);
 float trail=smoothstep(.31,.84,breaking.y+.18*shore+bubbles);
 float froth=sat(cap+.64*trail*(1.-cap));
 vec3 foamLight=vec3(.74,.85,.89)*(.26+.26*light+.24*n1.r+.45*fine.b);
 c=mix(c,foamLight,froth);
 float focus=shot==2?.551:shot==3?.484:.47;
 float w=shot==0?.11:.026;
 if(harborLight>0.){
   focus=harborLight;
   w=.026;
 }
 float path=spot(vec2(proj.x-focus+.029*nn.x,z),vec2(w+max(0.,z)*.24,.209));
 float blink=shot==3?.48+.49*sin(T*1.029+.62):shot==2?.84+.16*sin(12.*T):.16;
 if(harborLight>0.)blink=.48+.49*sin(T*1.029+.62);
 c+=vec3(1.,.492,.152)*path*blink*smoothstep(.34,.94,n1.r*.5+.35*n1.b+.38*nn.y+.16);
 c+=flash*(.081+bright*.166)*vec3(.71,.85,1.);
 float edge=smoothstep(-.022,.014,z+(n1.g-.5)*.014);
 if(captain)c=c*.76+vec3(.06,.087,.107);color=vec4(c,edge*seaGate*(captain?.66:1.));
}`;
const vaporV =
  common + hull +
  `
out float power;
out float spark;
out float mist;
uniform int kind;
uniform vec4 swell[5];
uniform float dispersion[5];

// Evaluate the long waves at the contact depth using the ocean spectrum.
// Return the projected surface level and its downward velocity.
vec2 surfaceAt(float x,float t){
 float depth=5.1/.104;
 vec2 point=vec2((x-.5)*1.777,1.)*depth;
 vec2 level=vec2(0.);
 for(int j=0;j<5;j++){
   float omega=dispersion[j];
   float phase=swell[j].z*dot(swell[j].xy,point)-omega*t+float(j)*2.39996;
   level-=swell[j].w*vec2(cos(phase),omega*sin(phase))/depth;
 }
 return vec2(coast(),0.)+level;
}
void main(){
 float i=float(gl_VertexID);
 float m=hash(i+18.61),n=hash(i*.157+41.6),q=hash(i*.637+7.6),h=hash(i*.741+18.);
 spark=0.;mist=0.;
 if(kind==2){
   float life=fract(m+T*(.51+.74*q));
   gl_Position=screenPos(vec2(.55+.041*(n-.5)-.023*life*life+.003*sin(T*8.+n*314.),.678-.116*life*h));
   power=(1.-life)*.89;gl_PointSize=1.+q*2.;spark=1.;
 }else{
  // Give each drop a stable birth time. Once airborne it no longer
  // tracks the moving hull, and disappears on re-entry.
  float age=fract(T/1.46+m)*1.46;
  float birth=T-age;
  float bank=mod(i,5.);
  float side=bank<2.?-1.:1.;
  float strength,scale=1.;
  vec2 origin;
  if(shot==0){
    // Bow, stern and a narrow band of wake along the hull.
    float x=bank<2.?.353+.046*n:bank<4.?.584-.032*n:.40+.15*n;
    vec2 keel=vec2(x,.735);
    vec2 contact=shipAt(keel,birth);
    vec2 sea=surfaceAt(contact.x,birth);
    float speed=(contact.y-shipAt(keel,birth-.04).y)/.04;
    float immersion=smoothstep(-.014,.009,contact.y-sea.x);
    float slam=smoothstep(.002,.063,speed-.48*sea.y);
    strength=immersion*(.15+.85*slam)*(bank==4.?.43:bank<2.?.8:1.);
    origin=vec2(contact.x,sea.x+.004);
    scale=shipScale;
  }else{
    float x=bank==0.?.246:bank==1.?.361:bank==2.?.662:bank==3.?.775:.871;
    if(shot==3)x=.185+bank*.15;
    x+=(n-.5)*.064;
    vec2 sea=surfaceAt(x,birth);
    float surge=smoothstep(-.009,.016,coast()-sea.x-.21*sea.y);
    strength=.07+.93*surge;
    origin=vec2(x,sea.x+.005);
  }
  // Dense white sheet at contact, windblown mist and faster outliers.
  float seed=hash(i*.346+72.);
  mist=step(.64,seed);
  float launch=(.12+.51*sqrt(strength))*(.32+.68*q)*(1.-.17*mist);
  float gravity=1.52-.31*mist;
  float rise=age*(launch-.5*gravity*age);
  float drift=side*(.018+.157*strength)*(.27+.87*h)*age-(.053+.06*mist)*age*age;
  vec2 p=origin+scale*vec2(drift+(q-.5)*.009,-rise);
  float fade=smoothstep(0.,.015,age)*(1.-smoothstep(.52,1.22,age));
  float density=smoothstep(.0,.018,rise+.006)*fade*strength;
  // A soft plume shares the launch fan with the fast fine droplets.
  power=density*mix(.72,.046,mist)*(1.-smoothstep(.04,.18,rise)*.54);
  gl_Position=screenPos(p);
  gl_PointSize=clamp(mix(.0014+.0032*seed,.033+.023*age,mist)*scale*screen.y/R.w,1.,58.);
  if(power<.00015)gl_Position=vec4(2.,2.,0.,1.);
 }
}`;
const vaporF =
  common +
  `
in float power;in float spark;in float mist;
out vec4 color;
void main(){
 vec2 p=gl_PointCoord-.5;
 if(mist>.5){
   vec2 uv=gl_FragCoord.xy*R.w/screen.y;
   float foam=textureLod(weather,uv*vec2(4.,3.)+T*vec2(.38,-.29),1.).g;
   p*=1.36-.78*foam;
 }
 float alpha=power*exp(-dot(p,p)*mix(11.,14.,mist));
 color=vec4(mix(vec3(.73,.825,.87)+flash*.22,vec3(1.,.43,.09),spark),alpha);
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
function captainMask(phone) {
  const canvas = document.createElement("canvas");
  canvas.width = (phone ? 470 : 836) * 2;
  canvas.height = (phone ? 836 : 470) * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  ctx.fillRect(0, 0, 836, 836);
  ctx.fillStyle = ctx.strokeStyle = "red";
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
  // Hat, skull, beard and hair move together. Keep the shoulder seams,
  // lantern, coat collar and deck out of this channel.
  ctx.fillStyle = "lime";
  ctx.fill(new Path2D(phone
    ? "M125 256Q167 200 248 201L274 213L283 208Q317 224 336 270L334 274L297 277L306 322L290 348L270 366L252 358L229 373L182 335L117 354L145 322L104 330L125 294L164 274Z"
    : "M198 90Q242 23 361 0H426L468 25L484 8Q543 25 589 115L586 130L508 131L536 198L514 273L471 300L452 280L422 308L350 259L302 214L151 239L194 184L125 187L173 131L250 118Z"
  ));
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "blue";
  ctx.fill(new Path2D(phone
    ? "M115 299L175 276L209 277L179 326L121 350L149 317L108 330Z"
    : "M137 172L211 123L319 120L276 189L165 225L200 175Z"
  ));
  return canvas;
}

// A six-second performance keyed in 60 fps frame coordinates. Brace the
// head just before the hands pull, then release the wheel in smaller steps.
// Cyclic cubic interpolation keeps velocity continuous across the loop.
const takes = [
  // frame, head angle (radians), steering effort
  [0, 0, -.13], [24, -.006, .08], [47, -.011, .52], [64, -.008, .75],
  [93, .003, .36], [115, .009, -.38], [130, .007, -.58],
  [157, .003, -.26], [181, -.004, .17], [205, -.012, .67],
  [223, -.009, .91], [249, .006, .35], [278, .012, -.46],
  [302, .008, -.76], [329, .001, -.31], [345, .002, -.19],
];
function captainPose(seconds) {
  const frame = (seconds % 6) * 60;
  const next = takes.findIndex(([tick]) => tick > frame);
  const i = next < 0 ? takes.length - 1 : next - 1;
  const a = takes[(i + takes.length - 1) % takes.length];
  const b = takes[i], c = takes[(i + 1) % takes.length];
  const d = takes[(i + 2) % takes.length];
  const span = (c[0] - b[0] + 360) % 360;
  const t = (frame - b[0]) / span;
  function sample(k) {
    const m = (c[k] - a[k]) * span / ((c[0] - a[0] + 360) % 360);
    const n = (d[k] - b[k]) * span / ((d[0] - b[0] + 360) % 360);
    return b[k] + (c[k] - b[k]) * t*t*(3-2*t) + t*(1-t)*((1-t)*m-t*n);
  }
  const blink = (center) => {
    const x = (frame - center) / (frame < center ? 3 : 6);
    return Math.max(0, 1 - x*x) ** 2;
  };
  return [sample(1), sample(2), blink(82) + blink(267)];
}

function makeRenderer(surface, images, parity) {
  const harbor = parity === "harbor";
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
      "cells",
      "pose",
      "frameRatio",
      "shipScale",
      "plate",
      "clouds",
      "weather",
      "harborLight",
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
  const channels = harbor ? [discharge(54)] :
    parity ? [discharge(23), discharge(97)] : [discharge(71), discharge(48)];
  images.concat(channels).forEach((img, i) => {
    if (!harbor && (i === 7 || i === 8) && parity === 0) return;
    if (!harbor && i < 5 && (i === 4 ? 1 : i % 2) !== parity) return;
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
  const columns = 340, rows = 196;
  gl.useProgram(sea.p);
  gl.uniform2f(sea.u.cells, columns, rows);
  // Match only the five long waves used to locate spray at the waterline.
  const swell = [], dispersion = [];
  for (let j = 0; j < 5; j++) {
    const angle = Math.sin(j * 4.17 + .29) * (.65 + .042 * j);
    const k = .405 * 2 ** (.306 * j + .113 * Math.sin(3.72 * j));
    swell.push(Math.sin(angle), Math.cos(angle), k, .406 * .782 ** j);
    dispersion.push(Math.sqrt(9.81 * k));
  }
  gl.useProgram(particles.p);
  gl.uniform4fv(gl.getUniformLocation(particles.p, "swell[0]"), swell);
  gl.uniform1fv(gl.getUniformLocation(particles.p, "dispersion[0]"), dispersion);
  const plane = grid(1, 1),
    rig = grid(162, 116),
    ocean = grid(columns, rows);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  if (gl.getError() !== gl.NO_ERROR)
    throw Error("Voyage texture upload failed");
  return function (scene, seconds, clearance = 0) {
    const ratio = innerWidth / innerHeight;
    const i = scene === 1 && ratio < 1.45 ? 4 : scene;
    const target = Math.min(
      devicePixelRatio,
      2560 / innerWidth,
      2160 / innerHeight,
      Math.sqrt((harbor ? 2100000 : 3700000) / innerWidth / innerHeight),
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
    let shore;
    if (harbor) {
      // Separate projections keep the ship and tower in frame as the
      // viewport changes. They meet the same waterline at different depths.
      const horizon = .68;
      const width = layout[2], height = layout[3];
      const shipX = .31 + .026 * Math.sin(seconds * .25);
      layout[0] = .483 + (.5 - shipX) * width;
      layout[1] = .735 + (.5 - horizon) * height;
      const towerHeight = Math.min(.57, .91 * ratio / aspect, (horizon - clearance) / .66);
      const size = Math.max(.22, towerHeight);
      const span = ratio / (aspect * size);
      shore = [.4835 - .235 * span, .764 + (.52 - horizon) / size, span, 1 / size];
    }
    // Keep the mast clear of the nav throughout its roll. Measure in document
    // space so scrolling the header out of view never moves the camera.
    let shipScale = 1;
    if (harbor) {
      shipScale = Math.max(.22, Math.min(layout[2] * 1.26, (.65 - clearance) * layout[3] / .65));
    } else if (i === 0) {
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
    if (harbor) {
      const u = use(sky);
      gl.uniform1i(u.shot, 3);
      gl.uniform1i(u.plate, 3);
      gl.uniform1i(u.layer, 2);
      gl.uniform4fv(u.R, shore);
      plane();
    } else if (i !== 1 && i !== 4) {
      use(sky);
      plane();
    }
    if (i === 1 || i === 4 || i === 0) {
      gl.uniform1i(use(actor).layer, 1);
      if (scene === 1) gl.uniform3fv(actor.u.pose, captainPose(seconds));
      if (scene === 1) plane();
      else rig();
    }
    gl.enable(gl.DEPTH_TEST);
    use(sea);
    if (harbor) gl.uniform1f(sea.u.harborLight, layout[0] + .235 * layout[2]);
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
async function loadTexture(name) {
  const image = new Image();
  image.src = new URL("./img/voyage/" + name + ".webp", import.meta.url).href;
  await image.decode();
  return image;
}

// A single continuously animated shot. No swipe controller or captain assets.
export async function createHarbor(canvas) {
  // Preserve texture units 0–8 and leave unused slots empty.
  const images = new Array(9);
  await Promise.all([0, 3, 5, 6].map(async i => {
    images[i] = await loadTexture(textures[i]);
  }));
  const render = makeRenderer(canvas, images, "harbor");
  return (seconds, clearance) => render(0, seconds, clearance);
}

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
  const images = await Promise.all(textures.map(loadTexture));
  images.push(captainMask(false), captainMask(true));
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
