// Draws the training rooms: concrete, crates, strip lights and neon, and the ballistic gel targets with everything that has gone through them.
// course.js says what is where, and train.js says where you stand and what you hold. The weapon itself is the page's own 3D model, drawn by show.js over this.
// Everything here is drawn in linear light into a picture of its own, and the same film as in the contract's places (Stage.toneGLSL) makes what you see of it, so room, hands and weapon match.
// The strip lights cast exact shadows, worked out from the boxes that stand in a room. Each room has a small picture of itself, taken once, for whatever shines in it.
(function (root) {
  const C = root.CourseCore, Show = root.Show, Film = root.Film; if (!Film?.sighted || !C) return;
  const { gl } = Show, clamp = Film.clamp, mix = Film.mix, FOOT = .816, HITS = 10, MARKS = 48;      // FOOT: the weapon's model has its own scale, this many to a foot

  /* ---------- the programs ---------- */
  const BOXES = 48, ENV = 128;
  /** Everything about the rooms' light, for any program that draws in them. Colors are linear light: the film comes at the very end. */
  const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;
uniform vec3 uEye,uFire,uFireC,uBeam,uBeamD;uniform vec2 uBars[6],uBoxN[6];uniform vec4 uBeamC,uRoom[6],uMood[6],uSign[6],uBoxA[${BOXES}],uBoxB[${BOXES}];uniform float uPre,uGlow,uT;uniform sampler2DArray uEnv;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 unit(vec3 v){return v/sqrt(max(dot(v,v),1e-12));}float sq(float x){return x*x;}float graze(float c){c=clamp(1.-c,0.,1.);float d=c*c;return d*d*c;}   /* a direction, also when it comes to nothing, and how a shallow angle shines */
const vec3 WHITE=vec3(.86,.93,1.);
/* The light of a straight tube that runs along the room at l, from a to b, on something at p that faces n. */
float tube(vec3 p,vec3 n,vec2 l,float a,float b){vec2 d=l-p.xy;float h=dot(d,d)+.05,u=a-p.z,v=b-p.z,ra=sqrt(h+u*u),rb=sqrt(h+v*v);return max(0.,dot(n.xy,d)/h*(v/rb-u/ra)+n.z*(1./ra-1./rb));}
/* How much of that light a box keeps from s. The box hides one stretch of the tube, and that stretch is a tube too, so its shadow is exact, soft where it should be. */
float cut(vec3 s,vec3 n,vec2 l,float a,float b,vec3 lo,vec3 hi){vec2 d=l-s.xy;d+=vec2(lessThan(abs(d),vec2(1e-5)))*2e-5;vec2 iv=1./d,t0=(lo.xy-s.xy)*iv,t1=(hi.xy-s.xy)*iv,mi=min(t0,t1),ma=max(t0,t1);float s0=max(max(mi.x,mi.y),0.),s1=min(min(ma.x,ma.y),1.),k=(s1-s0)*length(d);if(k<=0.)return 0.;s0=max(s0,1e-3);s1=max(s1,1e-3);
  float A=clamp(s.z+(lo.z-s.z)/(lo.z<s.z?s0:s1),a,b),B=clamp(s.z+(hi.z-s.z)/(hi.z>s.z?s0:s1),a,b);return B<=A?0.:smoothstep(0.,min(.75*s0+.03,.40),k)*tube(s,n,l,A,B);}
/* How much of the room something in a corner can see. */
float corner(vec3 p,vec3 n,vec4 R){vec3 d=vec3(min(p.x-R.x,R.y-p.x),min(p.y,9.-p.y),min(p.z-R.z,R.w-p.z)),k=1.-.42*exp(-max(d,0.)*1.05)*(1.-abs(n));return k.x*k.y*k.z;}
/* A weapon light: a hot middle, and a wide, weaker spill. And whatever is going off. */
vec3 lamps(vec3 p,vec3 n){vec3 c=vec3(0.);if(uBeamC.w>0.){vec3 L=uBeam-p;float d=length(L);L/=d;float k=dot(-L,uBeamD);c+=uBeamC.rgb*(exp(-(1.-k)*uBeamC.w)*2.6+.34*smoothstep(.80,.93,k))*(max(dot(n,L),0.)*.92+.08)*26./(12.+d*d*.55);}
  if(uFireC.x>0.){vec3 L=uFire-p;float d=dot(L,L);c+=uFireC*max(dot(n,L)/sqrt(d)*.9+.1,0.)*9./(6.+d);}return c;}
/* The colored strips under the ceiling only tint what is near them: half as much at three feet, next to nothing at six. The white lamps light the room. */
float by3(vec2 d){float q=dot(d,d)/9.;return 1./(1.+q*q);}
/* Light on something at p. n: the way it faces with every dent, g: the way its whole face does. full: with the shadows of what stands in the room. */
vec3 lightOn(vec3 p,vec3 n,vec3 g,int r,bool full){vec4 R=uRoom[r],M=uMood[r];vec3 q=vec3(clamp(p.x,R.x,R.y),p.y,clamp(p.z,R.z,R.w));float a=R.z+1.5,b=R.w-1.5,ao=corner(q,g,R);
  vec2 l0=vec2(mix(R.x,R.y,uBars[r].x),8.7),l1=vec2(mix(R.x,R.y,uBars[r].y),8.7),l2=vec2(R.x+.3,8.45),l3=vec2(R.y-.3,8.45);vec4 w=vec4(tube(q,n,l0,a,b),tube(q,n,l1,a,b),tube(q,n,l2,a-1.1,b+1.1),tube(q,n,l3,a-1.1,b+1.1));vec2 s3=vec2(by3(l2-q.xy),by3(l3-q.xy));
  if(full){vec3 s=q+g*.02;int i0=int(uBoxN[r].x),i1=i0+int(uBoxN[r].y);for(int i=i0;i<i1;i++){vec3 lo=uBoxA[i].xyz,hi=uBoxB[i].xyz,v=clamp(s,lo,hi)-s;float d=length(v),k=uBoxA[i].w;if(d>.025){float e=max(0.,1.-d/1.9);ao*=1.-.66*k*e*e*(.55+.45*dot(g,v/d));}if(M.w>.01){w.x-=k*cut(s,n,l0,a,b,lo,hi);w.y-=k*cut(s,n,l1,a,b,lo,hi);}if(hi.y>8.){w.z-=cut(s,n,l2,a-1.1,b+1.1,lo,hi);w.w-=cut(s,n,l3,a-1.1,b+1.1,lo,hi);}}w=max(w,0.);}w.zw*=s3;
  vec3 c=WHITE*M.w*1.40*(w.x+w.y)+M.rgb*1.5*(w.z+w.w);c=c*mix(ao,1.,.30)+(WHITE*M.w*(.104+.078*max(-g.y,0.)+.012*g.y)+M.rgb*(.010+.042*step(M.w,0.))+.0035)*ao;
  vec3 L=vec3(uSign[r].x,7.55,R.w-.5)-q;float d=dot(L,L);c+=uSign[r].yzw*max(dot(n,L)/sqrt(d)*.8+.2,0.)*1.1/(1.+d*.5);return c+lamps(p,n);}
vec3 lit(vec3 p,vec3 n,int r){return lightOn(p,n,n,r,false);}
/* What is seen from p along d: the room's own picture, taken from its middle and moved to where p is. */
vec2 octa(vec3 d){d/=abs(d.x)+abs(d.y)+abs(d.z);vec2 q=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);return q*.5+.5;}
vec3 seen(vec3 p,vec3 d,int r,float ro){vec4 R=uRoom[r];vec3 lo=vec3(R.x,0.,R.z),hi=vec3(R.y,9.,R.w),s=clamp(p,lo+.03,hi-.03),iv=1./(d+vec3(lessThan(abs(d),vec3(1e-5)))*2e-5),t=max((lo-s)*iv,(hi-s)*iv);d=unit(s+d*min(t.x,min(t.y,t.z))-vec3((R.x+R.y)*.5,5.,(R.z+R.w)*.5));float l=clamp(sqrt(ro)*5.2-.4,0.,5.),e=.5*exp2(l)/${ENV}.;return textureLod(uEnv,vec3(mix(vec2(e),vec2(1.-e),octa(d)),float(r)),l).rgb*uGlow;}
/* The tubes themselves in something that shines: they are sharper than that picture. */
vec3 tubes(vec3 p,vec3 d,int r,float ro){vec4 R=uRoom[r],M=uMood[r];vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 l=i<2?vec2(mix(R.x,R.y,i==0?uBars[r].x:uBars[r].y),8.7):vec2(i==2?R.x+.3:R.y-.3,8.45),q=l-p.xy;float k=max(dot(d.xy,d.xy),1e-4),t=dot(q,d.xy)/k;if(t<=0.)continue;float off=length(q-d.xy*t),z=p.z+d.z*t,h=i<2?.22:.06,w=h+t*ro*ro*.9+.01,on=smoothstep(R.z+.4,R.z+1.8+t*ro,z)*smoothstep(R.w-.4,R.w-1.8-t*ro,z);s+=(i<2?WHITE*M.w*6.*(uBars[r].x==uBars[r].y?.5:1.):M.rgb*5.)*on*smoothstep(w*1.25,w*.75,off)*h/w;}return s*uGlow;}
/* Light caught by the haze between your eye and p: around the tubes, along a weapon light, and in a flash. */
float along(float h,float a,float b){return(atan(b/h)-atan(a/h))/h;}
vec3 haze(vec3 p,int r){vec4 R=uRoom[r],M=uMood[r];vec3 d=p-uEye;float L=length(d),k2=max(length(d.xy)/L,.02);d/=L;vec2 q=d.xy/k2;vec3 c=vec3(0.);
  for(int i=0;i<4;i++){vec2 l=i<2?vec2(mix(R.x,R.y,i==0?uBars[r].x:uBars[r].y),8.7):vec2(i==2?R.x+.3:R.y-.3,8.45),w=l-uEye.xy;float s=dot(w,q),h=sqrt(max(dot(w,w)-s*s,0.)+.10);c+=(i<2?WHITE*M.w*.55:M.rgb*(M.w>0.?.45:1.2))*along(h,-s,L*k2-s)/k2*.0042;}
  if(uFireC.x>0.){vec3 w=uFire-uEye;float s=dot(w,d),h=sqrt(max(dot(w,w)-s*s,0.)+.06);c+=uFireC*along(h,-s,L-s)*.0045;}
  if(uBeamC.w>0.){vec3 w=uEye-uBeam;float B=dot(d,uBeamD),D=dot(d,w),E=dot(uBeamD,w),n=max(1.-B*B,1e-4),s=clamp((B*E-D)/n,0.,L),t=max(0.,E+s*B),o=length(w+d*s-uBeamD*t),wide=.05+t*.075;c+=uBeamC.rgb*exp(-o*o/(wide*wide))*.085/(.35+t*.16)*smoothstep(60.,20.,t);}
  return c*uGlow;}
