/* Công thức hiệu ứng: mỗi khung hình chỉ phụ thuộc thời gian và hạt giống, nên xem trước và xuất ra giống hệt nhau. */
/* Hạt: n số hạt, life vòng đời (giây), box vùng sinh (nửa rộng, nửa cao), vel hướng bay, spread độ tản, grav rơi, turb lượn, s0→s1 cỡ, look kiểu hạt, c màu đầu và cuối. full: phủ cả khung. */
export const PARTICLES = {
  sparks: { n: 130, life: 1.3, box: [0.12, 0.03], vel: [0, 1.5], spread: 1.1, grav: -1.5, turb: 0.15, s0: 0.02, s1: 0.005, look: 1, c: ["#fff2c0", "#ff6a1a"], add: true },
  dust: { n: 150, life: 9, box: [1, 1], vel: [0.03, 0.05], spread: 0.05, grav: 0, turb: 0.1, s0: 0.013, s1: 0.017, look: 0, c: ["#ffe3a3", "#ffc35a"], add: true, full: true, blink: 0.7 },
  bokeh: { n: 36, life: 10, box: [1, 1], vel: [0.02, 0.04], spread: 0.04, grav: 0, turb: 0.06, s0: 0.09, s1: 0.13, look: 2, c: ["#ffd08a", "#ff9e6b"], add: true, full: true, dim: 0.4, blink: 0.4 },
  snow: { n: 260, life: 7, box: [1.1, 0.1], vel: [0.06, -0.42], spread: 0.07, grav: 0, turb: 0.12, s0: 0.02, s1: 0.02, look: 0, c: ["#ffffff", "#e8f2ff"], full: true, fall: true },
  rain: { n: 340, life: 0.75, box: [1.2, 0.1], vel: [-0.14, -3.2], spread: 0.08, grav: 0, turb: 0, s0: 0.006, s1: 0.006, look: 1, c: ["#dcebff", "#b8d0ee"], full: true, fall: true, stretch: 1.6, dim: 0.5 },
  sparkle: { n: 34, life: 1.5, box: [0.5, 0.5], vel: [0, 0.03], spread: 0.03, grav: 0, turb: 0, s0: 0.1, s1: 0.1, look: 3, c: ["#ffffff", "#ffe9b0"], add: true, blink: 1 },
  petals: { n: 46, life: 7, box: [1.15, 0.1], vel: [0.16, -0.36], spread: 0.12, grav: 0, turb: 0.3, s0: 0.05, s1: 0.05, look: 4, c: ["#ffc1d3", "#ff8fb0"], full: true, fall: true, spin: 1.6 },
  leaves: { n: 34, life: 6.5, box: [1.15, 0.1], vel: [0.2, -0.4], spread: 0.14, grav: 0, turb: 0.36, s0: 0.07, s1: 0.07, look: 5, c: ["#f0a030", "#c2491d"], full: true, fall: true, spin: 1.8 },
  confetti: { n: 150, life: 4.6, box: [1.1, 0.1], vel: [0, -0.62], spread: 0.22, grav: -0.05, turb: 0.2, s0: 0.034, s1: 0.034, look: 6, c: ["", ""], full: true, fall: true, spin: 4 },
  fireflies: { n: 38, life: 6, box: [1, 0.8], vel: [0, 0.03], spread: 0.09, grav: 0, turb: 0.3, s0: 0.05, s1: 0.05, look: 7, c: ["#f4ff9a", "#a8e34a"], add: true, full: true, blink: 1 },
  bubbles: { n: 34, life: 7, box: [1, 0.2], vel: [0.02, 0.36], spread: 0.08, grav: 0, turb: 0.16, s0: 0.036, s1: 0.05, look: 8, c: ["#dff4ff", "#ffd9f4"], full: true, rise: true },
  hearts: { n: 26, life: 5, box: [0.95, 0.2], vel: [0, 0.44], spread: 0.1, grav: 0, turb: 0.16, s0: 0.075, s1: 0.1, look: 9, c: ["#ff5d86", "#ff2f5e"], full: true, rise: true, spin: 0.25 },
  stars: { n: 240, life: 12, box: [1.05, 1.05], vel: [0.006, 0.004], spread: 0.004, grav: 0, turb: 0.004, s0: 0.011, s1: 0.011, look: 0, c: ["#ffffff", "#bcd4ff"], add: true, full: true, blink: 0.9 }
};
/* Trường sáng, khói, lửa: tính từng điểm ảnh. */
export const FIELDS = { fire: { id: 0, c: "#ff7a1c" }, smoke: { id: 1, c: "#d9d6d0" }, fog: { id: 2, c: "#dfe5ea" }, rays: { id: 3, add: true, c: "#ffe2a8" }, flare: { id: 4, add: true, c: "#ffd9a0" }, halo: { id: 5, add: true, c: "#ffe28a" }, energy: { id: 6, add: true, c: "#6bb8ff" }, lightning: { id: 7, add: true, c: "#a9c9ff" }, shockwave: { id: 8, add: true, c: "#ffd2a0" }, portal: { id: 9, add: true, c: "#ff9a3c" }, fireworks: { id: 10, add: true, c: "#ffcf5a" } };
export const isAdd = i => i.type === "vfx" && (i.fx === "aura" || !!(PARTICLES[i.fx]?.add || FIELDS[i.fx]?.add));

