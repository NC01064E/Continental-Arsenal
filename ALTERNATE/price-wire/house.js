// Draws the training rooms: concrete, crates, strip lights and neon, and the ballistic gel targets with everything that has gone through them.
// course.js says what is where, and train.js says where you stand and what you hold. The weapon itself is the page's own 3D model, drawn by show.js over this.
(function (root) {
  const C = root.CourseCore, Show = root.Show, Film = root.Film; if (!Film?.sighted || !C) return;
  const { gl } = Show, clamp = Film.clamp, mix = Film.mix, FOOT = .816, HITS = 10, MARKS = 48;      // FOOT: the weapon's model has its own scale, this many to a foot

  /* ---------- the programs ---------- */
  const HEAD = `#version 300 es
precision highp float;precision highp int;
uniform vec3 uEye,uFire,uFireC,uBeam,uBeamD;uniform vec2 uBars[6];uniform vec4 uBeamC,uRoom[6],uMood[6],uSign[6];uniform float uLight,uT;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
/* The light of a straight tube that runs along the room at l, from a to b, on something at p that faces n. */
float tube(vec3 p,vec3 n,vec2 l,float a,float b){vec2 d=l-p.xy;float h=dot(d,d)+.05,u=a-p.z,v=b-p.z,ra=sqrt(h+u*u),rb=sqrt(h+v*v);return max(0.,dot(n.xy,d)/h*(v/rb-u/ra)+n.z*(1./ra-1./rb));}
/* How much of the room something in a corner can see. */
float corner(vec3 p,vec3 n,vec4 R){vec3 d=vec3(min(p.x-R.x,R.y-p.x),min(p.y,9.-p.y),min(p.z-R.z,R.w-p.z)),k=1.-.50*exp(-max(d,0.)*1.15)*(1.-abs(n));return k.x*k.y*k.z;}
/* A weapon light: a hot middle, and a wide, weaker spill. And whatever is going off. */
vec3 lamps(vec3 p,vec3 n){vec3 c=vec3(0.);if(uBeamC.w>0.){vec3 L=uBeam-p;float d=length(L);L/=d;float k=dot(-L,uBeamD);c+=uBeamC.rgb*(exp(-(1.-k)*uBeamC.w)*2.6+.34*smoothstep(.80,.93,k))*(max(dot(n,L),0.)*.92+.08)*26./(12.+d*d*.55);}
  if(uFireC.x>0.){vec3 L=uFire-p;float d=dot(L,L);c+=uFireC*max(dot(n,L)/sqrt(d)*.9+.1,0.)*9./(6.+d);}return c;}
vec3 lit(vec3 p,vec3 n,int r){vec4 R=uRoom[r],M=uMood[r];vec3 q=vec3(clamp(p.x,R.x,R.y),p.y,clamp(p.z,R.z,R.w));float a=R.z+1.5,b=R.w-1.5,ao=corner(q,n,R);
  vec3 c=vec3(.80,.90,1.)*M.w*(tube(q,n,vec2(mix(R.x,R.y,uBars[r].x),8.7),a,b)+tube(q,n,vec2(mix(R.x,R.y,uBars[r].y),8.7),a,b)),e=M.rgb*(tube(q,n,vec2(R.x+.3,8.45),R.z+.4,R.w-.4)+tube(q,n,vec2(R.y-.3,8.45),R.z+.4,R.w-.4));
  c=(c*1.25+e*1.5)*mix(ao,1.,.25)+(vec3(.80,.90,1.)*M.w*.16+M.rgb*.055+.0035)*ao;vec3 L=vec3(uSign[r].x,7.55,R.w-.5)-q;float d=dot(L,L);c+=uSign[r].yzw*max(dot(n,L)/sqrt(d)*.8+.2,0.)*1.1/(1.+d*.5);return c+lamps(p,n);}
/* Light caught by the haze between your eye and p: around the tubes, along a weapon light, and in a flash. */
float along(float h,float a,float b){return(atan(b/h)-atan(a/h))/h;}
vec3 haze(vec3 p,int r){vec4 R=uRoom[r],M=uMood[r];vec3 d=p-uEye;float L=length(d),k2=max(length(d.xy)/L,.02);d/=L;vec2 q=d.xy/k2;vec3 c=vec3(0.);
  for(int i=0;i<4;i++){vec2 l=i<2?vec2(mix(R.x,R.y,i==0?uBars[r].x:uBars[r].y),8.7):vec2(i==2?R.x+.3:R.y-.3,8.45),w=l-uEye.xy;float s=dot(w,q),h=sqrt(max(dot(w,w)-s*s,0.)+.10);c+=(i<2?vec3(.62,.80,1.)*M.w*.55:M.rgb*1.5)*along(h,-s,L*k2-s)/k2*.0060;}
  if(uFireC.x>0.){vec3 w=uFire-uEye;float s=dot(w,d),h=sqrt(max(dot(w,w)-s*s,0.)+.06);c+=uFireC*along(h,-s,L-s)*.020;}
  if(uBeamC.w>0.){vec3 w=uEye-uBeam;float B=dot(d,uBeamD),D=dot(d,w),E=dot(uBeamD,w),n=max(1.-B*B,1e-4),s=clamp((B*E-D)/n,0.,L),t=max(0.,E+s*B),o=length(w+d*s-uBeamD*t),wide=.05+t*.075;c+=uBeamC.rgb*exp(-o*o/(wide*wide))*.085/(.35+t*.16)*smoothstep(60.,20.,t);}
  return c;}
vec3 finish(vec3 c){return pow(1.-exp(-max(c,0.)*uLight*1.5),vec3(.80))+(hash(gl_FragCoord.xy+fract(uT))-.5)*.012;}
vec3 undo(vec3 c){return -log(max(1.-pow(clamp(c,0.,.995),vec3(1.25)),vec3(.002)))/1.5/uLight;}
`;
  const GEL = `float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float rod(vec3 p,vec3 a,vec3 b,float r0,float r1){vec3 g=p-a,h=b-a;float t=clamp(dot(g,h)/dot(h,h),0.,1.);return length(g-h*t)-mix(r0,r1,t);}
/* The same shape as gel() in course.js. */
float gel(vec3 p){float t=clamp((p.y-27.)/31.,0.,1.),top=clamp((p.y-52.5)/7.,0.,1.),w=(6.5+2.6*smoothstep(.32,.86,t))*sqrt(1.-top*top*.86),deep=(4.1+.5*smoothstep(.35,.8,t))*sqrt(1.-top*top*.5);
  vec2 q=abs(p.xz)/vec2(w,deep);float k=pow(q.x*q.x*q.x+q.y*q.y*q.y,1./3.),side=(k-1.)*min(w,deep)*.82,cap=abs(p.y-42.6)-15.8,a=max(side+1.2,0.),b=max(cap+1.2,0.),torso=min(max(side,cap)+1.2,0.)+length(vec2(a,b))-1.2;
  float head=(length(vec3(p.x/3.05,(p.y-65.4)/4.7,p.z/3.9))-1.)*3.05*.92,all=smin(smin(torso,rod(p,vec3(0.,55.,-.2),vec3(0.,62.,.2),2.5,2.2),1.6),head,1.1);
  if(uHold>.5){vec3 q3=vec3(abs(p.x),p.yz);all=smin(all,min(rod(q3,vec3(7.6,54.6,0.),vec3(12.4,58.6,.8),2.3,1.9),rod(q3,vec3(12.4,58.6,.8),vec3(11.2,71.5,1.2),1.9,1.5)),1.4);}return all;}`;
  const SRC = {
    /* Everything that stands still, and the targets' stands. vK: what it is made of, its room, and how wide and high the face is. A door belongs to the room in front of it, but its far side is lit by the room behind, so that side goes up with the door one back. */
    rooms: [`#version 300 es
layout(location=0)in vec3 a;layout(location=1)in vec3 n;layout(location=2)in vec2 u;layout(location=3)in vec4 k;uniform mat4 uP,uM;uniform float uLift[6];invariant gl_Position;out vec3 vP;out vec3 vN;out vec2 vU;flat out vec4 vK;
void main(){vec4 p=uM*vec4(a,1.);if(k.x>4.5&&k.x<5.5)p.y+=uLift[int(k.y+.5)-(n.z>.5?1:0)]*7.15;vP=p.xyz;vN=mat3(uM)*n;vU=u;vK=k;gl_Position=uP*p;}`,
    `${HEAD}in vec3 vP;in vec3 vN;in vec2 vU;flat in vec4 vK;out vec4 o;uniform vec3 uTone;
float seam(vec2 u,vec2 s,float w){vec2 f=abs(fract(u/s-.5)-.5)*s,e=fwidth(u)*.8+.0005;vec2 k=(1.-smoothstep(vec2(w),vec2(w)+e,f))*min(vec2(1.),w*2./e+.15);return max(k.x,k.y);}
void main(){int kind=int(vK.x+.5),r=int(vK.y+.5);vec3 n=normalize(vN),V=normalize(uEye-vP),al=vec3(.3),em=vec3(0.);float ro=.8,gloss=0.,wet=0.;vec2 u=vU,wh=vK.zw;float far=length(uEye-vP),fine=1./(1.+far*.05),g=noise(u*.9+vK.y*7.)*.45+noise(u*3.7)*.33+noise(u*17.)*.22*fine+.11*(1.-fine);
  if(kind==0||kind==4){al=vec3(.345,.350,.365)*(.52+.72*g);float s=seam(u,vec2(6.,4.5),.018);al*=1.-.62*s;vec2 q=abs(fract(u/vec2(3.,2.25))-.5)*vec2(3.,2.25);al*=1.-.55*smoothstep(.075,.055,length(q-vec2(.75,.5625)))*fine;
    float drip=noise(vec2(u.x*2.6,u.y*.22))*smoothstep(9.,2.,u.y);al*=1.-.30*drip;if(kind==0){float low=smoothstep(3.02,3.0,u.y);al=mix(al,al*vec3(.30,.32,.36),low);float line=smoothstep(.035,.02,abs(u.y-3.08));al=mix(al,uMood[r].rgb*.55+.05,line*.75);}else{float band=smoothstep(3.02,3.,u.y)*step(.3,u.y),d=step(.5,fract((u.x+u.y)/1.1));al=mix(al,mix(vec3(.02),vec3(.62,.40,.05),d)*(.6+.5*g),band);}}
  else if(kind==1){vec2 e=min(u,wh-u);float edge=min(e.x,e.y),wood=noise(vec2(u.x*1.3,u.y*14.)+vK.zw)*.5+noise(vec2(u.x*3.,u.y*41.))*.35*fine+.15*g;bool rim=edge<.30;if(rim&&e.x<e.y)wood=noise(vec2(u.y*1.3,u.x*14.))*.5+noise(vec2(u.y*3.,u.x*41.))*.35*fine+.15*g;al=mix(vec3(.21,.125,.060),vec3(.46,.31,.17),wood)*(rim?1.08:.80);al*=1.-.70*smoothstep(.035,.0,abs(edge-.30));if(!rim)al*=1.-.55*smoothstep(.02,.0,abs(fract(u.y/.62)-.5)*.62)*fine;vec2 nail=abs(fract(u/vec2(.9))-.5)*.9;if(rim)al*=1.-.5*smoothstep(.05,.03,length(nail-.30))*fine;ro=.7;}
  else if(kind==2){bool top=n.y>.5;vec2 e=min(u,wh-u);if(top){float wood=noise(vec2(u.x*.7,u.y*11.))*.6+noise(vec2(u.x*2.,u.y*37.))*.4;al=mix(vec3(.055,.030,.018),vec3(.150,.085,.045),wood);ro=.35;gloss=.5;}else{al=vec3(.085,.090,.10)*(.75+.5*g);float s=seam(u-vec2(0.,.15),vec2(1.6,1.15),.014);al*=1.-.7*s;vec2 q=abs(fract((u-vec2(0.,.15))/vec2(1.6,1.15))-.5)*vec2(1.6,1.15);al+=.16*smoothstep(.03,.015,abs(q.y-.30))*step(q.x,.26);ro=.45;gloss=.25;if(u.y>wh.y-.16)al=vec3(.10,.055,.03);}}
  else if(kind==3){al=mix(vec3(.030,.085,.165),vec3(.16,.075,.03),smoothstep(.62,.80,g+.12*noise(u*6.)));if(n.y<.5){float h=u.y/wh.y,rib=smoothstep(.035,.0,min(abs(h-.33),abs(h-.67)))+smoothstep(.03,.0,min(h,1.-h));al*=1.+.7*rib;}else al*=1.-.5*smoothstep(.04,.0,abs(length(u-wh*.5)-wh.x*.44));ro=.4;gloss=.35;}
  else if(kind==5){al=vec3(.115,.122,.135)*(.8+.4*g);float d=step(.5,fract((u.x+u.y)/1.0)),band=smoothstep(.62,.60,abs(u.y-3.6));al=mix(al,mix(vec3(.018),vec3(.60,.39,.05),d)*(.6+.5*g),band);al*=1.-.6*seam(u,vec2(1.9,1.2),.012)*(1.-band);ro=.42;gloss=.4;}
  else if(kind==7){al=vec3(.105,.108,.116)*(.55+.80*g);al*=1.-.5*seam(u,vec2(8.,8.),.012);vec4 R=uRoom[r];float e=min(u.x-R.x,R.y-u.x),ln=smoothstep(.05,.03,abs(e-1.2))*step(1.1,min(u.y-R.z,R.w-u.y));al=mix(al,uMood[r].rgb*.45+.03,ln*.6);wet=smoothstep(.42,.56,noise(u*.33+vK.y*3.)*.7+noise(u*1.1)*.3);al*=1.-.45*wet;ro=mix(.16+.30*g,.035,wet);gloss=1.+.9*wet;}
  else if(kind==8){al=vec3(.070,.072,.080)*(.6+.6*g);al*=1.-.6*seam(u,vec2(4.,4.),.03);}
  else if(kind==9){em=vec3(.85,.94,1.)*(uMood[r].w*7.+.012);al=vec3(.2);}
  else if(kind==10){em=uMood[r].rgb*4.2;al=vec3(.1);}
  else if(kind==12){em=uSign[r].yzw*5.;al=vec3(.05);}
  /*names*/
  else if(kind==14){em=uTone*2.6;al=uTone*.3;}
  else{al=vec3(.13,.135,.145)*(.75+.5*g);ro=.35;gloss=.5;}
  vec3 c=al*lit(vP,n,r)+em;
  if(gloss>0.){vec3 R3=reflect(-V,n);vec4 R=uRoom[r],M=uMood[r];float f=mix(.05,.85,pow(1.-max(dot(n,V),0.),4.));vec3 s=vec3(0.);if(kind==7){f=max(f,mix(.09,.34,wet));R3=normalize(R3+vec3(noise(u*2.3)-.5,0.,noise(u*2.3+9.)-.5)*(.012+.10*ro));}
    for(int i=0;i<4;i++){vec2 l=i<2?vec2(mix(R.x,R.y,i==0?uBars[r].x:uBars[r].y),8.7):vec2(i==2?R.x+.3:R.y-.3,8.45),d=l-vP.xy;float k=max(dot(R3.xy,R3.xy),1e-4),t=dot(d,R3.xy)/k;if(t<=0.)continue;float off=length(d-R3.xy*t),z=vP.z+R3.z*t,w=(.10+t*ro*.30),on=smoothstep(R.z,R.z+2.,z)*smoothstep(R.w,R.w-2.,z);s+=(i<2?vec3(.85,.94,1.)*M.w*2.4:M.rgb*2.2)*on*exp(-off*off/(w*w))*.20/(.12+w*.5);}
    {vec3 L=vec3(uSign[r].x,7.55,R.w-.3)-vP;float k=max(dot(normalize(L),R3),0.);s+=uSign[r].yzw*pow(k,mix(220.,30.,ro))*1.6;}if(uFireC.x>0.){vec3 L=normalize(uFire-vP);s+=uFireC*pow(max(dot(L,R3),0.),60.)*.7;}
    c+=s*f*gloss*corner(vP,n,R);}
  c=mix(c,uMood[r].rgb*.02+vec3(.02,.022,.027)*uMood[r].w,1.-exp(-far*.006))+haze(vP,r);o=vec4(finish(c),1.);}`],
    /* Only how near everything is. It is drawn first, so that no wall behind another is ever coloured in. */
    depth: [null, `#version 300 es
precision mediump float;out vec4 o;void main(){o=vec4(0.);}`],
    /* The rooms' names, painted on their walls. */
    signs: [null, `${HEAD}in vec3 vP;in vec3 vN;in vec2 vU;flat in vec4 vK;out vec4 o;uniform sampler2D uNames;
void main(){int r=int(vK.y+.5);float far=length(uEye-vP),a=smoothstep(.30,.42,texture(uNames,vec2(vU.x,(float(r)+1.-vU.y)/6.)).a*(.62+.60*noise(vP.xy*9.+vP.z)));if(a<.01)discard;vec3 c=vec3(1.05,1.08,1.14)*.85*lit(vP,normalize(vN),r);c=mix(c,uMood[r].rgb*.02+vec3(.02,.022,.027)*uMood[r].w,1.-exp(-far*.006))+haze(vP,r);o=vec4(finish(c)*a,a);}`],
    /* A soft dark patch on the floor, under whatever stands there. */
    under: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec4 uAt[32];out vec2 vQ;flat out vec2 vH;void main(){vec4 t=uAt[gl_InstanceID];vec2 h=t.zw+1.5;vQ=(a*2.-1.)*h;vH=t.zw;gl_Position=uP*vec4(t.x+vQ.x,.012,t.y+vQ.y,1.);}`,
    `#version 300 es
precision highp float;in vec2 vQ;flat in vec2 vH;out vec4 o;void main(){vec2 q=abs(vQ)-vH;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float k=smoothstep(1.4,-.2,d);o=vec4(0.,0.,0.,.62*k*k);}`],
    /* The gel. The box around it is drawn, and each point of that box looks along its own line for the surface. uHitA: where a round went in, and how wide its channel is.
       uHitB: where it ended, and how long ago. uHitC: how far the gel was thrown aside, how deep that is, and 0 for a round, 1 for a cut, 2 for a thrust. uHitD: a cut's direction. */
    gel: [`#version 300 es
layout(location=0)in vec3 a;uniform mat4 uP,uW;uniform float uHold;out vec3 vL;void main(){vec3 lo=vec3(uHold>.5?-15.:-10.8,25.,-6.6),hi=vec3(uHold>.5?15.:10.8,uHold>.5?74.5:71.6,6.6);vL=mix(lo,hi,a);gl_Position=uP*(uW*vec4(vL,1.));}`,
    `${HEAD}in vec3 vL;out vec4 o;uniform mat4 uP,uW;uniform vec3 uFrom;uniform float uHold;uniform vec2 uR;uniform vec4 uHitA[${HITS}],uHitB[${HITS}],uHitC[${HITS}],uHitD[${HITS}],uJig;uniform int uHits,uIn;uniform sampler2D uPic;
${GEL}
vec3 sway(vec3 p){float k=max(0.,(p.y-27.)/40.);p.xz-=uJig.xy*k*k;p.x-=uJig.z*sin(p.y*.42+uJig.w)*k;return p;}
float map(vec3 p){p=sway(p);float d=gel(p);for(int i=0;i<uHits;i++){float age=uHitB[i].w,b=uHitC[i].x;if(age>.5||b<=0.)continue;vec3 a=uHitA[i].xyz,h=uHitB[i].xyz-a;float l=length(h),t=clamp(dot(p-a,h)/(l*l),0.,1.),e=length(p-a-h*t),pk=exp(-pow((t*l-uHitC[i].y)/(l*.45+1.),2.)),env=sin(min(age/.17,1.)*3.14159)*smoothstep(0.,.02,age)+.18*sin(age*60.)*exp(-age*9.);d-=b*.55*env*pk*exp(-e*e/(b*b*2.6+6.));}return d;}
/* The nearest two lines come: x how far apart, y how far along the first, z how far along the second (0 to 1). */
vec3 near2(vec3 o1,vec3 d1,vec3 a,vec3 b,float most){vec3 h=b-a,w=o1-a;float B=dot(d1,h),C=dot(h,h),D=dot(d1,w),E=dot(h,w),den=max(C-B*B,1e-4),t=clamp((E-B*D)/den,0.,1.),s=clamp(t*B-D,0.,most);t=clamp((dot(o1+d1*s-a,h))/C,0.,1.);return vec3(length(o1+d1*s-a-h*t),s,t);}
void main(){vec3 rd=normalize(vL-uFrom),lo=vec3(uHold>.5?-15.:-10.8,25.,-6.6),hi=vec3(uHold>.5?15.:10.8,uHold>.5?74.5:71.6,6.6),iv=1./rd,t0=(lo-uFrom)*iv,t1=(hi-uFrom)*iv;float a=max(max(min(t0.x,t1.x),min(t0.y,t1.y)),min(t0.z,t1.z)),b=min(min(max(t0.x,t1.x),max(t0.y,t1.y)),max(t0.z,t1.z)),t=max(a,1.),d=1.;
  int i=0;for(;i<46;i++){d=map(uFrom+rd*t);if(d<.03||t>b)break;t+=max(.05,d*.86);}if(t>b||d>.25)discard;vec3 p=uFrom+rd*t;
  vec2 e=vec2(.09,-.09);vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx)),rr=refract(rd,n,.80);
  vec3 p1=p-n*.12;float thick=.25;for(int j=0;j<10;j++){float q=-map(p1+rr*thick);if(q<.02&&j>1)break;thick+=max(.30,q*.95);}
  vec3 wp=(uW*vec4(p,1.)).xyz,wn=normalize(mat3(uW)*n),wv=normalize(uEye-wp);vec4 cl=uP*vec4(wp,1.);gl_FragDepth=cl.z/cl.w*.5+.5;vec2 at=gl_FragCoord.xy/uR;vec3 off3=rr-rd;vec2 bend=vec2(dot(mat3(uW)*off3,normalize(cross(vec3(0,1,0),-wv))),(mat3(uW)*off3).y)*12.;vec2 q2=clamp(at+bend*thick*.055/max(cl.w,1.)*vec2(uR.y/uR.x,1.),.002,.998);
  vec3 behind=undo(texture(uPic,q2).rgb*.4+texture(uPic,q2+vec2(.004,.003)).rgb*.2+texture(uPic,q2-vec2(.004,-.003)).rgb*.2+texture(uPic,q2+vec2(0.,-.005)).rgb*.2);
  vec3 tint=uHold>.5?vec3(.34,.68,.95):vec3(1.,.70,.34),sig=uHold>.5?vec3(.21,.090,.050):vec3(.050,.095,.20),light=lit(wp,wn,uIn)*.62+lit(wp,-wn,uIn)*.34+lit(wp,vec3(0.,1.,0.),uIn)*.12;
  vec3 c=behind*exp(-sig*thick)*.85+tint*light*(1.-exp(-thick*.20))*.92;
  /* the parts that count most, a denser gel set inside: the middle of the chest and the head */
  {vec3 s=sway(p);float dens=0.;for(int k=0;k<2;k++){vec3 cc=k==0?vec3(0.,50.,0.):vec3(0.,65.6,0.),ra=k==0?vec3(3.,6.,2.6):vec3(1.9,3.1,2.3),oo=(s-cc)/ra,dd=rr/ra;float A=dot(dd,dd),B=dot(oo,dd),D=B*B-A*(dot(oo,oo)-1.);if(D>0.){D=sqrt(D);float u=max(0.,(-B-D)/A),v=min(thick,(-B+D)/A);dens+=max(0.,v-u);}}vec3 cc=uHold>.5?vec3(.10,.35,.80):vec3(1.,.27,.035);c=mix(c,cc*(light*1.15+.012),(1.-exp(-dens*.17))*.72);}
  /* what has gone through it */
  for(int k=0;k<uHits;k++){vec3 A=uHitA[k].xyz,B=uHitB[k].xyz,s=sway(p);float hole=uHitA[k].w,age=uHitB[k].w,len=length(B-A),fresh=exp(-age*1.4);vec3 bright=(light*1.9+.02)*vec3(1.,.97,.92);
    if(uHitC[k].z<.5){vec3 m=near2(s,rr,A,B,thick);float at2=m.z*len,bump=exp(-pow((at2-uHitC[k].y)/(len*.28+.8),2.)),r=hole*(.55+2.1*bump*min(1.6,uHitC[k].x*.42))*smoothstep(1.02,.90,m.z),rag=.72+.56*noise(vec2(at2*2.7+float(k)*7.,atan(s.y-A.y,s.x-A.x)*2.));float in1=exp(-m.y*.10),core=smoothstep(r*rag+.10,r*rag*.45,m.x),crack=exp(-m.x/(r*1.9+.05))*.42*rag;c=mix(c,bright*mix(1.,.40,core*.6),clamp((core*.85+crack)*in1,0.,.92));
      if(age<.45&&uHitC[k].x>0.){float env=sin(min(age/.17,1.)*3.14159),R1=uHitC[k].x*env*(.35+.9*exp(-pow((at2-uHitC[k].y)/(len*.40+1.),2.)));float sh=smoothstep(R1,R1*.80,m.x);c=mix(c,c*.35+bright*.22,sh*.75);c+=bright*.9*exp(-pow((m.x-R1*.92)/(.16+R1*.06),2.))*step(.05,env);}
      float mouth=length(s-A);c=mix(c,vec3(.010),smoothstep(hole*1.25+.10,hole*.7,mouth));c+=bright*.55*exp(-pow((mouth-hole*1.5-.14)/.14,2.));if(uHitD[k].w>.5){float mo=length(s-B);c=mix(c,vec3(.012),smoothstep(hole*2.2+.12,hole*1.1,mo));c+=bright*.6*exp(-pow((mo-hole*2.4-.2)/.2,2.));}
      else{vec3 bo=s-B;float bb=dot(bo,rr),dd=bb*bb-dot(bo,bo)+.055+hole*hole*.4;if(dd>0.&&-bb>0.&&-bb<thick)c=mix(c,vec3(.55,.30,.14)*(light*1.6+.02),exp(bb*.06)*.95);}}
    else{vec3 dir=normalize(uHitD[k].xyz),dep=normalize(B-A),nn=normalize(cross(dir,dep));float half1=length(uHitD[k].xyz),dn=dot(rr,nn),tt=dot(A-s,nn)/(abs(dn)<.05?(dn<0.?-.05:.05):dn);vec3 h=s+rr*clamp(tt,0.,thick)-A;float u1=dot(h,dir)/half1,v1=dot(h,dep)/max(len,.1),off1=abs(dot(h,nn)),in2=smoothstep(1.02,.88,abs(u1))*smoothstep(1.04*sqrt(max(0.,1.-u1*u1*.8)),.80*sqrt(max(0.,1.-u1*u1*.8)),v1)*smoothstep(-.10,.02,v1);c=mix(c,bright*.95,in2*exp(-off1*3.)*.42*exp(-max(tt,0.)*.06));
      vec3 g=s-A;float gu=dot(g,dir)/half1,gv=abs(dot(g,nn)),open=(.20+.05*len)*sqrt(max(0.,1.-gu*gu));if(abs(gu)<1.&&abs(dot(g,dep))<2.4){c=mix(c,tint*.02,smoothstep(open,open*.45,gv)*.92);c+=bright*.75*exp(-pow((gv-open*1.25)/.10,2.))*(1.-gu*gu);}}
    c+=bright*fresh*0.;}
  /* its wet shine */
  float f=.035+.75*pow(1.-max(dot(wn,wv),0.),4.);vec3 R3=reflect(-wv,wn);vec4 R=uRoom[uIn],M=uMood[uIn];vec3 s1=vec3(0.);for(int k=0;k<4;k++){vec2 l=k<2?vec2(mix(R.x,R.y,k==0?uBars[uIn].x:uBars[uIn].y),8.7):vec2(k==2?R.x+.3:R.y-.3,8.45),dd=l-wp.xy;float kk=max(dot(R3.xy,R3.xy),1e-4),tt=dot(dd,R3.xy)/kk;if(tt<=0.)continue;float o2=length(dd-R3.xy*tt),z=wp.z+R3.z*tt;s1+=(k<2?vec3(.85,.94,1.)*M.w*3.2:M.rgb*3.)*exp(-o2*o2/(.10+tt*tt*.010))*smoothstep(R.z-1.,R.z+2.,z)*smoothstep(R.w+1.,R.w-2.,z);}
  if(uBeamC.w>0.){vec3 L=normalize(uBeam-wp);s1+=uBeamC.rgb*pow(max(dot(L,R3),0.),90.)*3.;}if(uFireC.x>0.){vec3 L=normalize(uFire-wp);s1+=uFireC*pow(max(dot(L,R3),0.),40.)*1.4;}
  c+=s1*f+(M.rgb*.05+vec3(.05)*M.w)*f;o=vec4(finish(c),1.);}`],
    /* Holes in what isn't gel. */
    marks: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec4 uAt[${MARKS}],uWay[${MARKS}];out vec2 vQ;flat out float vK;out vec3 vP;flat out vec3 vN;
void main(){vec4 t=uAt[gl_InstanceID],w=uWay[gl_InstanceID];vec3 n=w.xyz,s=normalize(abs(n.y)>.9?vec3(1,0,0):vec3(n.z,0.,-n.x)),v=cross(n,s);vQ=a*2.-1.;vK=w.w;vN=n;vP=t.xyz+n*.012+(s*vQ.x+v*vQ.y)*t.w;gl_Position=uP*vec4(vP,1.);}`,
    `${HEAD}in vec2 vQ;flat in float vK;in vec3 vP;flat in vec3 vN;out vec4 o;uniform int uIn;void main(){float r=length(vQ),a=atan(vQ.y,vQ.x),j=noise(vec2(a*2.2+vP.x*9.,vP.y*7.))*.34+noise(vec2(a*6.,vP.x*31.))*.18,rim=.62+j*.6;if(r>rim+.05)discard;vec3 chip=vK>.5&&vK<1.5?vec3(.62,.44,.25):vK>1.5?vec3(.42,.43,.46):vec3(.55,.55,.56);float hole=smoothstep(.30,.22,r);vec3 c=chip*(.55+.7*noise(vQ*7.+vP.xy*3.))*lit(vP,normalize(vN+vec3(vQ*.35,0.)),uIn);c=mix(c,vec3(0.),hole);o=vec4(finish(c),1.)*smoothstep(rim+.05,rim-.05,r);}`],
    /* What flies off: bits of gel, dust, splinters, sparks. And a puff. */
    bits: [`#version 300 es
uniform mat4 uP;uniform vec3 uAt,uWay;uniform vec4 uHow;uniform float uSize;out float vL;flat out float vS;float h(float n){return fract(sin(n*127.1+uHow.y*311.7)*43758.5453);}
void main(){float i=float(gl_VertexID),t=uHow.x;vec3 r=vec3(h(i),h(i+37.),h(i+71.))*2.-1.;float pace=mix(2.,13.,h(i+11.))*uHow.w;vec3 v=normalize(uWay*1.15+r)*pace,p=uAt+v*(1.-exp(-t*3.))/3.+vec3(0.,-16.*t*t*.6,0.);if(p.y<.03)p.y=.03;vL=clamp(1.-t/mix(.35,.9,h(i+5.)),0.,1.);vS=h(i+3.);gl_Position=uP*vec4(p,1.);gl_PointSize=clamp(uSize*mix(.03,.10,vS)/gl_Position.w,1.,40.);}`,
    `#version 300 es
precision highp float;in float vL;flat in float vS;uniform vec4 uHow;uniform vec3 uCol;out vec4 o;void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.||vL<=0.)discard;float k=smoothstep(1.,.3,r)*vL;o=vec4(uCol*(.6+.8*vS)*k,k*uHow.z);}`],
    puff: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec3 uAt,uRight,uUp;uniform vec4 uHow;out vec2 vQ;void main(){vQ=a*2.-1.;gl_Position=uP*vec4(uAt+(uRight*vQ.x+uUp*vQ.y)*uHow.y,1.);}`,
    `${HEAD}in vec2 vQ;out vec4 o;uniform vec4 uHow;uniform vec3 uCol;void main(){float r=length(vQ),n=noise(vQ*2.2+uHow.z)*.6+noise(vQ*5.+uHow.z*3.)*.4,k=smoothstep(1.,.15,r+.45*(n-.5))*uHow.w;o=vec4(finish(uCol)*k,k);}`],
    /* A laser's dot, and its beam where night vision shows it. */
    dot: [`#version 300 es