vec3 far(vec3 c,vec3 p,int r){float k=1.-exp(-length(uEye-p)*.0045);return mix(c,uMood[r].rgb*(uMood[r].w>0.?.004:.02)+WHITE*.030*uMood[r].w,k*uGlow)+haze(p,r);}
`;
  /** MOLD from course.js as a program: the rows of the body and those of the head, so that no point works out both. */
  const num = v => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.`; }, row = ([up, x0, w, y0, t, lean, side, z0, d]) => `h${side > 0 ? 'f' : side < 0 ? 'b' : ''}+=${num(up)}*exp(-(sq((s-${num(x0)})*${num(+(1 / w).toFixed(4))})+sq((p.y-${num(y0)}${lean ? `-(${num(lean)})*s` : ''})*${num(+(1 / t).toFixed(4))})${d ? `+sq((p.z-${num(z0)})*${num(+(1 / d).toFixed(4))})` : ''}));`;
  const MOLDED = `float molded(vec3 p){float s=abs(p.x),h=0.,hf=0.,hb=0.;if(p.y>${num(C.NECK)}){${C.MOLD.filter(m => m[3] > C.NECK).map(row).join('')}}else{${C.MOLD.filter(m => m[3] <= C.NECK).map(row).join('')}}return h+hf*smoothstep(-.3,2.2,-p.z)+hb*smoothstep(-.3,2.2,p.z);}`;
  const GEL = `float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float rod(vec3 p,vec3 a,vec3 b,float r0,float r1){vec3 g=p-a,h=b-a;float t=clamp(dot(g,h)/dot(h,h),0.,1.);return length(g-h*t)-mix(r0,r1,t);}
/* The same shape as gel() in course.js: plain() comes first, and the mold's figure comes on top of it near the skin, the only place where it shows. */
float plain(vec3 p){float t=clamp((p.y-27.)/31.,0.,1.),top=clamp((p.y-52.5)/7.,0.,1.),w=(6.5+2.6*smoothstep(.32,.86,t))*sqrt(1.-top*top*.86),deep=(4.1+.5*smoothstep(.35,.8,t))*sqrt(1.-top*top*.5);
  vec2 q=abs(p.xz)/vec2(w,deep);float k=pow(q.x*q.x*q.x+q.y*q.y*q.y,1./3.),side=(k-1.)*min(w,deep)*.82,cap=abs(p.y-42.6)-15.8,a=max(side+1.2,0.),b=max(cap+1.2,0.),torso=min(max(side,cap)+1.2,0.)+length(vec2(a,b))-1.2;
  float head=(length(vec3(p.x/3.05,(p.y-65.4)/4.7,p.z/3.9))-1.)*3.05*.92,all=smin(smin(torso,rod(p,vec3(0.,55.,-.2),vec3(0.,62.,.2),2.5,2.2),1.6),head,1.1);
  if(uHold>.5){vec3 q3=vec3(abs(p.x),p.yz);all=smin(all,min(rod(q3,vec3(7.6,54.6,0.),vec3(12.4,58.6,.8),2.3,1.9),rod(q3,vec3(12.4,58.6,.8),vec3(11.2,71.5,1.2),1.9,1.5)),1.4);}return all;}
${MOLDED}
float gel(vec3 p){float d=plain(p);return d>1.5?d-${num(C.RISE)}:d<-2.?d:d-molded(p);}`;
  const FULL = `#version 300 es
out vec2 vQ;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vQ=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
  const SRC = {
    /* Everything that stands still, and the targets' stands, which move from room to room: uIn is one more than the room they are in. vK: what it is made of, its room, and how wide and high the face is. A door belongs to the room in front of it, but its far side is lit by the room behind, so that side goes up with the door one back. */
    rooms: [`#version 300 es
layout(location=0)in vec3 a;layout(location=1)in vec3 n;layout(location=2)in vec2 u;layout(location=3)in vec4 k;uniform mat4 uP,uM;uniform float uLift[6];uniform int uIn;invariant gl_Position;out vec3 vP;out vec3 vN;out vec2 vU;flat out vec4 vK;
void main(){vec4 p=uM*vec4(a,1.);if(k.x>4.5&&k.x<5.5)p.y+=uLift[int(k.y+.5)-(n.z>.5?1:0)]*7.15;vP=p.xyz;vN=mat3(uM)*n;vU=u;vK=vec4(k.x,uIn>0?float(uIn-1):k.y,k.zw);gl_Position=uP*p;}`,
    `${HEAD}in vec3 vP;in vec3 vN;in vec2 vU;flat in vec4 vK;out vec4 o;uniform vec3 uTone;uniform sampler2D uWorn;