export const PARTICLE_VERT = `
attribute vec4 rnd;varying vec2 q;varying vec4 tint;varying float kind;
uniform float time,life,aspect,grav,turb,s0,s1,look,spin,stretch,amount,seed,blink,dim,full,fall,rise,size,env;uniform vec2 box,vel,at;uniform float spread;uniform vec3 c0,c1;
float h(float n){return fract(sin(n*91.7+seed*17.3)*43758.5453);}
vec3 rainbow(float x){return .55+.45*cos(6.2831*(x+vec3(0.,.33,.67)));}
void main(){
 q=position.xy*2.;kind=look;
 float id=rnd.w*997.,age=fract(time/life*(.75+.5*rnd.z)+rnd.x*7.+rnd.y),turn=floor(time/life*(.75+.5*rnd.z)+rnd.x*7.+rnd.y);
 float a=h(id+turn*3.1),b=h(id*1.7+turn*5.3),c=h(id*2.3+turn*1.9),e=h(id*3.1+turn*2.7),t=age*life;
 vec2 span=full>.5?vec2(aspect,1.):vec2(size*2.),p=(vec2(a,b)*2.-1.)*box*span;
 if(fall>.5)p.y=1.08+b*.1;if(rise>.5)p.y=-1.1+b*.1;
 float reach=full>.5?1.:size*2.;
 vec2 v=(vel+(vec2(c,e)*2.-1.)*spread)*reach;
 float go=fall>.5||rise>.5?2.25/max(.2,abs(v.y)*life):1.;
 p+=v*t*(fall>.5||rise>.5?go:1.);p.y+=.5*grav*t*t*reach;
 p+=turb*vec2(sin(t*(1.1+c)+id),cos(t*(.9+e)+id*1.3)*.5)*(.3+.7*min(1.,t))*reach;
 float s=mix(s0,s1,age)*(.55+.9*c)*(full>.5?1.:mix(.7,1.4,size));
 float fade=(fall>.5||rise>.5)?1.:smoothstep(0.,.12,age)*smoothstep(1.,.65,age);
 float tw=blink>0.?mix(1.,pow(.5+.5*sin(time*(2.+4.*e)+id),2.),blink):1.;
 vec2 d=normalize(v*go+vec2(0.,grav*t)+1e-5),l=position.xy*2.*s;
 if(look>.5&&look<1.5){l=vec2(position.x*2.*s*.55,position.y*2.*s*(stretch>0.?stretch*14.:4.+3.*(1.-age)));l=vec2(d.y*l.x+d.x*l.y,-d.x*l.x+d.y*l.y);}
 else if(spin>0.){float r=time*spin*(c-.5)*3.+id;l.x*=.35+.65*abs(cos(time*spin*.8+id));l=vec2(cos(r)*l.x-sin(r)*l.y,sin(r)*l.x+cos(r)*l.y);}
 tint=vec4(look>5.5&&look<6.5&&c0.r<0.?rainbow(h(id)):mix(abs(c0),abs(c1),look>3.5?h(id*.7):age),fade*tw*(dim>0.?dim:1.)*step(rnd.w,amount)*env);
 p+=full>.5?vec2(0.):at;
 gl_Position=vec4((p.x+l.x)/aspect,p.y+l.y,0.,1.);
}`;
export const PARTICLE_FRAG = `
varying vec2 q;varying vec4 tint;varying float kind;uniform float add;
float heart(vec2 p){p.y-=.18;p*=1.25;float a=atan(p.x,p.y)/3.14159,r=length(p),h=abs(a),d=(13.*h-22.*h*h+10.*h*h*h)/(6.-5.*h);return smoothstep(.06,-.06,r-d);}
void main(){
 float r=length(q),a=0.;vec3 c=tint.rgb;
 if(kind<.5)a=exp(-r*r*4.)*step(r,1.);
 else if(kind<1.5)a=exp(-q.x*q.x*5.)*smoothstep(1.,.2,abs(q.y));
 else if(kind<2.5){a=smoothstep(1.,.9,r)*(.45+.4*smoothstep(.55,.95,r));}
 else if(kind<3.5){float s=.02/(abs(q.x)+.02)*smoothstep(1.,.0,abs(q.y))+.02/(abs(q.y)+.02)*smoothstep(1.,.0,abs(q.x));a=min(1.,s*.9*smoothstep(1.,.1,r)+exp(-r*r*30.));}
 else if(kind<4.5){vec2 p=q;float w=.62*sqrt(max(0.,1.-p.y*p.y))*(.75+.25*p.y);a=smoothstep(w,w-.12,abs(p.x));c*=.82+.25*(p.y*.5+.5)-.12*exp(-p.x*p.x*60.);}
 else if(kind<5.5){float w=.5*sin((q.y*.5+.5)*3.1416)*(1.+.25*sin(q.y*18.));a=smoothstep(w,w-.08,abs(q.x));c*=.85+.3*q.y*.5-.25*exp(-q.x*q.x*220.);}
 else if(kind<6.5){a=step(abs(q.x),.8)*step(abs(q.y),.5);c*=.8+.25*q.y;}
 else if(kind<7.5)a=min(1.,exp(-r*r*40.)+.45*exp(-r*r*6.))*step(r,1.);
 else if(kind<8.5){float rim=smoothstep(1.,.93,r);a=rim*(.08+.6*pow(r,6.))+.9*exp(-dot(q-vec2(-.35,.4),q-vec2(-.35,.4))*40.);c=mix(c,vec3(1.),.25);}
 else{a=heart(q);c*=.82+.3*(q.y*.5+.5);c+=.25*exp(-dot(q-vec2(-.3,.35),q-vec2(-.3,.35))*18.);}
 a*=tint.a;if(a<.003)discard;gl_FragColor=vec4(c*a,a);
}`;
export const FIELD_VERT = `varying vec2 uvv;void main(){uvv=position.xy;gl_Position=vec4(position.xy,0.,1.);}`;
export const FIELD_FRAG = `
varying vec2 uvv;uniform float mode,time,aspect,size,amount,seed,phase,env;uniform vec2 at;uniform vec3 tint;
float h(vec2 p){p=fract(p*vec2(123.34,456.21)+seed*.013);p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
float glow(float d,float w){return w/(abs(d)+w);}
float bolt(vec2 p,float k,float sd){float x=(n(vec2(p.y*3.+sd,k))-.5)*.5+(n(vec2(p.y*9.+sd,k+7.))-.5)*.2+(n(vec2(p.y*26.,k+3.))-.5)*.07;return abs(p.x-x);}
void main(){
 vec2 s=uvv*vec2(aspect,1.),p=s-at;float k=max(.12,size)*2.,a=0.;vec2 z=p/k;float r=length(z),g=atan(z.y,z.x);vec3 c=tint;float t=time;
 if(mode<.5){
  vec2 f=z*vec2(1.25,1.)+vec2(0.,.42);float up=clamp(f.y*.62,0.,1.6);
  float q=fbm(vec2(f.x*2.6,f.y*1.7-t*1.9)),q2=fbm(vec2(f.x*5.2+q*1.6,f.y*3.2-t*3.1));
  float w=(.62-.42*up)*(.75+.5*q)*smoothstep(-.06,.12,f.y),body=1.-abs(f.x+(q-.5)*.75*up)/max(.02,w);
  float v=clamp(body,0.,1.)*(1.25-up*1.02)+(q2-.55)*1.05;v=smoothstep(.08,.95,v)*step(-.06,f.y)*smoothstep(1.05,.55,abs(f.x))*smoothstep(1.75,1.2,f.y);
  v*=.55+amount*.75;c=mix(tint*vec3(.75,.32,.25),tint,smoothstep(.05,.42,v));c=mix(c,mix(tint,vec3(1.,.93,.6),.8),smoothstep(.4,.95,v));a=clamp(v*1.35,0.,1.);
 }else if(mode<1.5){
  vec2 f=z*vec2(1.1,.8)+vec2(0.,.36);float up=clamp(f.y,0.,1.8);
  float w1=fbm(vec2(f.x*1.4+seed,f.y*1.2-t*.34)),w2=fbm(vec2(f.x*2.6+w1*2.2+t*.06,f.y*1.9-t*.62+w1));
  float wide=.1+.52*up,edge=exp(-pow((f.x+(w1-.5)*1.1*up)/wide,2.)*1.6);
  a=edge*smoothstep(.26,.78,w2+.16)*smoothstep(-.02,.1,f.y)*smoothstep(1.75,.35,up)*(.35+amount*.95);
  c*=.66+.55*fbm(vec2(f.x*3.+2.,f.y*2.4-t*.62));a=clamp(a,0.,.92);
 }else if(mode<2.5){
  float w1=fbm(s*1.1+vec2(t*.07,seed)),w2=fbm(s*vec2(1.5,2.4)+w1*1.6+vec2(-t*.1,t*.02));
  a=smoothstep(.22,.85,w2)*(.25+.8*amount)*mix(1.,smoothstep(.75,-.9,s.y),.72);c*=.9+.2*w1;a=min(a,.88);
 }else if(mode<3.5){
  vec2 o=s-vec2(at.x*1.15,max(1.25,at.y+.95));if(abs(at.x)<.05)o=s-vec2(-aspect*.95,1.3);float ga=atan(o.x,-o.y),d=length(o);
  float b=fbm(vec2(ga*7.+t*.09,seed))*.6+fbm(vec2(ga*19.-t*.13,seed+4.))*.5;
  a=pow(smoothstep(.36,.92,b),1.6)*smoothstep(3.4,.2,d)*(.25+.8*amount);a*=.86+.14*fbm(s*3.-t*.2);
 }else if(mode<4.5){
  float d=length(p),e=.9+.1*sin(t*2.3);a=(.02/(d*d*9.+.02)*.95+.25*exp(-d*3.2)+glow(p.y,.0035)*exp(-abs(p.x)*1.5)*.75)*e;
  for(int i=1;i<6;i++){float f=float(i);vec2 b=s+at*(f*.42-.9);float rr=.035+.03*mod(f*2.7,3.);float q=length(b);a+=.075*smoothstep(rr,rr*.82,q)*(.5+.5*smoothstep(rr*.4,rr,q));c=mix(c,vec3(.6+.4*sin(f*2.),.7,.9),.05*smoothstep(rr,rr*.8,q));}
  a*=.4+.8*amount;c=mix(c,vec3(1.),exp(-d*14.));
 }else if(mode<5.5){
  vec2 e=vec2(z.x,z.y*3.1);float d=length(e)-.62,w=.028+.01*sin(g*3.+t*2.);a=glow(d,w)*smoothstep(1.25,.0,abs(d)*1.7);a=a*a*1.25*(.4+.75*amount);
  a*=.85+.15*sin(g*2.-t*2.4);c=mix(c,vec3(1.),smoothstep(.55,1.,a)*.7);
 }else if(mode<6.5){
  float v=0.;for(int i=0;i<4;i++){float f=float(i),rr=.34+.13*f+.05*sin(t*1.7+f*2.);float wob=(fbm(vec2(cos(g),sin(g))*1.1+vec2(f*3.,t*.8+f))-.5)*.34;vec2 e=vec2(z.x,z.y*(1.25+.5*sin(f*1.9)));float d=length(e)-rr-wob*rr;float arc=pow(.5+.5*sin(g*(1.+mod(f,2.))+t*(3.2+f)*(mod(f,2.)<.5?1.:-1.)+f*2.1),2.2);v+=pow(glow(d,.012),1.35)*arc;}
  v+=.22*exp(-r*2.6);a=v*(.45+.8*amount)*smoothstep(1.35,.85,r);c=mix(c,vec3(1.),smoothstep(.5,1.4,v)*.75);
 }else if(mode<7.5){
  float beat=floor(t*2.6),e=h(vec2(beat,3.)),on=step(.42-.3*amount,e)*exp(-fract(t*2.6)*2.2);vec2 b=p-vec2((h(vec2(beat,9.))-.5)*k*.9,0.);b/=k*.8;
  float v=pow(glow(bolt(b,beat,1.),.006),1.15)+.55*pow(glow(bolt(b+vec2(.05,.0),beat+20.,b.y>0.?1.:5.),.0035),1.2)*step(b.y,.25);
  v*=smoothstep(1.6,.9,abs(b.y));a=(v*1.9+.12)*on;c=mix(c,vec3(1.),smoothstep(.3,1.,v));
 }else if(mode<8.5){
  float q=fract(phase),rr=q*1.5,d=r-rr;a=glow(d,.03+.05*q)*smoothstep(.55,.0,abs(d))*pow(1.-q,1.4)*1.5+exp(-r*r*7.)*pow(1.-q,7.)*2.2;a*=.4+.8*amount;a+=.35*pow(1.-q,2.)*smoothstep(.62,.8,fbm(vec2(g*4.,r*3.-q*6.)))*smoothstep(rr+.05,rr-.4,r)*step(r,rr);c=mix(c,vec3(1.),clamp(a-.5,0.,.8));
 }else if(mode<9.5){
  vec2 e=vec2(z.x*1.18,z.y*.86);float rr=length(e),gg=atan(e.y,e.x),f=fbm(vec2(cos(gg),sin(gg))*2.1+vec2(t*1.3,rr*2.-t*1.1)),d=rr-.62-(f-.5)*.15;a=pow(glow(d,.03),1.25)*1.2+smoothstep(.62,.1,rr)*.28*fbm(e*4.+vec2(sin(t),t*.7));a+=.8*smoothstep(.7,.95,fbm(vec2(cos(gg-t*.9),sin(gg-t*.9))*7.+vec2(rr*5.,t*1.6)))*smoothstep(.34,.0,abs(d));a*=(.45+.7*amount)*smoothstep(1.25,.9,rr);c=mix(c,vec3(1.,.95,.8),clamp(a-.65,0.,.7));
 }else{
  float v=0.;vec3 m=vec3(0.);for(int i=0;i<4;i++){float f=float(i),q=t*.42+f*.27,id=floor(q),e=fract(q);vec2 o=vec2((h(vec2(id,f))-.5)*k*1.7,(h(vec2(f,id+2.))-.35)*k*.8),b=(p-o)/(k*.75);b.y+=e*e*.3;float d=length(b),gg=atan(b.y,b.x),R=.62*(1.-exp(-e*4.2)),ray=pow(abs(cos(gg*(9.+floor(h(vec2(id,f+5.))*6.)))),26.);float w=(ray*smoothstep(R,R*.35,d)*smoothstep(R*.1,R*.8,d)+.6*glow(d-R,.012)*ray)*pow(1.-e,1.3);vec3 cc=mix(tint,.55+.45*cos(6.2831*(h(vec2(id,f+1.))+vec3(0.,.33,.67))),.65);m+=cc*w;v+=w;}
  a=clamp(v*3.2*(.5+.7*amount),0.,1.);c=v>0.?m/v:tint;c=mix(c,vec3(1.),smoothstep(.6,1.6,v)*.6);
 }
 a=clamp(a,0.,1.)*env;if(a<.002)discard;gl_FragColor=vec4(c*a,a);
}`;