layout(location=0)in vec2 a;uniform mat4 uP;uniform vec3 uAt,uRight,uUp;uniform float uSize;out vec2 vQ;void main(){vQ=a*2.-1.;gl_Position=uP*vec4(uAt+(uRight*vQ.x+uUp*vQ.y)*uSize,1.);gl_Position.z-=.0006*gl_Position.w;}`,
    `#version 300 es
precision highp float;in vec2 vQ;out vec4 o;uniform vec3 uCol;void main(){float r=length(vQ);if(r>1.)discard;o=vec4(uCol*(exp(-r*r*60.)*1.6+exp(-r*5.)*.35*(1.-r))+vec3(.8)*exp(-r*r*220.),0.);}`],
    ray: [`#version 300 es
uniform mat4 uP;uniform vec3 uA,uB;void main(){gl_Position=uP*vec4(gl_VertexID==0?uA:uB,1.);}`, `#version 300 es
precision highp float;uniform vec3 uCol;out vec4 o;void main(){o=vec4(uCol,0.);}`],
  };
  SRC.depth[0] = SRC.signs[0] = SRC.rooms[0];
  const kit = {}, WHOLE = new Set(['uNames', 'uPic', 'uHits', 'uIn']); let asked = null; const parallel = gl.getExtension('KHR_parallel_shader_compile');
  /** Asks for every program at once, off the page's own thread where the browser can. True once they are there. */
  function ask() { asked ??= Object.entries(SRC).map(([k, s]) => [k, Show.begin(...s)]); if (parallel && asked.some(([k, p]) => !kit[k] && !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) return false; const next = asked.find(([k]) => !kit[k]); if (next) kit[next[0]] = Show.program(null, null, next[1]); return asked.every(([k]) => kit[k]); }
  function tell(u, values) { for (const [k, v] of Object.entries(values)) { const at = u[k] ?? u[`${k}[0]`]; if (at == null) continue; if (WHOLE.has(k)) gl.uniform1i(at, v); else if (typeof v === 'number') gl.uniform1f(at, v); else if (v.many) gl[`uniform${v.many}fv`](at, v.list); else if (v.length === 16) gl.uniformMatrix4fv(at, false, v); else gl[`uniform${v.length}fv`](at, v); } }
  const use = (name, values) => { const { p, u } = kit[name]; gl.useProgram(p); tell(u, values); return u; }, all = (many, list) => ({ many, list: new Float32Array(list) });

  /* ---------- the shapes ---------- */
  const KIND = { wall: 0, crate: 1, desk: 2, drum: 3, pillar: 4, door: 5 };
  function mesh(data, sizes) { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); const wide = sizes.reduce((a, c) => a + c); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, wide * 4, o * 4); o += n; }); gl.bindVertexArray(null); return { vao, n: data.length / wide, b }; }
  const drop = m => { if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.b); } };
  /** A flat face from four corners, in order around it. uv: what each corner is called on its surface, in feet. */
  function face(out, p, n, uv, k) { for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p[i], ...n, ...uv[i], ...k); }
  function boxOf(out, [x0, y0, z0], [x1, y1, z1], kind, room, { back = room, long = false } = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, U = (a, b, m, n) => [[a, b], [m, b], [m, n], [a, n]], lone = kind === 1 || kind === 2 || kind === 5 || kind === 3, ux = lone ? U(0, 0, w, h) : U(x0, y0, x1, y1), uz = lone ? U(0, 0, d, h) : U(z0, y0, z1, y1);
    face(out, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], ux, [kind, room, w, h]); face(out, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], ux, [kind, back, w, h]);
    face(out, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], uz, [kind, room, d, h]); face(out, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], uz, [kind, room, d, h]);
    if (y1 < C.TALL - .01 || long) face(out, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], lone ? U(0, 0, w, d) : U(x0, z0, x1, z1), [kind, room, w, d]); if (y0 > .01) face(out, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], lone ? U(0, 0, w, d) : U(x0, z0, x1, z1), [kind, room, w, d]);
  }
  function round(out, x, z, r, y0, y1, kind, room, n = 28) { const H = y1 - y0; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, p = t => [x + Math.cos(t) * r, z + Math.sin(t) * r], [ax, az] = p(a), [bx, bz] = p(b), m = (a + b) / 2, k = [kind, room, r * 2, H]; for (const [q, t, v] of [[[ax, y0, az], a, 0], [[bx, y0, bz], b, 0], [[bx, y1, bz], b, H], [[ax, y0, az], a, 0], [[bx, y1, bz], b, H], [[ax, y1, az], a, H]]) out.push(...q, Math.cos(t), 0, Math.sin(t), t * r, v, ...k); for (const [px, pz] of [[x, z], [ax, az], [bx, bz]]) out.push(px, y1, pz, 0, 1, 0, px - x + r, pz - z + r, ...k); } }
  /** The whole course as one mesh, the targets' stand as another, and where it is dark on the floor. */
  function build(course) {
    const parts = course.rooms.map(() => []), signs = [], under = [];
    for (const b of course.boxes) { const out = parts[b.room]; if (b.is === 'drum') { const w = Math.min(b.to[0] - b.at[0], b.to[2] - b.at[2]) / 2; round(out, (b.at[0] + b.to[0]) / 2, (b.at[2] + b.to[2]) / 2, w, 0, b.to[1], 3, b.room); } else boxOf(out, b.at, b.to, KIND[b.is], b.room, { back: b.between || b.door != null ? Math.min(b.room + 1, course.rooms.length - 1) : b.room }); if (b.is !== 'wall' && b.is !== 'door' || !b.between && b.is === 'wall' && b.to[0] - b.at[0] < 12) under.push([(b.at[0] + b.to[0]) / 2, (b.at[2] + b.to[2]) / 2, (b.to[0] - b.at[0]) / 2, (b.to[2] - b.at[2]) / 2, b.room]); }
    for (const r of course.rooms) { const out = parts[r.i];
      const z1 = r.z1 + C.THICK; for (const [y, n, kind] of [[0, 1, 7], [C.TALL, -1, 8]]) { face(out, [[r.x0, y, r.z0], [r.x1, y, r.z0], [r.x1, y, r.z1], [r.x0, y, r.z1]], [0, n, 0], [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]], [kind, r.i, 1, 1]); }
      face(out, [[r.out - 2, 0, r.z1], [r.out + 2, 0, r.z1], [r.out + 2, 0, z1], [r.out - 2, 0, z1]], [0, 1, 0], [[r.out - 2, r.z1], [r.out + 2, r.z1], [r.out + 2, z1], [r.out - 2, z1]], [7, r.i, 1, 1]);
      for (const k of new Set(r.bars)) { const x = mix(r.x0, r.x1, k); boxOf(out, [x - .22, 8.72, r.z0 + 1.5], [x + .22, 8.90, r.z1 - 1.5], 9, r.i); boxOf(out, [x - .30, 8.88, r.z0 + 1.4], [x + .30, 9, r.z1 - 1.4], 11, r.i); }
      for (const x of [r.x0 + .16, r.x1 - .16]) boxOf(out, [x - .05, 8.40, r.z0 + .4], [x + .05, 8.50, r.z1 - .4], 10, r.i);
      boxOf(out, [r.out - .9, 7.42, r.z1 - .10], [r.out + .9, 7.60, r.z1 + .01], 12, r.i);
      const side = r.out - r.x0 > 8.2 ? -1 : 1, x = r.out + side * 5, w = 2.6; if (x - w > r.x0 && x + w < r.x1) face(signs, [[x - w, 4.1, r.z1 - .015], [x + w, 4.1, r.z1 - .015], [x + w, 6.1, r.z1 - .015], [x - w, 6.1, r.z1 - .015]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], [13, r.i, 1, 1]);
    }
    for (const t of course.targets) if (t.how === 'slide') boxOf(parts[t.room], [t.x - 7, 0, t.z - .18], [t.x + 7, .10, t.z + .18], 11, t.room);
    const stand = []; round(stand, 0, 0, .11, .12, 2.35, 11, 0, 14); round(stand, 0, 0, .95, 0, .10, 11, 0, 30); round(stand, 0, 0, .62, .10, .17, 14, 0, 30);
    let first = 0; const spans = parts.map(p => { const n = p.length / 12, s = [first, n]; first += n; return s; }), whole = new Float32Array(first * 12); { let o = 0; for (const p of parts) { whole.set(p, o); o += p.length; } }
    return { rooms: mesh(whole, [3, 3, 2, 4]), spans, signs: mesh(signs, [3, 3, 2, 4]), stand: mesh(stand, [3, 3, 2, 4]), under };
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
  let pic = null; const grab = (w, h, [x0, y0, x1, y1]) => { gl.activeTexture(gl.TEXTURE0); if (pic?.w !== w || pic.h !== h) { if (pic) gl.deleteTexture(pic.t); pic = { t: gl.createTexture(), w, h }; gl.bindTexture(gl.TEXTURE_2D, pic.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x); } else gl.bindTexture(gl.TEXTURE_2D, pic.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, x1 - x0, y1 - y0); };
  /** Where a target is on the screen, in pixels, with a margin for how far gel bends what is behind it. */
  function onScreen(P, W, wide, [cw, ch]) {
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1; for (let i = 0; i < 8; i++) { const p = [i & 1 ? wide : -wide, i & 2 ? 75 : 25, i & 4 ? 7 : -7], q = [0, 1, 2].map(k => W[k] * p[0] + W[4 + k] * p[1] + W[8 + k] * p[2] + W[12 + k]), c = [0, 1, 3].map(k => P[k] * q[0] + P[4 + k] * q[1] + P[8 + k] * q[2] + P[12 + k]); if (c[2] < .2) return [0, 0, cw, ch]; x0 = Math.min(x0, c[0] / c[2]); x1 = Math.max(x1, c[0] / c[2]); y0 = Math.min(y0, c[1] / c[2]); y1 = Math.max(y1, c[1] / c[2]); }
    const m = (x1 - x0) * .22 + .01, n = (y1 - y0) * .10 + .01, px = (v, s) => Math.max(0, Math.min(s, Math.round((v * .5 + .5) * s))); return [px(x0 - m, cw), px(y0 - n, ch), px(x1 + m, cw), px(y1 + n, ch)];
  }
  /** Neon for each room, as the page's own weapon types have. */
  const HUES = ['#ff2a4d', '#2cc8ff', '#e3b34c', '#a56bff', '#2dffb5', '#ff9a1f'];
  function open(course) {
    const made = build(course), text = names(course), hues = course.rooms.map((r, i) => HUES[i % HUES.length]), rgb = hues.map(Show.rgb), rooms = all(4, course.rooms.flatMap(r => [r.x0, r.x1, r.z0, r.z1])), bars = all(2, course.rooms.flatMap(r => r.bars));
    /**
     * One frame. f: { w, h, t, eye, yaw, pitch, roll, F, c, room, open, clear, light, fire, beam, laser, marks, bits, puffs, thing, sight, night, flash, shut }
     * open: how far each door is up. clear: which rooms are done. light: how wide your eyes have opened. thing: the weapon, for show.js. sight: what Film.sighted takes.
     */
    /** Whether any part of a target can be seen past the walls: fifteen places on it, out to a little past its edges. One that could a moment ago still counts, so nothing flickers at a corner. */
    const last = new Map(), SPOTS = [-10.5, 0, 10.5].flatMap(x => [2, 34, 50, 60, 69].map(y => [x, y, 0]));
    function inSight(t, f) { if (SPOTS.some(p => C.clear(course, f.eye, C.world(t, p), f.open))) { last.set(t, f.t); return true; } return f.t >= (last.get(t) ?? -9) && f.t - (last.get(t) ?? -9) < .25; }
    function draw(cv, f) {
      const { w, h } = f, asp = w / h, way = facing(f.yaw, f.pitch, f.roll), [cx, cy] = f.c ?? [0, 0], P = lens(f.eye, way, f.F / asp, f.F, cx, cy), S = shapes(), near = i => Math.abs(i - f.room) <= 1, none = [0, 0, 0];
      const base = { uP: P, uEye: f.eye, uRoom: rooms, uBars: bars, uMood: all(4, course.rooms.flatMap((r, i) => [...rgb[i].map(v => v * (r.dark ? .035 : 1) * (1 + .30 * (f.beat ?? 0))), r.dark ? 0 : .72])), uSign: all(4, course.rooms.flatMap((r, i) => [r.out, ...(f.clear[i] ? [.10, 1, .42] : [1, .10, .06]).map(v => v * (r.dark ? .16 : .55))])), uLight: f.light ?? 1, uT: f.t % 97, uFire: f.fire?.at ?? none, uFireC: f.fire?.c ?? none, uBeam: f.beam?.at ?? none, uBeamD: f.beam?.dir ?? way.ahead, uBeamC: f.beam ? [...f.beam.c, f.beam.tight ?? 260] : [0, 0, 0, 0] };
      // rooms you can see into: this one, and on through every open door. Then the targets in them that no wall hides, as gel is the dearest thing to draw
      let lo = f.room, hi = f.room; while (lo > 0 && f.open[lo - 1] > 0) lo--; while (hi < course.rooms.length - 1 && f.open[hi] > 0) hi++; lo = Math.max(lo, f.room - 2); hi = Math.min(hi, f.room + 2);
      const list = course.targets.filter(t => t.room >= lo && t.room <= hi).map(t => ({ t, far: (t.x + t.slide - f.eye[0]) ** 2 + (t.z - f.eye[2]) ** 2 })).filter(({ t, far }) => { const a = [t.x + t.slide - f.eye[0], 3.5 - f.eye[1], t.z - f.eye[2]], z = a[0] * way.ahead[0] + a[1] * way.ahead[1] + a[2] * way.ahead[2]; return z > -4 && far < 1e5 && inSight(t, f); }).sort((a, b) => b.far - a.far);
      const room = () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, text);
        const from = made.spans[lo][0], many = made.spans[hi][0] + made.spans[hi][1] - from, still = { uP: P, uM: STILL, uLift: all(1, course.rooms.map((r, i) => f.open[i] ?? 0)) };
        gl.bindVertexArray(made.rooms.vao); gl.colorMask(false, false, false, false); use('depth', still); gl.drawArrays(gl.TRIANGLES, from, many); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL);
        const u = use('rooms', { ...base, ...still, uTone: none }); gl.drawArrays(gl.TRIANGLES, from, many); gl.depthFunc(gl.LESS);
        gl.bindVertexArray(made.stand.vao); for (const { t } of list) { tell(u, { uM: placed(t, 1), uTone: t.hold ? [.05, .30, 1] : t.down ? [.05, .9, .35] : [1, .16, .03] }); gl.vertexAttrib4f(3, 0, 0, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, made.stand.n); }
        gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use('signs', { ...base, ...still, uNames: 0 }); gl.bindVertexArray(made.signs.vao); gl.drawArrays(gl.TRIANGLES, 0, made.signs.n); const dark = [...made.under.filter(b => near(b[4])), ...list.map(({ t }) => [t.x + t.slide, t.z, .5, .4])].slice(0, 32); if (dark.length) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(S.quad.vao); use('under', { ...base, uAt: all(4, dark.flatMap(b => b.slice(0, 4))) }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, dark.length); }
        const m = f.marks.slice(-MARKS); if (m.length) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(S.quad.vao); use('marks', { ...base, uIn: f.room, uAt: all(4, m.flatMap(x => [...x.at, x.size])), uWay: all(4, m.flatMap(x => [...x.way, x.kind])) }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, m.length); }
        gl.depthMask(true); gl.disable(gl.BLEND);
        if (list.length) {
          gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.bindVertexArray(S.cube.vao); let taken = 0; const over = (a, b2) => a[0] < b2[2] && b2[0] < a[2] && a[1] < b2[3] && b2[1] < a[3], spots = list.map(x => onScreen(P, placed(x.t, 1 / 12), x.t.hold ? 15 : 11, [w, h])), union = l => l.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]), again = spots.findLastIndex((q, i) => spots.slice(0, i).some(p => over(p, q)));   // the screen is copied once, and once more before the nearest one that stands in front of another
          let n = -1;
          for (const { t } of list) {
            const W = placed(t, 1 / 12), r = spots[++n]; if (r[2] - r[0] < 2 || r[3] - r[1] < 2) continue; if (!taken || n === again) { const q = taken ? r : union(spots); if (q[2] > q[0] && q[3] > q[1]) grab(w, h, q); taken++; } const from = C.local(t, f.eye, [0, 0, 1]).from, hits = t.hits.slice(-HITS), v = k => all(4, hits.length ? hits.flatMap(k) : [0, 0, 0, 0]);   // the far faces are drawn, so a target you stand against still shows
            gl.bindTexture(gl.TEXTURE_2D, pic.t); use('gel', { ...base, uW: W, uFrom: from, uHold: t.hold ? 1 : 0, uR: [w, h], uPic: 0, uIn: t.room, uHits: hits.length, uJig: t.jig ?? [0, 0, 0, 0], uHitA: v(x => [...x.at, x.wound.hole]), uHitB: v(x => [...x.end, f.t - x.when]), uHitC: v(x => [x.wound.burst, x.wound.peak, x.cut ? x.thrust ? 2 : 1 : 0, 0]), uHitD: v(x => x.cut ? [...x.cut, 0] : [0, 0, 0, x.out ? 1 : 0]) }); gl.drawArrays(gl.TRIANGLES, 0, S.cube.n);
          }
          gl.disable(gl.CULL_FACE);
        }
        gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        for (const b of f.bits) { gl.bindVertexArray(S.none); use('bits', { ...base, uAt: b.at, uWay: b.way, uHow: [f.t - b.when, b.seed, b.glow ? 0 : .8, b.pace], uSize: h * f.F * .5, uCol: b.c }); gl.drawArrays(gl.POINTS, 0, b.n); }
        gl.bindVertexArray(S.quad.vao); for (const b of f.puffs) { const age = f.t - b.when; if (age > b.long) continue; const k = age / b.long; use('puff', { ...base, uAt: b.at.map((v, i) => v + (i === 1 ? .5 : 0) * k + b.way[i] * (1 - Math.exp(-age * 5)) * b.size), uRight: way.right, uUp: way.up, uHow: [k, b.size * (.35 + 1.1 * (1 - Math.exp(-age * 6))), b.seed, b.show * (1 - k) ** 1.6], uCol: b.c }); gl.drawArrays(gl.TRIANGLES, 0, 6); }
        gl.blendFunc(gl.ONE, gl.ONE); if (f.laser) { const l = f.laser, far = Math.hypot(...l.at.map((v, i) => v - f.eye[i])); use('dot', { ...base, uAt: l.at.map((v, i) => v - way.ahead[i] * .03), uRight: way.right, uUp: way.up, uSize: Math.max(.05, far * .030 / f.F), uCol: l.c }); gl.drawArrays(gl.TRIANGLES, 0, 6); if (l.from) { gl.bindVertexArray(S.none); use('ray', { ...base, uA: l.from, uB: l.at, uCol: l.c.map(v => v * .16) }); gl.drawArrays(gl.LINES, 0, 2); } }
        gl.bindVertexArray(null); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
      };
      const cam = { at: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, 1], az: f.yaw, near: .02 }, hue = hues[f.room], lamp = f.thingLight ?? 1, pulse = 1 + .30 * (f.beat ?? 0);
      const rim = '#' + [1, 3, 5].map((i, k) => Math.round(mix(parseInt(hue.slice(i, i + 2), 16), [150, 168, 190][k], .66) * .62).toString(16).padStart(2, '0')).join('');   // the weapon stands under the white strips more than beside the neon
      Show.draw(cv, { w, h, f: f.gunF ?? 1.45, c: [cx, cy], z: 900, t: f.t % 600, cam, hues: [hue, rim, hue, rim, hue], acc: rim, glow: Array(5).fill(.42 * lamp * pulse), beat: 0, lamp: lamp * .82, dry: true, things: f.thing ? [f.thing] : [], fire: f.gunFire, hall: { mirror() {}, room, air: () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (f.flare) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(S.none); gl.bindVertexArray(tri()); Film.lay('flare', { uR: [w, h], uAt: f.flare.at, uHot: f.flare.c, uKind: [f.flare.tight ?? 1, 0] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.disable(gl.BLEND); }
        Film.sighted({ w, h, c: [cx, cy], t: f.t, acc: hue, live: true, ...f.sight, night: f.night }); if (f.shut > .01) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(tri()); Film.lay('shade', { uShow: f.shut }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.disable(gl.BLEND); }
      } } });
      return { P, way };
    }
    return { draw, hues, close() { drop(made.rooms); drop(made.stand); drop(made.signs); gl.deleteTexture(text); } };
  }
  let one = null; const tri = () => one ??= mesh([-1, -1, 3, -1, -1, 3], [2]).vao;
  root.House = { ask, open, facing, FOOT, HUES };
})(globalThis);