float seam(vec2 u,vec2 s,float w){vec2 f=abs(fract(u/s-.5)-.5)*s,e=fwidth(u)*.8+.0005;vec2 k=(1.-smoothstep(vec2(w),vec2(w)+e,f))*min(vec2(1.),w*2./e+.15);return max(k.x,k.y);}
void main(){int kind=int(vK.x+.5),r=int(vK.y+.5);vec3 n=unit(vN),V=unit(uEye-vP),al=vec3(.3),em=vec3(0.);float ro=.8,f0=.04,wet=0.,cave=1.,dist=length(uEye-vP);vec2 u=vU,wh=vK.zw,dent=vec2(0.),pt=fwidth(u);
  /* the surface: broad stains, fine grain, and how it is dented */
  vec4 a1=texture(uWorn,u/5.7+vK.y*.37),a2=texture(uWorn,u/1.37+.5);float g=a1.r,fine=1./(1.+dist*.05);
  if(kind==0||kind==4){                                             /* concrete as it comes out of its forms: panels, the joints between them, and the cones of the ties that held them */
    vec2 P=vec2(6.,4.5);float own=hash(floor(u/P)+vK.y*3.1);al=vec3(.355,.348,.335)*(.60+.52*g+.20*own)*(.88+.24*a2.g);dent=(a1.ba-.5)*.30+(a2.ba-.5)*.55;ro=.78+.16*a2.g;
    vec2 f=(fract(u/P-.5)-.5)*P,e=pt*.8+.0008,j=(1.-smoothstep(vec2(.014),vec2(.014)+e,abs(f)))*min(vec2(1.),.028/e+.12),lip=sign(f)*smoothstep(vec2(.055),vec2(.014),abs(f))*smoothstep(vec2(.05),vec2(.01),pt);cave*=1.-.72*max(j.x,j.y);dent+=lip*.55;al*=1.+.16*smoothstep(.16,.02,min(abs(f.x),abs(f.y)));
    vec2 t=(fract(u/(P*.5))-.5)*P*.5;float d=length(t),pw=max(pt.x,pt.y),on=smoothstep(.088+pw,.088-pw,d);dent+=t/max(d,1e-3)*on*smoothstep(.030,.045,d)*1.5*smoothstep(.09,.02,pw);cave*=1.-on*mix(.62,.30,smoothstep(.04,.085,d));al=mix(al,al*1.12,smoothstep(.13,.09,d)*(1.-on));
    float run=texture(uWorn,vec2(u.x*.40,u.y*.030)).r;al*=1.-.34*smoothstep(.50,.85,run)*smoothstep(9.,3.,u.y);al*=mix(vec3(.62,.58,.54),vec3(1.),smoothstep(-.1,.8+.6*g,u.y));
    if(kind==0){float low=smoothstep(3.02,3.,u.y),bare=smoothstep(.74,.79,a2.r*.62+a1.g*.18+.24*a1.r+.10*smoothstep(1.1,.1,u.y)-.05);vec3 paint=mix(vec3(.050,.054,.062),uMood[r].rgb*.10+.02,.35)*(.85+.3*g);al=mix(al,paint,low*(1.-bare*.8));ro=mix(ro,.34+.2*g,low*(1.-bare));dent*=1.-.45*low;float line=smoothstep(.040,.022,abs(u.y-3.08));al=mix(al,uMood[r].rgb*.45+.04,line*.85*(1.-bare));}
    else{float band=smoothstep(3.02,3.,u.y)*step(.3,u.y),k=step(.5,fract((u.x+u.y)/1.1)),bare=smoothstep(.72,.78,a2.r*.62+a1.g*.18+.24*a1.r);al=mix(al,mix(vec3(.022),vec3(.62,.38,.03),k)*(.8+.3*g),band*(1.-bare*.85));ro=mix(ro,.45,band);}}
  else if(kind==1||kind==15){                                      /* sawn boards: a frame with the grain along each of its pieces, and boards behind it */
    vec2 e=min(u,wh-u);float edge=min(e.x,e.y);bool rim=kind==15||edge<.299,up=kind==1&&rim&&e.x<.299;vec2 w=up?u.yx:u;float b0=rim?0.:floor(w.y/.62),own=hash(vec2(b0+floor(e.x<.299?step(wh.x*.5,u.x)+3.:step(wh.y*.5,u.y)+7.),wh.x+wh.y*3.));w+=own*vec2(17.,5.);
    float wave=noise(vec2(w.x*.55,w.y*2.4))*2.6,ring=noise(vec2(w.x*.9,w.y*13.+wave)),fib=noise(vec2(w.x*2.6,w.y*58.))*smoothstep(.02,.006,max(pt.x,pt.y)),knot=length((fract(w/vec2(3.1,.9)+own)-.5)*vec2(3.1,.9)),eye=smoothstep(.10,.03,knot)*step(.35,own);float wood=clamp(ring*.62+fib*.30+.14*g,0.,1.);
    al=mix(vec3(.185,.106,.050),vec3(.47,.325,.180),wood)*(.80+.34*own);al=mix(al,vec3(.075,.040,.020),eye*.8);if(!rim){al*=.86;float b=(fract(u.y/.62)-.5)*.62,q=.31-abs(b);cave*=mix(.30,1.,smoothstep(.0,.014+pt.y,q));dent.y+=sign(b)*smoothstep(.035,.006,q)*.8*smoothstep(.05,.01,pt.y);float in1=edge-.30;cave*=mix(.42,1.,smoothstep(0.,.11,in1));}
    else if(kind==1){vec2 c=min(e,vec2(9.));float k=9.;if(max(c.x,c.y)<.30)k=min(length(c-vec2(.085,.085)),min(length(c-vec2(.215,.215)),k));float along=up?u.y:u.x,over=up?e.x:e.y;vec2 q=vec2((fract(along/1.15)-.5)*1.15,over-.15);if(max(c.x,c.y)>.45)k=min(k,length(q));float pw=max(pt.x,pt.y),on=smoothstep(.017+pw,.017-pw,k)*smoothstep(.05,.01,pw);al=mix(al,vec3(.20,.195,.19),on);f0=mix(f0,.4,on);ro=mix(ro,.45,on);al*=1.-.45*smoothstep(.055,.015,k)*(1.-on);vec2 j=abs(c-vec2(.30));float joint=up?1.:smoothstep(0.,.012+pw,abs(e.x-.30));cave*=mix(.45,1.,joint);}
    else{vec2 q=vec2(min(u.x,wh.x-u.x)-.12,abs(u.y-wh.y*.5)-.06);float pw=max(pt.x,pt.y),on=smoothstep(.017+pw,.017-pw,length(q))*smoothstep(.05,.01,pw);al=mix(al,vec3(.20),on);}
    al*=mix(vec3(.50,.47,.44),vec3(1.),smoothstep(-.05,.75+.5*g,vP.y))*(.84+.30*a1.r);dent+=(a2.ba-.5)*.30+vec2(0.);dent.y+=(fib-.5)*.10;ro=max(ro-.8,0.)+.66-.10*wood;}
  else if(kind==2){                                                /* the cabinet's top: dark wood under a worn lacquer */
    float wave=noise(vec2(u.x*.5,u.y*1.7))*2.2,ring=noise(vec2(u.x*.6,u.y*9.+wave)),fib=noise(vec2(u.x*2.,u.y*44.))*smoothstep(.02,.006,max(pt.x,pt.y));al=mix(vec3(.046,.024,.013),vec3(.165,.092,.046),ring*.66+fib*.34);float used=smoothstep(.50,.78,a1.r*.6+a2.r*.5);ro=mix(.20,.46,used)+.10*fib;f0=.045;dent=(a2.ba-.5)*.05;}
  else if(kind==3){float rust=smoothstep(.60,.78,a1.r*.7+a2.r*.42),scuff=smoothstep(.60,.72,texture(uWorn,vec2(u.x*.13,u.y*1.9)).r)*smoothstep(.40,.47,abs(fract(u.y/wh.y*3.)-.5));al=mix(vec3(.022,.075,.155)*(.85+.3*g),vec3(.17,.075,.028)*(.6+.8*a2.g),rust);al=mix(al,vec3(.33,.34,.35),scuff*(1.-rust)*.5);f0=mix(f0,.35,scuff*(1.-rust)*.5);ro=mix(.28+.2*a2.g,.85,rust);dent=(a2.ba-.5)*mix(.10,.8,rust);
    if(n.y<.5){al*=mix(vec3(.55,.5,.46),vec3(1.),smoothstep(0.,.5+.4*g,u.y));float tag=step(abs(u.y/wh.y-.5),.115)*step(abs(fract(u.x/(wh.x*3.1416))-.13),.075),ln=step(.5,fract(u.y*13.));al=mix(al,mix(vec3(.62,.60,.54),vec3(.10),ln*step(.3,noise(u*vec2(60.,13.)))*.8)*(.8+.3*g),tag*(1.-rust*.7));ro=mix(ro,.6,tag);}else cave*=mix(.55,1.,smoothstep(0.,.09,wh.x*.5-.05-length(u-wh*.5)));}
  else if(kind==5){                                                /* the steel door that goes up. Its panels are real; this is their paint */
    al=vec3(.150,.158,.170)*(.82+.36*g);float d=step(.5,fract((u.x+u.y)/1.)),band=smoothstep(.62,.60,abs(u.y-3.6)),bare=smoothstep(.72,.80,a2.r*.62+a1.g*.18+.24*a1.r);al=mix(al,mix(vec3(.020),vec3(.62,.38,.03),d)*(.75+.35*g),band*(1.-bare));vec2 S=vec2(1.9,1.2),q=(.5-abs(fract(u/S)-.5))*S;float in1=min(q.x,q.y);cave*=mix(.42,1.,smoothstep(.030,.052,in1));al*=1.-.22*smoothstep(.16,.05,in1)*a2.g;dent+=(a2.ba-.5)*.035;ro=.42+.14*a2.g;f0=.12;al*=mix(vec3(.62,.6,.57),vec3(1.),smoothstep(0.,1.1+g,u.y));}
  else if(kind==16){                                               /* gray paint baked onto steel, dulled where hands and carts have been */
    float worn2=smoothstep(.66,.80,a2.r*.6+a1.r*.42);al=vec3(.118,.124,.132)*(.86+.26*g);vec2 e=min(u,wh-u);float ed=min(e.x,e.y);al=mix(al,vec3(.30,.305,.31),worn2*smoothstep(.09,.0,ed)*.8);al*=1.-.18*smoothstep(.12,.02,ed);ro=mix(.40+.14*a2.g,.30,worn2);f0=.05;dent=(a2.ba-.5)*.055;}
  else if(kind==17){al=vec3(.36,.37,.38)*(.72+.40*a2.r);ro=.34+.18*a2.g;f0=.42;dent=(a2.ba-.5)*.05;}
  else if(kind==18){al=vec3(.36,.020,.014)*(.80+.34*g);ro=.26+.18*a2.g;f0=.045;dent=(a2.ba-.5)*.04;if(wh.x>.43&&wh.x<.45){vec2 e=min(u,wh-u);float ln=smoothstep(.018,.024,min(e.x,e.y))*(1.-smoothstep(.030,.036,min(e.x,e.y)));vec2 q=(u-wh*vec2(.42,.42));float can=step(abs(q.x),.055)*step(abs(q.y),.13)+step(abs(q.x-.03),.05)*step(abs(q.y-.155),.012)+step(abs(q.x-.085-(.12-q.y)*.10),.012)*step(abs(q.y-.08),.08);al=mix(al,vec3(.80),clamp(ln+can,0.,1.));}}
  else if(kind==19){al=vec3(.022,.022,.024)*(.8+.4*g);ro=.52;f0=.04;}
  else if(kind==20){al=vec3(.70,.685,.64)*(.90+.12*g);ro=.82;if(wh.x>.1){vec2 q=u-vec2(.07,.0);float row=u.y/.052,ln=smoothstep(.30,.22,abs(fract(row)-.5))*step(noise(vec2(u.x*42.,floor(row)*3.7)),.62)*step(.07,u.x)*step(u.x,wh.x-.07-.22*hash(vec2(floor(row),wh.x)))*step(.09,u.y)*step(u.y,wh.y-.18);al=mix(al,vec3(.10),ln*.75*smoothstep(.03,.01,max(pt.x,pt.y)));al=mix(al,vec3(.10),step(abs(u.y-wh.y+.10),.018)*step(.07,u.x)*step(u.x,wh.x*.62)*.8);}
    else{float row=u.y/.036;al=mix(al,vec3(.08),step(abs(fract(row)-.5),.20)*step(noise(vec2(u.x*70.,floor(row)*5.1+vP.x*3.+vP.z)),.55)*step(.02,u.x)*step(u.x,.26)*step(.01,u.y)*step(u.y,.10)*.8);}}
  else if(kind==7){                                                 /* a power-troweled floor: burnished, sawn into bays, damp in places */
    al=vec3(.205,.200,.190)*(.52+.62*g)*(.90+.2*a2.g);float s=seam(u,vec2(8.,8.),.012);cave*=1.-.80*s;vec4 R=uRoom[r];float e=min(u.x-R.x,R.y-u.x),bare=smoothstep(.55,.66,a2.r*.6+a1.g*.4),ln=smoothstep(.13,.115,abs(e-1.2))*step(1.1,min(u.y-R.z,R.w-u.y))*(1.-bare*.9);al=mix(al,uMood[r].rgb*.36+.05,ln*.75);
    wet=smoothstep(.47,.60,texture(uWorn,u*.050+vK.y*.21).r*.72+a1.r*.30);al*=1.-.50*wet;ro=mix(.30+.38*(1.-g)+.12*a2.g,.04,wet);dent=(a2.ba-.5)*.10*(1.-wet)+(a1.ba-.5)*mix(.05,.012,wet);}
  else if(kind==8){al=vec3(.150,.150,.152)*(.72+.4*g);vec2 S=vec2(4.),f=(fract(u/S-.5)-.5)*S;cave*=1.-.75*seam(u,S,.022);dent=sign(f)*smoothstep(vec2(.06),vec2(.02),abs(f))*.5+(a2.ba-.5)*.4;}
  else if(kind==9){em=vec3(.92,.96,1.)*(uMood[r].w*6.+.012)*uGlow;if(n.y<-.5){float x=u.x/wh.x,two=exp(-sq((x-.27)*6.5))+exp(-sq((x-.73)*6.5));em*=(.62+.52*two)*mix(1.,.86+.14*cos(u.x*251.),smoothstep(.03,.008,pt.x))*smoothstep(-.02,.05,min(u.y,wh.y-u.y)+.03);}al=vec3(.2);}   /* a ribbed cover, with the two tubes showing through it */
  else if(kind==10){float mid=max(dot(n,V),0.);em=(uMood[r].rgb*(2.6+2.6*mid)+vec3(.9,.86,.88)*mid*mid*mid*(uMood[r].w>0.?.9:.05))*uGlow;al=vec3(.1);}   /* glass, hottest down the middle */
  else if(kind==12){em=uSign[r].yzw*3.4;al=vec3(.05);}
  else if(kind==14){em=uTone*1.5;al=uTone*.3;}
  else{al=vec3(.13,.135,.145)*(.75+.5*g);ro=.30;f0=.30;}
  vec3 T=abs(n.y)>.8?vec3(1.,0.,0.):kind==3||kind==18?vec3(-n.z,0.,n.x):vec3(abs(n.z),0.,abs(n.x)),B=abs(n.y)>.8?vec3(0.,0.,1.):vec3(0.,1.,0.),N=unit(n-T*dent.x-B*dent.y);if(dot(N,V)<.02)N=unit(N+V*(.02-dot(N,V)));
  vec3 c=al*lightOn(vP,N,n,r,true)*cave+em;
  if(uGlow>0.&&em.x+em.y+em.z<=0.){vec3 d=reflect(-V,N);if(dot(d,n)<0.)d=unit(d-n*dot(d,n)*1.02);float nv=max(dot(N,V),.02),F=f0+(max(1.-ro,f0)-f0)*graze(nv),part=1.;vec3 body=vec3(0.);
    if(kind==7){int i0=int(uBoxN[r].x),i1=i0+int(uBoxN[r].y);vec3 iv=1./(d+vec3(lessThan(abs(d),vec3(1e-5)))*2e-5);for(int i=i0;i<i1;i++){vec3 t0=(uBoxA[i].xyz-vP)*iv,t1=(uBoxB[i].xyz-vP)*iv,mi=min(t0,t1),ma=max(t0,t1);float s0=max(max(mi.x,mi.y),max(mi.z,0.)),s1=min(ma.x,min(ma.y,ma.z)),soft=.02+s0*ro*ro*1.6,k=smoothstep(-soft*.2,soft,s1-s0)*(s1>0.?1.:0.);if(k<=0.)continue;int is=int(uBoxB[i].w+.5);vec3 tint=is==1?vec3(.24,.15,.08):is==2?vec3(.07,.07,.075):is==3?vec3(.03,.06,.10):is==9?vec3(.55,.28,.10):vec3(.24);body=mix(body,tint*(WHITE*uMood[r].w*.42+uMood[r].rgb*.16),k*part);part*=1.-k;}}   /* what stands on the floor hides the lamps in it, and shows in it */
    vec3 s=(seen(vP,d,r,ro)+tubes(vP,d,r,ro))*part+body;if(uFireC.x>0.){vec3 L=unit(uFire-vP);s+=uFireC*pow(max(dot(L,d),0.),mix(220.,12.,ro))*.9;}if(uBeamC.w>0.){vec3 L=unit(uBeam-vP);s+=uBeamC.rgb*pow(max(dot(L,d),0.),mix(400.,14.,ro))*.5*max(0.,dot(-L,uBeamD));}
    c+=s*F*corner(vP,n,uRoom[r])*cave;}
  o=vec4(far(c,vP,r)*uPre,1.);}`],
    /* Only how near everything is. It is drawn first, so that no wall behind another is ever coloured in. */
    depth: [null, `#version 300 es
precision mediump float;out vec4 o;void main(){o=vec4(0.);}`],
    /* The rooms' names, painted on their walls. */
    signs: [null, `${HEAD}in vec3 vP;in vec3 vN;in vec2 vU;flat in vec4 vK;out vec4 o;uniform sampler2D uNames;
void main(){int r=int(vK.y+.5);float a=smoothstep(.30,.42,texture(uNames,vec2(vU.x,(float(r)+1.-vU.y)/6.)).a*(.62+.60*noise(vP.xy*9.+vP.z)));if(a<.01)discard;vec3 n=normalize(vN),c=vec3(.80,.81,.83)*lightOn(vP,n,n,r,true);o=vec4(far(c,vP,r)*uPre*a,a);}`],
    /* A soft dark patch on the floor, under whatever stands there. */
    under: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec4 uAt[32];out vec2 vQ;flat out vec2 vH;void main(){vec4 t=uAt[gl_InstanceID];vec2 h=t.zw+1.;vQ=(a*2.-1.)*h;vH=t.zw;gl_Position=uP*vec4(t.x+vQ.x,.012,t.y+vQ.y,1.);}`,
    `#version 300 es
precision highp float;in vec2 vQ;flat in vec2 vH;out vec4 o;void main(){vec2 q=abs(vQ)-vH;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float k=smoothstep(.9,-.2,d);o=vec4(0.,0.,0.,.50*k*k);}`],
    /* The gel. The box around it is drawn, and each point of that box looks along its own line for the surface. uHitA: where a round went in, and how wide its channel is.
       uHitB: where it ended, and how long ago. uHitC: how far the gel was thrown aside, how deep that is, and 0 for a round, 1 for a cut, 2 for a thrust. uHitD: a cut's direction. */
    gel: [`#version 300 es
layout(location=0)in vec3 a;uniform mat4 uP,uW;uniform float uHold;out vec3 vL;void main(){vec3 lo=vec3(uHold>.5?-15.:-10.8,25.,-6.6),hi=vec3(uHold>.5?15.:10.8,uHold>.5?74.5:71.6,6.6);vL=mix(lo,hi,a);gl_Position=uP*(uW*vec4(vL,1.));}`,
    `${HEAD}in vec3 vL;out vec4 o;uniform mat4 uP,uW;uniform vec3 uFrom;uniform float uHold;uniform vec2 uR;uniform vec4 uHitA[${HITS}],uHitB[${HITS}],uHitC[${HITS}],uHitD[${HITS}],uJig;uniform int uHits,uIn;uniform sampler2D uPic;
${GEL}
vec3 sway(vec3 p){float k=max(0.,(p.y-27.)/40.);p.xz-=uJig.xy*k*k;p.x-=uJig.z*sin(p.y*.42+uJig.w)*k;return p;}
float dents(vec3 p,float d){for(int i=0;i<uHits;i++){float age=uHitB[i].w,b=uHitC[i].x;if(age>.5||b<=0.)continue;vec3 a=uHitA[i].xyz,h=uHitB[i].xyz-a;float l=length(h),t=clamp(dot(p-a,h)/(l*l),0.,1.),e=length(p-a-h*t),pk=exp(-sq((t*l-uHitC[i].y)/(l*.45+1.))),env=sin(min(age/.17,1.)*3.14159)*smoothstep(0.,.02,age)+.18*sin(age*60.)*exp(-age*9.);d-=b*.55*env*pk*exp(-e*e/(b*b*2.6+6.));}return d;}
/* map: the skin. core: the same without the figure on it, for the light inside, where nobody can tell and it costs a third less. */
float map(vec3 p){p=sway(p);return dents(p,gel(p));}float core(vec3 p){p=sway(p);return dents(p,plain(p));}
/* The nearest two lines come: x how far apart, y how far along the first, z how far along the second (0 to 1). */
vec3 near2(vec3 o1,vec3 d1,vec3 a,vec3 b,float most){vec3 h=b-a,w=o1-a;float B=dot(d1,h),C=dot(h,h),D=dot(d1,w),E=dot(h,w),den=max(C-B*B,1e-4),t=clamp((E-B*D)/den,0.,1.),s=clamp(t*B-D,0.,most);t=clamp((dot(o1+d1*s-a,h))/C,0.,1.);return vec3(length(o1+d1*s-a-h*t),s,t);}
vec3 e1_(vec3 u){return unit(cross(u,vec3(.02,1.,.05)));}vec3 e2_(vec3 u){return cross(u,e1_(u));}
void main(){vec3 rd=unit(vL-uFrom),lo=vec3(uHold>.5?-15.:-10.8,25.,-6.6),hi=vec3(uHold>.5?15.:10.8,uHold>.5?74.5:71.6,6.6),iv=1./(rd+vec3(lessThan(abs(rd),vec3(1e-5)))*2e-5),t0=(lo-uFrom)*iv,t1=(hi-uFrom)*iv;float a=max(max(min(t0.x,t1.x),min(t0.y,t1.y)),min(t0.z,t1.z)),b=min(min(max(t0.x,t1.x),max(t0.y,t1.y)),max(t0.z,t1.z)),t=max(a,1.),d=1.,px=2./(length(vec3(uP[0][1],uP[1][1],uP[2][1]))*uR.y),best=99.,tb=t;
  /* a ray that only just passes by covers part of a point: that keeps the outline smooth */
  for(int i=0;i<56;i++){d=map(uFrom+rd*t);float k=max(d,0.)/(t*px);if(k<best){best=k;tb=t;}if(d<.03||k<.25){best=0.;break;}if(t>b)break;t+=max(.05,d*.86);}float cov=1.-smoothstep(.35,1.25,best);if(cov<.12||tb>b)discard;t=tb;for(int i=0;i<3;i++)t+=clamp(map(uFrom+rd*t),-.05,.05);vec3 p=uFrom+rd*t;   // the walk ends just short of the skin, by a little more or less from ring to ring: the last steps close that, or the rings show like the grain of wood
 
  vec2 e=vec2(.09,-.09);vec3 n=unit(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx)),rr=refract(rd,n,.75);
  vec3 p1=p-n*.12;float thick=.25,q0=.12,st=.25;for(int j=0;j<16;j++){float q=-map(p1+rr*thick);if(q<0.&&j>0){float lo1=thick-st,hi1=thick,fl=max(q0,.002),fh=q;for(int m1=0;m1<3;m1++){thick=lo1+(hi1-lo1)*clamp(fl/(fl-fh),.05,.95);float f1=-map(p1+rr*thick);if(f1>0.){lo1=thick;fl=f1;}else{hi1=thick;fh=min(f1,-.0005);}}break;}q0=q;st=max(.34,q*.95);thick+=st;}
  vec3 wp=(uW*vec4(p,1.)).xyz,wn=unit(mat3(uW)*n),wv=unit(uEye-wp);vec4 cl=uP*vec4(wp,1.);gl_FragDepth=cl.z/cl.w*.5+.5;vec2 at=gl_FragCoord.xy/uR;vec3 off3=rr-rd;vec2 bend=vec2(dot(mat3(uW)*off3,unit(cross(vec3(0,1,0),-wv))),(mat3(uW)*off3).y)*12.;vec2 q2=clamp(at+bend*thick*.055/max(cl.w,1.)*vec2(uR.y/uR.x,1.),.002,.998);
  vec3 behind=(texture(uPic,q2).rgb*.4+texture(uPic,q2+vec2(.004,.003)).rgb*.2+texture(uPic,q2-vec2(.004,-.003)).rgb*.2+texture(uPic,q2+vec2(0.,-.005)).rgb*.2)/uPre;
  /* light comes in from the nearer lamp and from all round, is thrown about inside, and loses its blue (or its red) on the way: thin parts glow, the deep middle is darker */
  vec4 R=uRoom[uIn],M=uMood[uIn];vec2 l0=vec2(mix(R.x,R.y,uBars[uIn].x),8.7)-wp.xy,l1=vec2(mix(R.x,R.y,uBars[uIn].y),8.7)-wp.xy;vec3 L=unit(vec3(dot(l0,l0)<dot(l1,l1)?l0:l1,0.)),Li=unit(transpose(mat3(uW))*L);
  vec3 tint=uHold>.5?vec3(.46,.76,1.):vec3(1.,.86,.64),sig=uHold>.5?vec3(.120,.044,.016):vec3(.010,.030,.088),key=lightOn(wp,L,L,uIn,true),amb=(lit(wp,wn,uIn)+lit(wp,-wn,uIn))*.5,light=key*.45+amb*.6,in1=vec3(0.),T=vec3(1.),sum=sig+.030;float dx=thick/4.;
  if(uBeamC.w>0.||uFireC.x>0.)amb+=lamps(wp,wn)*.6;
  for(int j=0;j<4;j++){vec3 s=p1+rr*(float(j)+.5)*dx;float d0=max(-core(s),.04),d1=-core(s+Li*1.6),way=clamp(d0*1.6/max(d0-d1,.10),d0,15.);in1+=T*(key*1.25*exp(-sum*way)+amb*.95*exp(-(sig+.03)*d0))*tint*dx*.026;T*=exp(-sum*dx);}
  vec3 c=behind*exp(-(sig+.013)*thick)+in1;
  {float fold=clamp(1.+1.5*min(molded(sway(p)),0.),.3,1.);c=mix(c,tint*(uHold>.5?vec3(.80,.95,1.):vec3(1.,.88,.64))*(key*(max(dot(n,Li),0.)*.62+.05)+amb*.26)*fold,.20)*mix(1.,fold,.45);c*=mix(1.,.62,sq(1.-clamp(dot(n,-rd)*1.35,0.,1.)))*(M.w>.01?1.:1.55);}   /* its skin has gone a little cloudy: that is what shows the figure. Where the lamps are out it gathers what little light there is, so it stands out from the wall, in night vision too */
  /* the parts that count most, a denser gel set inside: the middle of the chest and the head */
  {vec3 s=sway(p);float dens=0.;for(int k=0;k<2;k++){vec3 cc=k==0?vec3(0.,50.,0.):vec3(0.,65.6,0.),ra=k==0?vec3(3.,6.,2.6):vec3(1.9,3.1,2.3),oo=(s-cc)/ra,dd=rr/ra;float A=dot(dd,dd),B=dot(oo,dd),D=B*B-A*(dot(oo,oo)-1.);if(D>0.){D=sqrt(D);float u=max(0.,(-B-D)/A),v=min(thick,(-B+D)/A);dens+=max(0.,v-u);}}vec3 cc=uHold>.5?vec3(.05,.24,.72):vec3(.92,.20,.022);c=mix(c,cc*(light*.85+.004),(1.-exp(-dens*.15))*.55);}
  /* what has gone through it */
  for(int k=0;k<uHits;k++){vec3 A=uHitA[k].xyz,B=uHitB[k].xyz,s=sway(p);float hole=uHitA[k].w,age=uHitB[k].w,len=length(B-A);vec3 bright=(light*1.05+.004)*vec3(1.,.96,.90);
    if(uHitC[k].z<.5){vec3 u=(B-A)/max(len,.1),m=near2(s,rr,A,B,thick);float at2=m.z*len,kind=uHitC[k].w,push=uHitC[k].x,peak=max(uHitC[k].y,.5),reach=push*(kind>1.5?.15:kind>.5?.36:.33);vec3 dim=sig*.8+.012,deep=exp(-dim*m.y);
      /* the channel closes behind the bullet to a thin, nearly straight line, a little wider where the gel was thrown aside. Around it the gel has split outward in sheets as thin as paper, cloudy and ragged at the rim: narrow where it went in, widest an inch or two deep, gone well before the end */
      if(m.x<reach*1.5+hole+.2){float bump=exp(-sq((at2-peak)/(peak*.8+.7))),r=hole*(.26+.30*bump)*(.82+.36*noise(vec2(at2*1.7+float(k)*7.,2.5)))*smoothstep(1.01,.94,m.z)+.012,core=smoothstep(r+.035,r*.55,m.x),line1=exp(-sq((m.x-r)/(.022+r*.22)));
        vec3 e1=unit(cross(u,vec3(.02,1.,.05))),e2=cross(u,e1);float milk=0.;
        for(int i=0;i<5;i++){float an=float(i)*.628+hash(vec2(float(k)*3.1+A.x,float(i)*1.7+A.y))*.5,cs=cos(an),sn=sin(an);vec3 w1=e1*cs+e2*sn,n1=e2*cs-e1*sn;float dn=dot(rr,n1);dn=abs(dn)<.03?(dn<0.?-.03:.03):dn;float tt=dot(A-s,n1)/dn;if(tt<0.||tt>thick)continue;vec3 q=s+rr*tt-A;float al=dot(q,u),ro=dot(q,w1),si=ro<0.?-1.:1.;ro*=si;if(al<0.||al>len)continue;
          float id=float(i)*3.7+si*11.+float(k)*5.,R2=reach*exp(-sq((al-peak)/(al<peak?peak*.62+.25:peak*.9+.6)))*(.30+1.0*noise(vec2(al*.85+id,id*.37)))*(.80+.40*noise(vec2(al*4.6-id,1.7)))*smoothstep(0.,.35,al);if(ro>R2||R2<.04)continue;
          float in1=smoothstep(R2,R2*.80,ro),fine=mix(.45,1.35,noise(vec2(al*9.+ro*2.2+id,ro*1.1+id))),lip=exp(-sq((ro-R2*.90)/(.018+.05*R2)));milk=1.-(1.-milk)*(1.-clamp((.085+.075/(.22+abs(dn)))*in1*fine+lip*.26,0.,.6)*exp(-.03*tt));}
        c=mix(c,bright*deep*1.10,milk*.88);c=mix(c,bright*deep*.98,exp(-sq(m.x/(r*2.2+reach*.35*bump+.03)))*.16);
        /* a light bullet at rifle speed comes apart: its pieces leave tracks of their own */
        if(kind>.5&&kind<1.5)for(int i=0;i<4;i++){float an=float(i)*1.57+hash(vec2(A.y+float(k),float(i)))*1.3,h1=hash(vec2(float(i)*2.3,A.x+float(k)));vec3 a1=A+u*peak*(.45+.3*h1),b1=a1+u*peak*(.7+.9*h1)+(e1*cos(an)+e2*sin(an))*reach*(.7+.7*h1),m1=near2(s,rr,a1,b1,thick);float t1=smoothstep(.055,.012,m1.x)*(1.-.5*m1.z);c=mix(c,bright*exp(-dim*m1.y),t1*.42);}
        c=mix(c,bright*deep*.42,core*.62);c+=bright*deep*line1*.20*smoothstep(1.02,.94,m.z);}
      if(age<.45&&push>0.){float env=sin(min(age/.17,1.)*3.14159),R1=push*env*(.35+.9*exp(-sq((at2-uHitC[k].y)/(len*.40+1.))));float sh=smoothstep(R1+.002,R1*.80,m.x);c=mix(c,c*.45+bright*.20,sh*.65);c+=bright*.30*exp(-sq((m.x-R1*.92)/(.12+R1*.06)))*step(.05,env);}
      /* only a small hole at the skin: it has drawn together again. Where a bullet came out it is a little torn */
      float mouth=length(s-A),h0=hole*.42+.03;c=mix(c,c*.10,smoothstep(h0+.05,h0*.7,mouth));c+=bright*.07*exp(-sq((mouth-h0-.07)/.045));if(uHitD[k].w>.5){vec3 g1=s-B;float mo=length(g1),ga=atan(dot(g1,e2_(u)),dot(g1,e1_(u))),h2=(hole*.62+.05)*(.75+.7*pow(noise(vec2(ga*2.2+float(k)*4.,3.)),2.));c=mix(c,c*.12,smoothstep(h2+.05,h2*.7,mo));c+=bright*.09*exp(-sq((mo-h2-.08)/.06));}
      else{vec3 bo=s-B;float bb=dot(bo,rr),dd=bb*bb-dot(bo,bo)+.045+hole*hole*.4;if(dd>0.&&-bb>0.&&-bb<thick){vec3 bn=unit(bo+rr*(-bb-sqrt(dd)));c=mix(c,(vec3(.72,.38,.20)*(light*(.35+.9*max(dot(bn,Li),0.))+.01))+key*pow(max(dot(reflect(rr,bn),Li),0.),20.)*.8,exp(bb*.05)*.95);}}}
    else{vec3 dir=unit(uHitD[k].xyz),dep=unit(B-A),nn=unit(cross(dir,dep));float half1=length(uHitD[k].xyz),dn=dot(rr,nn),tt=dot(A-s,nn)/(abs(dn)<.05?(dn<0.?-.05:.05):dn);vec3 h=s+rr*clamp(tt,0.,thick)-A;float u1=dot(h,dir)/half1,v1=dot(h,dep)/max(len,.1),off1=abs(dot(h,nn)),in2=smoothstep(1.02,.88,abs(u1))*smoothstep(1.04*sqrt(max(.01,1.-u1*u1*.8)),.80*sqrt(max(.01,1.-u1*u1*.8)),v1)*smoothstep(-.10,.02,v1);c=mix(c,bright*.95,in2*exp(-off1*3.)*.42*exp(-max(tt,0.)*.06));
      vec3 g=s-A;float gu=dot(g,dir)/half1,gv=abs(dot(g,nn)),open=(.045+.014*len)*sqrt(max(1e-3,1.-gu*gu));if(abs(gu)<1.&&abs(dot(g,dep))<2.4){c=mix(c,tint*.008*key,smoothstep(open,open*.45,gv)*.92);c+=bright*.16*exp(-sq((gv-open*1.3)/.05))*(1.-gu*gu);}}}
  /* its wet skin, and the far side of it, which shines back from inside */
  float nv=max(dot(wn,wv),0.),F=.028+.972*graze(nv);vec3 d3=reflect(-wv,wn);if(uBeamC.w>0.){vec3 l=unit(uBeam-wp);c+=uBeamC.rgb*pow(max(dot(l,d3),0.),220.)*1.2;}if(uFireC.x>0.){vec3 l=unit(uFire-wp);c+=uFireC*pow(max(dot(l,d3),0.),60.)*.6;}
  c=c*(1.-F)+(seen(wp,d3,uIn,.10)+tubes(wp,d3,uIn,.16))*F;c+=tubes(wp,unit(mat3(uW)*reflect(rr,vec3(0.,0.,rr.z>0.?-1.:1.))),uIn,.42)*.012*exp(-sig*thick*2.);o=vec4(far(c,wp,uIn)*uPre,cov);}`],
    /* Holes in what isn't gel. */
    marks: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec4 uAt[${MARKS}],uWay[${MARKS}];out vec2 vQ;flat out float vK;out vec3 vP;flat out vec3 vN;
void main(){vec4 t=uAt[gl_InstanceID],w=uWay[gl_InstanceID];vec3 n=w.xyz,s=normalize(abs(n.y)>.9?vec3(1,0,0):vec3(n.z,0.,-n.x)),v=cross(n,s);vQ=a*2.-1.;vK=w.w;vN=n;vP=t.xyz+n*.012+(s*vQ.x+v*vQ.y)*t.w;gl_Position=uP*vec4(vP,1.);}`,
    `${HEAD}in vec2 vQ;flat in float vK;in vec3 vP;flat in vec3 vN;out vec4 o;uniform int uIn;void main(){float r=length(vQ),a=atan(vQ.y,vQ.x),j=noise(vec2(a*2.2+vP.x*9.,vP.y*7.))*.34+noise(vec2(a*6.,vP.x*31.))*.18,rim=.62+j*.6;if(r>rim+.05)discard;vec3 chip=vK>.5&&vK<1.5?vec3(.62,.44,.25):vK>1.5?vec3(.42,.43,.46):vec3(.55,.55,.56);float hole=smoothstep(.30,.22,r);vec3 c=chip*(.55+.7*noise(vQ*7.+vP.xy*3.))*lightOn(vP,normalize(vN+vec3(vQ*.35,0.)),vN,uIn,true);c=mix(c,vec3(0.),hole);o=vec4(c*uPre,1.)*smoothstep(rim+.05,rim-.05,r);}`],
    /* What flies off: bits of gel, dust, splinters, sparks. And a puff. */
    bits: [`#version 300 es
uniform mat4 uP;uniform vec3 uAt,uWay;uniform vec4 uHow;uniform float uSize;out float vL;flat out float vS;float h(float n){return fract(sin(n*127.1+uHow.y*311.7)*43758.5453);}
void main(){float i=float(gl_VertexID),t=uHow.x;vec3 r=vec3(h(i),h(i+37.),h(i+71.))*2.-1.;float pace=mix(2.,13.,h(i+11.))*uHow.w;vec3 v=normalize(uWay*1.15+r)*pace,p=uAt+v*(1.-exp(-t*3.))/3.+vec3(0.,-16.*t*t*.6,0.);if(p.y<.03)p.y=.03;vL=clamp(1.-t/mix(.35,.9,h(i+5.)),0.,1.);vS=h(i+3.);gl_Position=uP*vec4(p,1.);gl_PointSize=clamp(uSize*mix(.03,.10,vS)/gl_Position.w,1.,40.);}`,
    `#version 300 es
precision highp float;in float vL;flat in float vS;uniform vec4 uHow;uniform vec3 uCol;uniform float uShow;out vec4 o;void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.||vL<=0.)discard;float k=smoothstep(1.,.3,r)*vL;o=vec4(pow(uCol*(.6+.8*vS),vec3(2.2))*uShow*k,k*uHow.z);}`],
    puff: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec3 uAt,uRight,uUp;uniform vec4 uHow;out vec2 vQ;void main(){vQ=a*2.-1.;gl_Position=uP*vec4(uAt+(uRight*vQ.x+uUp*vQ.y)*uHow.y,1.);}`,
    `${HEAD}in vec2 vQ;out vec4 o;uniform vec4 uHow;uniform vec3 uCol;void main(){float r=length(vQ),n=noise(vQ*2.2+uHow.z)*.6+noise(vQ*5.+uHow.z*3.)*.4,k=smoothstep(1.,.15,r+.45*(n-.5))*uHow.w;o=vec4(uCol*uPre*k,k);}`],
    /* A laser's dot, and its beam where night vision shows it. */
    dot: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec3 uAt,uRight,uUp;uniform float uSize;out vec2 vQ;void main(){vQ=a*2.-1.;gl_Position=uP*vec4(uAt+(uRight*vQ.x+uUp*vQ.y)*uSize,1.);gl_Position.z-=.0006*gl_Position.w;}`,
    `#version 300 es
precision highp float;in vec2 vQ;out vec4 o;uniform vec3 uCol;uniform float uShow;void main(){float r=length(vQ);if(r>1.)discard;o=vec4((uCol*(exp(-r*r*60.)*6.+exp(-r*5.)*.16*(1.-r))+vec3(4.)*exp(-r*r*220.))*uShow,0.);}`],
    ray: [`#version 300 es
uniform mat4 uP;uniform vec3 uA,uB;void main(){gl_Position=uP*vec4(gl_VertexID==0?uA:uB,1.);}`, `#version 300 es
precision highp float;uniform vec3 uCol;uniform float uShow;out vec4 o;void main(){o=vec4(uCol*uShow,0.);}`],
    /* Concrete close by, in one picture that repeats: red broad stains, green fine grain, blue and alpha which way it slopes, with the small holes air leaves in it. */
    worn: [FULL, `#version 300 es
precision highp float;in vec2 vQ;out vec4 o;float h1(vec2 p,float n){p=mod(p,n)+n*.13;p=fract(p*vec2(.1234,.4562)+p.yx*.071);p+=dot(p,p+45.32);return fract(p.x*p.y*17.);}
float pn(vec2 u,float n){vec2 p=u*n,i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i,n),h1(i+vec2(1,0),n),f.x),mix(h1(i+vec2(0,1),n),h1(i+vec2(1,1),n),f.x),f.y);}
float high(vec2 u){float v=pn(u,24.)*.9+pn(u,60.)*.35+pn(u,128.)*.12;for(int k=0;k<2;k++){float n=k==0?17.:39.;vec2 p=u*n,i=floor(p);for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){vec2 c=i+vec2(a,b);float q=h1(c+3.7,n);if(q>.30)continue;vec2 m=c+.25+.5*vec2(h1(c+9.1,n),h1(c+5.3,n));float r=.07+q*.55;v-=smoothstep(r,r*.4,length(p-m))*(k==0?1.1:.5);}}return v;}
void main(){vec2 u=vQ,e=vec2(1./512.,0.);float a=pn(u,4.)*.40+pn(u,9.)*.28+pn(u,19.)*.19+pn(u,41.)*.13,g=pn(u,70.)*.5+pn(u,150.)*.5;vec2 s=vec2(high(u+e)-high(u-e),high(u+e.yx)-high(u-e.yx));o=vec4(clamp((a-.5)*1.9+.5,0.,1.),clamp((g-.5)*1.5+.5,0.,1.),clamp(s*1.1+.5,0.,1.));}`],
    /* A room's picture of itself, laid out flat, blurred more on each level. */
    round: [FULL, `#version 300 es
precision highp float;in vec2 vQ;out vec4 o;uniform samplerCube uCube;uniform float uSoft;void main(){vec2 q=(vQ*1.02-.01)*2.-1.;vec3 d=vec3(q.x,1.-abs(q.x)-abs(q.y),q.y);float t=max(-d.y,0.);d.x+=d.x>=0.?-t:t;d.z+=d.z>=0.?-t:t;d=normalize(d);if(uSoft<=0.){o=vec4(textureLod(uCube,d,0.).rgb,1.);return;}
vec3 s=normalize(abs(d.y)>.9?vec3(1.,0.,0.):cross(vec3(0.,1.,0.),d)),u=cross(d,s),c=vec3(0.);float w=0.;for(int i=0;i<32;i++){float f=(float(i)+.5)/32.,a=float(i)*2.39996,r=sqrt(f)*uSoft,k=1.-f*.8;c+=min(textureLod(uCube,normalize(d+(s*cos(a)+u*sin(a))*r),max(0.,log2(uSoft*20.))).rgb,vec3(24.))*k;w+=k;}o=vec4(c/w,1.);}`],
    /* The film. Less than one step of noise, so that dark walls have no bands. */
    film: [FULL, tone => `#version 300 es
precision highp float;uniform sampler2D uPic;uniform float uOpen,uT;out vec4 o;${tone}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}void main(){vec2 q=gl_FragCoord.xy;o=vec4(tone(texelFetch(uPic,ivec2(q),0).rgb*uOpen)+(h1(q+fract(uT)*61.)+h1(q*1.37+fract(uT)*37.)-1.)*.0052,1.);}`],
  };
  SRC.depth[0] = SRC.signs[0] = SRC.rooms[0];
  const kit = {}, WHOLE = new Set(['uNames', 'uPic', 'uHits', 'uIn', 'uEnv', 'uWorn', 'uCube']), UNIT = { uEnv: 5, uWorn: 6, uCube: 7 }; let asked = null;
  /** The film the contract's places are seen through, or show.js's own copy of it. HALF: a kind of picture that holds light brighter than white, where there is one. */
  let film = null; const tone = () => film ??= root.Stage?.toneGLSL ?? Show.toneGLSL, HALF = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : 0, HDR = HALF || gl.RGB10_A2, OPEN = 1.75;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  /** Asks for every program at once, off the page's own thread where the browser can. True once they are there. */
  function ask() { asked ??= Object.entries(SRC).map(([k, s]) => [k, Show.begin(s[0], typeof s[1] === 'function' ? s[1](tone()) : s[1])]); if (!(Show.askHere?.(tone()) ?? true)) return false; if (root.Fx?.ask && !root.Fx.ask(AIR)) return false; if (parallel && asked.some(([k, p]) => !kit[k] && !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) return false; const next = asked.find(([k]) => !kit[k]); if (next) kit[next[0]] = Show.program(null, null, next[1]); return asked.every(([k]) => kit[k]); }
  /** The light of these rooms as Fx.draw wants it: "glsl" at the top of e_stage.js in the stage says what each part is for. */
  const AIR = `uniform vec3 uEye,uAll,uWayOf;uniform float uPre;uniform vec4 uPA[4],uPC[4],uLA[2],uLD[2];uniform vec3 uLC[2],uFog;vec3 air(vec3 p){return uAll;}vec3 side(vec3 p){return uWayOf;}vec3 haze(vec3 c,vec3 p){return mix(c,uFog,1.-exp(-length(uEye-p)*.0045))*uPre;}
void extra(vec3 p,vec3 n,vec3 v,float a,vec3 f0,inout vec3 dif,inout vec3 spe){for(int i=0;i<6;i++){vec3 l=(i<4?uPA[i].xyz:uLA[i-4].xyz)-p,c;float d2=dot(l,l);l/=sqrt(d2+.02);if(i<4)c=uPC[i].rgb/(d2+.15);else{float k=max(dot(-l,uLD[i-4].xyz),0.);c=uLC[i-4]*(exp(-(1.-k)*uLD[i-4].w)+.13*smoothstep(.80,.93,k))/(1.+d2*.0035);}if(c.r+c.g+c.b<=0.)continue;dif+=c*max(dot(n,l)*.9+.1,0.);vec3 h=l+v;float nh=clamp(dot(n,h)/sqrt(max(dot(h,h),1e-8)),0.,1.),q=max(nh*nh*(a*a-1.)+1.,1e-4);spe+=c*f0*min(a*a/(q*q)*.25,40.)*max(dot(n,l),0.);}}`;
  function tell(u, values) { for (const [k, v] of Object.entries(values)) { const at = u[k] ?? u[`${k}[0]`]; if (at == null || v == null) continue; if (WHOLE.has(k)) gl.uniform1i(at, v); else if (typeof v === 'number') gl.uniform1f(at, v); else if (v.many) gl[`uniform${v.many}fv`](at, v.list); else if (v.length === 16) gl.uniformMatrix4fv(at, false, v); else gl[`uniform${v.length}fv`](at, v); } }
  const use = (name, values) => { const { p, u } = kit[name]; gl.useProgram(p); tell(u, UNIT); tell(u, values); return u; }, all = (many, list) => ({ many, list: new Float32Array(list) });

  /* ---------- the shapes ---------- */
  function mesh(data, sizes) { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); const wide = sizes.reduce((a, c) => a + c); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, wide * 4, o * 4); o += n; }); gl.bindVertexArray(null); return { vao, n: data.length / wide, b }; }
  const drop = m => { if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.b); } };
  /** The whole course as one mesh, the targets' stand as another, and what stands where. course.js makes the shapes, so that they can be checked without a screen. */
  function build(course) {
    const { parts, signs, stand, stands } = C.shapes(course), wide = [3, 3, 2, 4]; let first = 0; const spans = parts.map(p => { const n = p.length / 12, s = [first, n]; first += n; return s; }), whole = new Float32Array(first * 12); let o = 0; for (const p of parts) { whole.set(p, o); o += p.length; }
    return { rooms: mesh(whole, wide), spans, signs: mesh(signs, wide), stand: mesh(stand, wide), stands };
  }
  const CUBE = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]].flatMap(f => [0, 1, 2, 0, 2, 3].flatMap(i => [f[i] >> 2 & 1, f[i] >> 1 & 1, f[i] & 1])); let shared = null;
  const shapes = () => shared ??= { cube: mesh(CUBE, [3]), quad: mesh([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1], [2]), none: gl.createVertexArray() };
  /** Each room's number and name, painted on its wall. */
  function names(course) { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 6 * 400; const g = cv.getContext('2d'), font = getComputedStyle(document.querySelector('h1, h2') ?? document.body).fontFamily; g.fillStyle = '#fff'; g.textAlign = 'center'; course.rooms.forEach((r, i) => { g.font = `700 230px ${font}`; g.fillText(i + 1, 512, i * 400 + 215); g.font = `600 104px ${font}`; g.fillText(r.name.toUpperCase(), 512, i * 400 + 345, 980); }); const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); return t; }

  /* ---------- the camera ---------- */
  /** Where you look, as three directions. yaw: to the right. pitch: up. */
  function facing(yaw, pitch, roll = 0) { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), ahead = [sy * cp, sp, cy * cp], r0 = [cy, 0, -sy], u0 = [-sy * sp, cp, -cy * sp], c = Math.cos(roll), s = Math.sin(roll); return { ahead, right: r0.map((v, i) => v * c + u0[i] * s), up: u0.map((v, i) => v * c - r0[i] * s) }; }
  function lens(at, { right, up, ahead }, fx, fy, cx, cy, n = .12, f = 420) { const A = (f + n) / (f - n), B = -2 * f * n / (f - n), o = new Float32Array(16), e = d => -(d[0] * at[0] + d[1] * at[1] + d[2] * at[2]), r = e(right), u = e(up), a = e(ahead); for (let i = 0; i < 3; i++) { o[i * 4] = fx * right[i] + cx * ahead[i]; o[i * 4 + 1] = fy * up[i] + cy * ahead[i]; o[i * 4 + 2] = A * ahead[i]; o[i * 4 + 3] = ahead[i]; } o[12] = fx * r + cx * a; o[13] = fy * u + cy * a; o[14] = A * a + B; o[15] = a; return o; }
  /** From a target's own place to the rooms, and how it is turned. by: 1/12 for its gel, measured in inches, 1 for its stand, in feet. */
  function placed(t, by) { const o = C.world(t, [0, 0, 0]), m = new Float32Array(16); [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((e, i) => { const p = C.world(t, e.map(v => v * 12)); for (let k = 0; k < 3; k++) m[i * 4 + k] = (p[k] - o[k]) * by; }); m[12] = o[0]; m[13] = o[1]; m[14] = o[2]; m[15] = 1; return m; }
  const STILL = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  /* ---------- a course on the screen ---------- */
  let pic = null, worn = null;
  /** The picture a frame is drawn into, in linear light and with four samples a point, and the same with one: the gel looks through that, and the film is made from it. */
  function sheet(w, h) {
    if (pic?.w === w && pic.h === h) return pic; away(); const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, HDR, w, h); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    const flat = gl.createFramebuffer(), full = gl.createFramebuffer(), color = gl.createRenderbuffer(), deep = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, full); const many = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, HDR, gl.SAMPLES)?.[0] ?? 0);
    for (const [b, how, at] of [[color, HDR, gl.COLOR_ATTACHMENT0], [deep, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, many, how, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); } gl.bindRenderbuffer(gl.RENDERBUFFER, null); return pic = { t, flat, full, color, deep, w, h };
  }
  function away() { if (!pic) return; gl.deleteTexture(pic.t); for (const f of [pic.flat, pic.full]) gl.deleteFramebuffer(f); for (const r of [pic.color, pic.deep]) gl.deleteRenderbuffer(r); pic = null; }
  const grab = ([x0, y0, x1, y1]) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, pic.full); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pic.flat); gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, pic.full); };
  /** The concrete, made once. */
  function rough() { if (worn) return worn; const N = 512, t = gl.createTexture(), f = gl.createFramebuffer(), sharp = gl.getExtension('EXT_texture_filter_anisotropic'); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, N, N); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, N, N); plain(); use('worn', {}); gl.bindVertexArray(shapes().none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteFramebuffer(f); return worn = t; }
  const plain = () => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); };
  /* The six ways a room's picture is taken: ahead, right, up. */
  const SIDES = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];

  /* ---------- the same light, worked out here ---------- for the weapon, the hands and what flies about */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], lum = c => c[0] * .3 + c[1] * .5 + c[2] * .2, PALE = [.86, .93, 1];
  const tubeOn = (p, n, l, a, b) => { const x = l[0] - p[0], y = l[1] - p[1], h = x * x + y * y + .05, u = a - p[2], v = b - p[2], ra = Math.sqrt(h + u * u), rb = Math.sqrt(h + v * v); return Math.max(0, (n[0] * x + n[1] * y) / h * (v / rb - u / ra) + n[2] * (1 / ra - 1 / rb)); };
  function cutOn(s, n, l, a, b, q) { const d = [l[0] - s[0] || 1e-4, l[1] - s[1] || 1e-4]; let s0 = 0, s1 = 1; for (let k = 0; k < 2; k++) { const e = (q[k] - s[k]) / d[k], f = (q[4 + k] - s[k]) / d[k]; s0 = Math.max(s0, Math.min(e, f)); s1 = Math.min(s1, Math.max(e, f)); } if (s1 <= s0) return 0; s0 = Math.max(s0, 1e-3); s1 = Math.max(s1, 1e-3); const at = (v, far) => clamp(s[2] + (v - s[2]) / (far ? s0 : s1), a, b), A = at(q[2], q[2] < s[2]), B = at(q[6], q[6] > s[2]); return B <= A ? 0 : Math.min(1, (s1 - s0) * Math.hypot(...d) / .3) * q[3] * tubeOn(s, n, l, A, B); }
  /** Where a target is on the screen, in pixels, with a margin for how far gel bends what is behind it. */
  function onScreen(P, W, wide, [cw, ch]) {
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1; for (let i = 0; i < 8; i++) { const p = [i & 1 ? wide : -wide, i & 2 ? 75 : 25, i & 4 ? 7 : -7], q = [0, 1, 2].map(k => W[k] * p[0] + W[4 + k] * p[1] + W[8 + k] * p[2] + W[12 + k]), c = [0, 1, 3].map(k => P[k] * q[0] + P[4 + k] * q[1] + P[8 + k] * q[2] + P[12 + k]); if (c[2] < .2) return [0, 0, cw, ch]; x0 = Math.min(x0, c[0] / c[2]); x1 = Math.max(x1, c[0] / c[2]); y0 = Math.min(y0, c[1] / c[2]); y1 = Math.max(y1, c[1] / c[2]); }
    const m = (x1 - x0) * .22 + .01, n = (y1 - y0) * .10 + .01, px = (v, s) => Math.max(0, Math.min(s, Math.round((v * .5 + .5) * s))); return [px(x0 - m, cw), px(y0 - n, ch), px(x1 + m, cw), px(y1 + n, ch)];
  }
  /** Neon for each room, as the page's own weapon types have. */
  const HUES = ['#ff2a4d', '#2cc8ff', '#e3b34c', '#a56bff', '#2dffb5', '#ff9a1f'];
  function open(course) {
    const made = build(course), text = names(course), count = course.rooms.length, hues = course.rooms.map((r, i) => HUES[i % HUES.length]), rgb = hues.map(Show.rgb), rooms = all(4, course.rooms.flatMap(r => [r.x0, r.x1, r.z0, r.z1])), bars = all(2, course.rooms.flatMap(r => r.bars));
    /* every lamp as the weapon's light wants it, in rows as the stage has them: its ends, how thick, its kind (1: a tube), its color, its group and the way it points */
    const moods = course.rooms.map((r, i) => ({ c: rgb[i].map(v => v * (r.dark ? .035 : 1)), w: r.dark ? 0 : .72 })), rows = course.rooms.flatMap((r, i) => { const a = r.z0 + 1.5, b = r.z1 - 1.5, row = (x, y, thick, c, long) => [x, y, a, thick, x, y, b, 1, ...c.map(v => v * long * 2 / Math.PI), 0, 0, -1, 0, 0]; return [...(r.dark ? [] : r.bars.map(k => row(mix(r.x0, r.x1, k), 8.7, .22, PALE.map(v => v * moods[i].w * 1.40), b - a))), ...[r.x0 + .3, r.x1 - .3].map(x => row(x, 8.45, .05, moods[i].c.map(v => v * (r.dark ? 1.5 : .22)), b - a))]; });
    const roomOf = (x, z) => C.roomAt ? C.roomAt(course, z) : Math.max(0, course.rooms.findIndex(r => z < r.z1 + C.THICK)), four = f => new Float32Array(course.rooms.flatMap(f)), low = four(r => [r.x0, 0, r.z0, 0]), top = four(r => [r.x1, 9, r.z1, 0]), mid = four(r => [(r.x0 + r.x1) / 2, 5, (r.z0 + r.z1) / 2, 1 / ENV]), gain = new Float32Array(count * 4).fill(1);
    /** The light at one place, in twelve numbers: from all around, and how much more from x, y and z, each red, green, blue. */
    function airAt(p, open = []) {
      const i = clamp(roomOf(p[0], p[2]), 0, count - 1), r = course.rooms[i], M = moods[i], a = r.z0 + 1.5, b = r.z1 - 1.5, q = [clamp(p[0], r.x0 + .1, r.x1 - .1), p[1], clamp(p[2], r.z0, r.z1)], l = [mix(r.x0, r.x1, r.bars[0]), mix(r.x0, r.x1, r.bars[1]), r.x0 + .3, r.x1 - .3].map((x, k) => [x, k < 2 ? 8.7 : 8.45]), by = [l[2], l[3]].map(t => { const e = ((t[0] - q[0]) ** 2 + (t[1] - q[1]) ** 2) / 9; return 1 / (1 + e * e); }), six = [];
      for (let k = 0; k < 3; k++) for (const s of [1, -1]) { const n = [0, 0, 0]; n[k] = s; const w = l.map((t, e) => { if (e < 2 && !M.w) return 0; let v = tubeOn(q, n, t, a, b); for (const c of made.stands[i]) if (e < 2 || c[5] > 8) v -= cutOn(q, n, t, a, b, c); return Math.max(0, v); }), dn = k === 1 ? -s : 0; six.push([0, 1, 2].map(c => PALE[c] * M.w * (1.40 * (w[0] + w[1]) + .104 + .078 * Math.max(dn, 0) - .012 * dn) + M.c[c] * (1.5 * (w[2] * by[0] + w[3] * by[1]) + (M.w ? .010 : .052)) + .0035)); }
      const o = new Float32Array(12); for (let c = 0; c < 3; c++) { o[c] = six.reduce((s, e) => s + e[c], 0) / 6; for (let k = 0; k < 3; k++) o[3 + k * 3 + c] = (six[k * 2][c] - six[k * 2 + 1][c]) / 2; } return o;
    }
    /** The same as Stage.light gives it: what a white card there gives back, and where most of the light comes from. */
    function lightAt(p) { const A = airAt(p), way = [0, 1, 2].map(k => lum([A[3 + k * 3], A[4 + k * 3], A[5 + k * 3]])), all = lum(A), l = Math.hypot(...way) || 1, m = Math.min(1, l / (all + 1e-5)), d = way.map(v => v / l); return { c: [0, 1, 2].map(c => A[c] + Math.max(0, A[3 + c] * d[0] + A[6 + c] * d[1] + A[9 + c] * d[2])), from: p.map((v, k) => v + d[k] * 8), way: d.map(v => v * m), much: 1 }; }
    course.rooms.forEach((r, i) => { gain[i * 4 + 3] = lum(airAt([(r.x0 + r.x1) / 2, 5, (r.z0 + r.z1) / 2])); });
    /* each room's picture of itself, for whatever shines: one a frame while you read the first sheet, yours first */
    const env = gl.createTexture(), taken = new Set(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, env); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, HDR, ENV, ENV, count); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, x);
    function take(i, base) {
      taken.add(i); const cube = gl.createTexture(), f = gl.createFramebuffer(), deep = gl.createRenderbuffer(), W = ENV, at = [...mid.subarray(i * 4, i * 4 + 3)], first = Math.max(0, i - 1), from = made.spans[first][0], n = made.spans[i][0] + made.spans[i][1] - from;
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(W) + 1, HDR, W, W); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, deep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, W); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
      plain(); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.viewport(0, 0, W, W); gl.clearColor(0, 0, 0, 1); gl.bindVertexArray(made.rooms.vao); const set = stands([i], []);
      SIDES.forEach(([ahead, right, up], s) => { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + s, cube, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); use('rooms', { ...base, ...set, uP: lens(at, { ahead, right, up }, 1, 1, 0, 0), uEye: at, uM: STILL, uLift: all(1, course.rooms.map(() => 0)), uIn: 0, uTone: [0, 0, 0], uGlow: 0, uPre: 1, uFireC: [0, 0, 0], uBeamC: [0, 0, 0, 0] }); gl.drawArrays(gl.TRIANGLES, from, n); });   // without the lamps themselves: they are worked out one by one, and are sharper than this
      gl.activeTexture(gl.TEXTURE7); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(deep); plain(); gl.bindVertexArray(shapes().none);
      for (let l = 0; l < 6; l++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, env, l, i); gl.viewport(0, 0, W >> l, W >> l); use('round', { uSoft: [0, .10, .24, .48, .85, 1.3][l] }); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.deleteFramebuffer(f); gl.deleteTexture(cube); gl.bindVertexArray(null); gl.clearColor(0, 0, 0, 0);
    }
    /** What throws shadows now, room by room: what stands there, and the targets, which let some light through. */
    function stands(rooms, targets) { const A = new Float32Array(BOXES * 4), B = new Float32Array(BOXES * 4), N = new Float32Array(12); let n = 0; for (const i of rooms) { N[i * 2] = n; for (const q of [...made.stands[i], ...targets.filter(t => t.room === i).map(t => { const m = placed(t, 1 / 12), w = t.hold ? 12 : 8.6, x = Math.abs(m[0]) * w + Math.abs(m[8]) * 4.4, z = Math.abs(m[2]) * w + Math.abs(m[10]) * 4.4; return [m[12] - x, 2.25, m[14] - z, .62, m[12] + x, t.hold ? 5.9 : 5.0, m[14] + z, 9]; })]) { if (n >= BOXES) break; A.set(q.slice(0, 4), n * 4); B.set(q.slice(4), n * 4); n++; } N[i * 2 + 1] = n - N[i * 2]; } return { uBoxA: { many: 4, list: A }, uBoxB: { many: 4, list: B }, uBoxN: { many: 2, list: N } }; }
    /**
     * One frame. f: { w, h, t, eye, yaw, pitch, roll, F, c, room, open, clear, light, fire, beam, laser, marks, bits, puffs, thing, sight, night, flash, shut }
     * open: how far each door is up. clear: which rooms are done. light: how wide your eyes have opened. thing: the weapon, for show.js. sight: what Film.sighted takes.
     */
    /** Whether any part of a target can be seen past the walls: fifteen places on it, out to a little past its edges. One that could a moment ago still counts, so nothing flickers at a corner. */
    let lastT = 0; const last = new Map(), SPOTS = [-10.5, 0, 10.5].flatMap(x => [2, 34, 50, 60, 69].map(y => [x, y, 0]));
    function inSight(t, f) { if (SPOTS.some(p => C.clear(course, f.eye, C.world(t, p), f.open))) { last.set(t, f.t); return true; } return f.t >= (last.get(t) ?? -9) && f.t - (last.get(t) ?? -9) < .25; }
    function draw(cv, f) {
      const { w, h } = f, asp = w / h, way = facing(f.yaw, f.pitch, f.roll), [cx, cy] = f.c ?? [0, 0], P = lens(f.eye, way, f.F / asp, f.F, cx, cy), S = shapes(), none = [0, 0, 0];
      const base = { uP: P, uEye: f.eye, uRoom: rooms, uBars: bars, uMood: all(4, course.rooms.flatMap((r, i) => [...rgb[i].map(v => v * (r.dark ? .035 : 1) * (1 + .30 * (f.beat ?? 0))), r.dark ? 0 : .72])), uSign: all(4, course.rooms.flatMap((r, i) => [r.out, ...(f.clear[i] ? [.10, 1, .42] : [1, .10, .06]).map(v => v * (r.dark ? .16 : .55))])), uT: f.t % 97, uFire: f.fire?.at ?? none, uFireC: f.fire?.c ?? none, uBeam: f.beam?.at ?? none, uBeamD: f.beam?.dir ?? way.ahead, uBeamC: f.beam ? [...f.beam.c, f.beam.tight ?? 260] : [0, 0, 0, 0] };
      // rooms you can see into: this one, and on through every open door. Then the targets in them that no wall hides, as gel is the dearest thing to draw
      let lo = f.room, hi = f.room; while (lo > 0 && f.open[lo - 1] > 0) lo--; while (hi < course.rooms.length - 1 && f.open[hi] > 0) hi++; lo = Math.max(lo, f.room - 2); hi = Math.min(hi, f.room + 2);
      const ahead = i => { const r = course.rooms[i]; return [r.x0, r.x1].some(x => [r.z0, r.z1 + C.THICK].some(z => [0, C.TALL].some(y => dot([x - f.eye[0], y - f.eye[1], z - f.eye[2]], way.ahead) > -.2))); }; while (lo < f.room && !ahead(lo)) lo++; while (hi > f.room && !ahead(hi)) hi--;   // not the ones that lie behind you
      const list = course.targets.filter(t => t.room >= lo && t.room <= hi).map(t => ({ t, far: (t.x + t.slide - f.eye[0]) ** 2 + (t.z - f.eye[2]) ** 2 })).filter(({ t, far }) => { const a = [t.x + t.slide - f.eye[0], 3.5 - f.eye[1], t.z - f.eye[2]], z = a[0] * way.ahead[0] + a[1] * way.ahead[1] + a[2] * way.ahead[2]; return z > -4 && far < 1e5 && inSight(t, f); }).sort((a, b) => b.far - a.far);
      const ex = OPEN * (f.light ?? 1), pre = HALF ? 1 : Math.min(ex, 4) * .4, dt = clamp(f.t - lastT, 0, .05), small = Math.min(w, h) < 900 && matchMedia('(pointer: coarse)').matches; lastT = f.t; const shots = f.fire ? [{ at: f.fire.at, c: f.fire.c.map(v => v * 9 / 25) }] : [], lights = f.beam ? [{ at: f.beam.at, dir: f.beam.dir ?? way.ahead, c: f.beam.c.map(v => v * 2.6), tight: f.beam.tight ?? 260 }] : [], here = airAt(f.eye);
      Object.assign(base, { uPre: pre, uGlow: 1, uShow: 1.5 * pre / ex }, stands(course.rooms.map((r, i) => i).filter(i => i >= lo && i <= hi).sort((a, b) => Math.abs(a - f.room) - Math.abs(b - f.room)), course.targets));
      const room = () => {
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, rough()); if (taken.size < count) { const i = taken.has(f.room) ? course.rooms.findIndex((r, k) => !taken.has(k)) : f.room; take(i, base); } gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, env);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sheet(w, h).full); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, text);
        const from = made.spans[lo][0], many = made.spans[hi][0] + made.spans[hi][1] - from, still = { uP: P, uM: STILL, uLift: all(1, course.rooms.map((r, i) => f.open[i] ?? 0)) };
        gl.bindVertexArray(made.rooms.vao); gl.colorMask(false, false, false, false); use('depth', still); gl.drawArrays(gl.TRIANGLES, from, many); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL);
        const u = use('rooms', { ...base, ...still, uIn: 0, uTone: none }); gl.drawArrays(gl.TRIANGLES, from, many); gl.depthFunc(gl.LESS);
        gl.bindVertexArray(made.stand.vao); for (const { t } of list) { tell(u, { uM: placed(t, 1), uIn: t.room + 1, uTone: t.hold ? [.05, .30, 1] : t.down ? [.05, .9, .35] : [1, .16, .03] }); gl.drawArrays(gl.TRIANGLES, 0, made.stand.n); }
        gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use('signs', { ...base, ...still, uNames: 0 }); gl.bindVertexArray(made.signs.vao); gl.drawArrays(gl.TRIANGLES, 0, made.signs.n); const dark = list.map(({ t }) => [t.x + t.slide, t.z, .5, .4]).slice(0, 32); if (dark.length) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(S.quad.vao); use('under', { ...base, uAt: all(4, dark.flatMap(b => b.slice(0, 4))) }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, dark.length); }
        const m = f.marks.slice(-MARKS); if (m.length) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(S.quad.vao); use('marks', { ...base, uIn: f.room, uAt: all(4, m.flatMap(x => [...x.at, x.size])), uWay: all(4, m.flatMap(x => [...x.way, x.kind])) }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, m.length); }
        gl.depthMask(true); gl.disable(gl.BLEND);
        if (list.length) {
          gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, false); gl.bindVertexArray(S.cube.vao); let copies = 0; const over = (a, b2) => a[0] < b2[2] && b2[0] < a[2] && a[1] < b2[3] && b2[1] < a[3], spots = list.map(x => onScreen(P, placed(x.t, 1 / 12), x.t.hold ? 15 : 11, [w, h])), union = l => l.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]), again = spots.findLastIndex((q, i) => spots.slice(0, i).some(p => over(p, q)));   // the screen is copied once, and once more before the nearest one that stands in front of another
          let n = -1;
          for (const { t } of list) {
            const W = placed(t, 1 / 12), r = spots[++n]; if (r[2] - r[0] < 2 || r[3] - r[1] < 2) continue; if (!copies || n === again) { const q = copies ? r : union(spots); if (q[2] > q[0] && q[3] > q[1]) grab(q); copies++; } const from = C.local(t, f.eye, [0, 0, 1]).from, hits = t.hits.slice(-HITS), v = k => all(4, hits.length ? hits.flatMap(k) : [0, 0, 0, 0]);   // the far faces are drawn, so a target you stand against still shows
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pic.t); use('gel', { ...base, uW: W, uFrom: from, uHold: t.hold ? 1 : 0, uR: [w, h], uPic: 0, uIn: t.room, uHits: hits.length, uJig: t.jig ?? [0, 0, 0, 0], uHitA: v(x => [...x.at, x.wound.hole]), uHitB: v(x => [...x.end, f.t - x.when]), uHitC: v(x => [x.wound.burst, x.wound.peak, x.cut ? x.thrust ? 2 : 1 : 0, { breaks: 1, ball: 2 }[x.wound.how] ?? 0]), uHitD: v(x => x.cut ? [...x.cut, 0] : [0, 0, 0, x.out ? 1 : 0]) }); gl.drawArrays(gl.TRIANGLES, 0, S.cube.n);
          }
          gl.disable(gl.CULL_FACE); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, true);
        }
        if (f.fx && root.Fx?.draw) {                                 // casings, holes, smoke and dust: "Fx.draw" at the top of e_stage.js in the stage says what it gets
          gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindVertexArray(null); const l = lightAt(f.eye), m = .12 / ex, fog = [0, 1, 2].map(k => moods[f.room].c[k] * (moods[f.room].w ? .004 : .02) + PALE[k] * .030 * moods[f.room].w), wide = (n, list) => { const o = new Float32Array(n * 4); list.slice(0, n).forEach((v, i) => o.set(v, i * 4)); return o; };
          root.Fx.draw(f.fx, { uP: P, eye: f.eye, right: way.right, up: way.up, ahead: way.ahead, F: f.F, w, h, c: [cx, cy], t: f.t, dt, small, light: lightAt, pre, mid: m, hot: c => c.map(v => v * m * (HALF ? 1 : pre)), fog: { c: fog, k: .0045 }, floorAt: () => 0, points: shots.map(p => ({ ...p, c: p.c.map(v => v * 25) })), lamps: lights, depth: null, glsl: AIR,
            tell: u => { gl.uniform3fv(u.uEye, f.eye); tell(u, { uP: P, uRight: way.right, uUp: way.up, uT: f.t % 97, uAll: [here[0], here[1], here[2]], uWayOf: l.way, uPre: pre, uFog: fog }); for (const [n, k, list] of [['uPA', 4, shots.map(p => [...p.at, 1])], ['uPC', 4, shots.map(p => [...p.c.map(v => v * 25), 0])], ['uLA', 2, lights.map(b => [...b.at, 1])], ['uLD', 2, lights.map(b => [...b.dir, b.tight])]]) { const at = u[n] ?? u[`${n}[0]`]; if (at) gl.uniform4fv(at, wide(k, list)); } const at = u.uLC ?? u['uLC[0]']; if (at) { const o = new Float32Array(6); lights.slice(0, 2).forEach((b, i) => o.set(b.c, i * 3)); gl.uniform3fv(at, o); } } });
          gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
        }
        gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        for (const b of f.bits) { gl.bindVertexArray(S.none); use('bits', { ...base, uAt: b.at, uWay: b.way, uHow: [f.t - b.when, b.seed, b.glow ? 0 : .8, b.pace], uSize: h * f.F * .5, uCol: b.c }); gl.drawArrays(gl.POINTS, 0, b.n); }
        gl.bindVertexArray(S.quad.vao); for (const b of f.puffs) { const age = f.t - b.when; if (age > b.long) continue; const k = age / b.long; use('puff', { ...base, uAt: b.at.map((v, i) => v + (i === 1 ? .5 : 0) * k + b.way[i] * (1 - Math.exp(-age * 5)) * b.size), uRight: way.right, uUp: way.up, uHow: [k, b.size * (.35 + 1.1 * (1 - Math.exp(-age * 6))), b.seed, b.show * (1 - k) ** 1.6], uCol: b.c }); gl.drawArrays(gl.TRIANGLES, 0, 6); }
        gl.blendFunc(gl.ONE, gl.ONE); if (f.laser) { const l = f.laser, far = Math.hypot(...l.at.map((v, i) => v - f.eye[i])); use('dot', { ...base, uAt: l.at.map((v, i) => v - way.ahead[i] * .03), uRight: way.right, uUp: way.up, uSize: Math.max(.05, far * .030 / f.F), uCol: l.c }); gl.drawArrays(gl.TRIANGLES, 0, 6); if (l.from) { gl.bindVertexArray(S.none); use('ray', { ...base, uA: l.from, uB: l.at, uCol: l.c.map(v => v * .16) }); gl.drawArrays(gl.LINES, 0, 2); } }
        grab([0, 0, w, h]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); plain(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pic.t); use('film', { uOpen: ex / pre, uT: f.t % 97 }); gl.bindVertexArray(S.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
      };
      const cam = { at: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, 1], az: f.yaw, near: .02 }, hue = hues[f.room], lamp = f.thingLight ?? 1, pulse = 1 + .30 * (f.beat ?? 0);
      const rim = '#' + [1, 3, 5].map((i, k) => Math.round(mix(parseInt(hue.slice(i, i + 2), 16), [150, 168, 190][k], .66) * .62).toString(16).padStart(2, '0')).join('');   // the weapon stands under the white strips more than beside the neon
      Show.draw(cv, { w, h, f: f.gunF ?? 1.45, c: [cx, cy], z: 900, t: f.t % 600, cam, hues: [hue, rim, hue, rim, hue], acc: rim, glow: Array(5).fill(.42 * lamp * pulse), beat: 0, lamp: lamp * .82, dry: true, things: f.thing ? [f.thing, ...(f.also ?? [])] : [], fire: f.gunFire, here: f.thing ? { tone: tone(), open: ex, at: f.eye, way, dt, air: here, env, roomOf, lo: low, hi: top, mid, gain, rows, level: [1, 1, 1], rest: 0, solids: course.boxes.filter(b => b.door == null || !(f.open[b.door] > .6)), points: shots, lights } : null, hall: { mirror() {}, room, air: set => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (f.arms && root.Arms?.draw && set?.P) {   // your hands: "Arms.draw" at the top of e_stage.js in the stage says what they get
          const turn = d => [dot(d, way.right), dot(d, way.up), dot(d, way.ahead)], put = at => turn(at.map((v, i) => v - f.eye[i])).map(v => v * FOOT), l = lightAt(f.eye); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS);
          root.Arms.draw(f.arms, { P: set.P, w, h, F: f.gunF ?? 1.45, c: [cx, cy], t: f.t, dt, small, at: f.eye, right: way.right, up: way.up, ahead: way.ahead, light: { c: l.c, way: turn(l.way), much: l.much }, open: ex, tone: c => c.map(v => Math.pow(1 - Math.exp(-Math.max(v, 0) * 1.1), 1 / 2.2)), toneGLSL: tone(), hue, rim, dim: lamp, flashes: shots.map(p => ({ at: put(p.at), c: p.c.map(v => v * 25 * ex) })), beams: lights.map(b => ({ at: put(b.at), dir: turn(b.dir), c: b.c.map(v => v * ex), tight: b.tight })), gunFire: f.gunFire, night: f.night?.on ?? 0, things: f.thing ? [f.thing, ...(f.also ?? [])] : [], sight: f.sight }); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
        } if (f.flare) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(S.none); gl.bindVertexArray(tri()); Film.lay('flare', { uR: [w, h], uAt: f.flare.at, uHot: f.flare.c, uKind: [f.flare.tight ?? 1, 0] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.disable(gl.BLEND); }
        Film.sighted({ w, h, c: [cx, cy], t: f.t, acc: hue, live: true, ...f.sight, night: f.night }); if (f.shut > .01) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(tri()); Film.lay('shade', { uShow: f.shut }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.disable(gl.BLEND); }
      } } });
      return { P, way };
    }
    return { draw, hues, close() { drop(made.rooms); drop(made.stand); drop(made.signs); gl.deleteTexture(text); gl.deleteTexture(env); away(); } };
  }
  let one = null; const tri = () => one ??= mesh([-1, -1, 3, -1, -1, 3], [2]).vao;
  root.House = { ask, open, facing, FOOT, HUES };
})(globalThis);
