// 全部著色器。音晶的每一塊碎片都是「從中心往外看的半徑圖」：
// 方向 → (法線, 半徑)，存在八面體展開的貼圖陣列裡，頂點和內部折射都查同一張。
const GLSL = {};

GLSL.common = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp samplerCube;
#define PI 3.14159265
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vn1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h11(i),h11(i+1.),f);}
float vn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec2 sgn(vec2 v){return vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);}
vec2 octEnc(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);return n.y>=0.?n.xz:(1.-abs(n.zx))*sgn(n.xz);}
vec3 octDec(vec2 p){vec3 n=vec3(p.x,1.-abs(p.x)-abs(p.y),p.y);if(n.y<0.)n.xz=(1.-abs(n.zx))*sgn(n.xz);return normalize(n);}
`;

GLSL.fsq = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

// ---------- 碎片半徑圖 ----------
GLSL.bake = GLSL.common + `
uniform float uSize;uniform vec4 uP[24];uniform vec4 uS[18];uniform int uNP,uNS;uniform float uSeed,uWarp;uniform int uFive; // 迴圈次數用 uniform 給，編譯器才不會整段展開五份（編譯快很多）
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
float sm2(float a,float b){float h=max(.030-abs(a-b),0.)/.030;return min(a,b)-h*h*.030*.25;}
vec3 nv(vec3 p){return vec3(vn3(p),vn3(p+17.3),vn3(p+31.7))-.5;}
float field(vec3 d0,out float r2,out float strike){
 vec3 d=normalize(d0+(nv(d0*1.5+uSeed*3.)*.62+nv(d0*3.7+uSeed*5.)*.055)*uWarp);
 float r1=9.;r2=9.;strike=-1.;
 for(int i=0;i<uNP;i++){float c=dot(uP[i].xyz,d);if(c<.02)continue;float r=uP[i].w/c;if(r<r1){r2=r1;r1=sm2(r1,r);}else{if(r<r2)r2=r;r1=sm2(r1,r);}}
 for(int i=0;i<uNS;i++){vec3 c=uS[i].xyz;float R=uS[i].w,b=dot(c,d),q=b*b-dot(c,c)+R*R;if(q<=0.||b<0.)continue;float r=b-sqrt(q);
  if(r<r1){r2=r1;strike=float(i);}else if(r<r2)r2=r;r1=sm2(r1,r);}
 // 斷口上的波紋和整面的起伏
 float l=length(d*r1-vec3(h11(uSeed+strike)-.5,h11(uSeed*2.+strike)-.5,h11(uSeed*3.+strike)-.5)*1.4);
 return r1*(1.+(vn3(d0*3.1+uSeed*7.)-.5)*.060+(vn3(d0*9.+uSeed*2.)-.5)*.013)+sin(l*(15.+9.*h11(strike*3.+uSeed)))*.0020;}
void main(){
 vec2 p=((gl_FragCoord.xy-1.)/(uSize-2.))*2.-1.;
 if(abs(p.x)>1.){p.x=sign(p.x)*(2.-abs(p.x));p.y=-p.y;}
 if(abs(p.y)>1.){p.y=sign(p.y)*(2.-abs(p.y));p.x=-p.x;}
 vec3 d=octDec(p);float r2,st;
 vec3 t=normalize(cross(d,abs(d.y)<.8?vec3(0,1,0):vec3(1,0,0))),u=cross(d,t);float e=.009;
 vec3 D[5]=vec3[5](normalize(d+t*e),normalize(d-t*e),normalize(d+u*e),normalize(d-u*e),d);float H[5]=float[5](0.,0.,0.,0.,0.);
 for(int k=0;k<uFive;k++)H[k]=field(D[k],r2,st); // 最後一次是正中間，r2、st 留它的
 vec3 da=D[0],db=D[1],dc=D[2],dd=D[3];float ra=H[0],rb=H[1],rc=H[2],rd=H[3],r1=H[4];
 vec3 n=normalize(cross(da*ra-db*rb,dc*rc-dd*rd));if(dot(n,d)<0.)n=-n;
 float bend=max(0.,(2.*r1-ra-rb)/e+(2.*r1-rc-rd)/e); // 往外凸的稜
 float ridge=smoothstep(.55,1.5,bend),wide=1.-smoothstep(0.,.09,r2-r1);
 float cloud=vn3(d*r1*4.+uSeed)*.6+vn3(d*r1*9.+uSeed*2.)*.4;
 o0=vec4(n,r1);o1=vec4(ridge,wide,cloud,h11(st+uSeed*5.));
}`;

// ---------- 環境光（反射、折射用的攝影棚燈）----------
GLSL.env = GLSL.common + `
in vec2 uv;uniform int uFace;out vec4 o;
float box(vec3 d,vec3 c,float roll,vec2 s,float soft){c=normalize(c);vec3 up=abs(c.y)>.9?vec3(1,0,0):vec3(0,1,0);
 vec3 r=normalize(cross(up,c)),u=cross(c,r);float z=dot(d,c);if(z<=.02)return 0.;vec2 q=vec2(dot(d,r),dot(d,u))/z;
 q=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*q;vec2 e=abs(q)-s;return 1.-smoothstep(-soft,soft,max(e.x,e.y));}
void main(){
 vec2 p=uv*2.-1.;vec3 d;
 if(uFace==0)d=vec3(1,-p.y,-p.x);else if(uFace==1)d=vec3(-1,-p.y,p.x);else if(uFace==2)d=vec3(p.x,1,p.y);
 else if(uFace==3)d=vec3(p.x,-1,-p.y);else if(uFace==4)d=vec3(p.x,-p.y,1);else d=vec3(-p.x,-p.y,-1);
 d=normalize(d);
 float n=vn3(d*2.3+3.);float n2=vn3(d*5.+9.);
 vec3 c=mix(vec3(.055,.034,.125),vec3(.30,.235,.56),smoothstep(-.7,.9,d.y+.5*(n-.5)));
 c+=vec3(.20,.17,.42)*smoothstep(.45,.8,n2)*.55;
 vec3 W=vec3(.86,.88,1.),K=vec3(1.,.66,.52),O=vec3(1.,.44,.24),B=vec3(.36,.30,.95);
 c+=W*6.6*box(d,vec3(-.65,.95,-.55),.3,vec2(.42,.62),.06);
 c+=W*5.6*box(d,vec3(.75,.85,.7),-.5,vec2(.24,.70),.05);
 c+=W*5.*box(d,vec3(1.,.12,-.25),.15,vec2(.07,.85),.03);
 c+=W*4.*box(d,vec3(-1.,-.1,.45),-.2,vec2(.10,.62),.04);
 c+=W*3.2*box(d,vec3(.1,-.55,-1.),.9,vec2(.16,.5),.05);
 c+=W*2.6*box(d,vec3(-.25,-.7,1.),.6,vec2(.30,.24),.08);
 c+=K*1.45*box(d,vec3(.8,-.45,.75),.4,vec2(.30,.26),.14);
 c+=K*1.5*box(d,vec3(-.85,.2,-.9),-.7,vec2(.18,.42),.12);
 c+=K*1.2*box(d,vec3(-.35,.35,1.),.2,vec2(.14,.40),.10);
 c+=O*2.8*box(d,vec3(.4,-.15,-1.),.5,vec2(.05,.8),.03);
 c+=W*3.4*box(d,vec3(-.5,.5,.9),-.4,vec2(.12,.5),.05);
 c+=W*3.*box(d,vec3(.3,.35,-1.),.5,vec2(.22,.30),.06);
 c+=O*2.6*box(d,vec3(-.9,-.55,.1),1.1,vec2(.05,.6),.03);
 c+=B*.9*box(d,vec3(0.,-1.,.1),.0,vec2(.9,.6),.3);
 c+=B*.8*box(d,vec3(1.,.55,.4),.7,vec2(.5,.4),.2);
 // 切碎，讓折射出來的亮塊有破口，不是一整片
 float cut=smoothstep(.26,.60,vn3(d*5.+20.));c=mix(min(c,vec3(.36,.30,.62)),c,mix(.25,1.,cut));
 o=vec4(c,1);
}`;

// ---------- 背景 ----------
GLSL.bg = GLSL.common + `
in vec2 uv;uniform mat4 uIVP;uniform float uAsp,uT,uG,uFlash,uPr,uBk;out vec4 o;
// 從正上方打下來的紫光：上下、左右的亮度照原片量出來的曲線
vec3 bgCol(vec3 d,vec2 s){
 float dr=(vn3(vec3(s*vec2(1.6,.7),uT*.05))-.5);float x=s.x+dr*.10,y=smoothstep(-1.1,.95,s.y);
 float px=.06+1.05*exp(-x*x/.25),py=.0070+.0760*y;
 // 很淡的光束，慢慢飄
 float ray=vn1((s.x*(1.55-.45*s.y))*7.+uT*.10)*.6+vn1((s.x*(1.55-.45*s.y))*17.-uT*.07)*.4;py*=1.+(ray-.5)*.22*y;
 vec3 c=px*py*mix(vec3(1.,.53,1.85),vec3(1.,.575,2.50),y)*mix(.80,1.,uG);
 vec2 p=s*.5;return c/(1.-.46*smoothstep(.08,.62,dot(p,p)*1.5));}
void main(){vec2 s=uv*2.-1.;vec4 a=uIVP*vec4(s,1,1),b=uIVP*vec4(s,-1,1);vec3 d=normalize(a.xyz/a.w-b.xyz/b.w);
 vec3 c=(bgCol(d,s)*vec3(.93,.93,.96)+vec3(.0032,.0030,.0036))*(1.+uFlash*.22);c=mix(c,c*vec3(.80,.66,.66)+vec3(.0098,.0040,.0185),uPr);c+=uBk*(c*.10+vec3(.0050,.0026,.0105));o=vec4(c,60.);}`;

// ---------- 音晶碎片 ----------
GLSL.shardFn = `
uniform sampler2DArray uSh,uSh2;uniform float uShSize;
vec3 shUV(vec3 d,float l){vec2 p=octEnc(d)*.5+.5;return vec3((p*(uShSize-2.)+1.)/uShSize,l);}
`;
// 把整顆音晶切成一塊一塊：每個方向從中心往外走，碰到「離隔壁那塊比較近」的地方就停，隔壁也停在同一個面上
GLSL.cell = GLSL.common + GLSL.shardFn + `
uniform float uSize;uniform int uN,uMe,uK,uBi;uniform mat4 uMji[16];uniform float uLs[16];
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
float gauge(vec3 v,float l){float n=length(v);return n<1e-4?0.:n/textureLod(uSh,shUV(v/n,l),0.).w;}
float other(vec3 v){float m=9.;for(int j=0;j<uN;j++){if(j==uMe)continue;vec3 q=(uMji[j]*vec4(v,1)).xyz;if(dot(q,q)<2.2)m=min(m,gauge(q,uLs[j]));}return m;}
float F(vec3 v){return gauge(v,uLs[uMe])-other(v);}
void main(){vec2 p=((gl_FragCoord.xy-1.)/(uSize-2.))*2.-1.;
 if(abs(p.x)>1.){p.x=sign(p.x)*(2.-abs(p.x));p.y=-p.y;}
 if(abs(p.y)>1.){p.y=sign(p.y)*(2.-abs(p.y));p.x=-p.x;}
 vec3 d=octDec(p);vec4 b=textureLod(uSh,shUV(d,uLs[uMe]),0.);o1=textureLod(uSh2,shUV(d,uLs[uMe]),0.);o0=b;
 float a=0.,z=-1.;for(int k=1;k<=uK;k++){float t=float(k)/float(uK);if(F(d*b.w*t)>0.){z=t;break;}a=t;}
 if(z>0.){for(int k=0;k<uBi;k++){float m=(a+z)*.5;if(F(d*b.w*m)>0.)z=m;else a=m;}
  vec3 v=d*b.w*a,n;float e=.012;for(int k=0;k<uBi;k++){if(k>2)break;vec3 h=vec3(0);h[k]=e;n[k]=F(v+h)-F(v-h);}n=normalize(n+d*1e-5);if(dot(n,d)<0.)n=normalize(n-d*dot(n,d)*1.02);
  n=normalize(n+(vec3(vn3(v*7.),vn3(v*7.+9.),vn3(v*7.+21.))-.5)*.28);
  o0=vec4(n,b.w*a*1.003);o1.r=smoothstep(.10,.0,1.-a);o1.g=o1.r;}
}`;

// 生長的橫切面：平面加上起伏，切面往上走時起伏會跟著變。h>0 的部分還沒長出來
GLSL.cutFn = `
uniform int uOct;const vec4 RF=vec4(1.25,3.4,9.,23.),RA=vec4(.62,.20,.075,.022);
// 只由平面組成的起伏，斷面才會有稜有角
float tw(vec3 q){vec3 a=abs(fract(vec3(dot(q,vec3(.71,.31,.63)),dot(q,vec3(-.42,.53,.74)),dot(q,vec3(.58,-.66,.48)))*.55)*2.-1.);return max(a.x,a.y)*.6+a.z*.4-.1;}
float relief(vec3 p,vec3 n,float w,float s){vec3 q=p-n*dot(n,p)+n*w*.55+s*7.3;float r=0.;for(int k=0;k<uOct;k++)r+=(tw(q*RF[k]+float(k)*3.7)-.5)*RA[k];vec3 e=p-n*dot(n,p);r+=(abs(fract(length(e-vec3(.55,0.,.35))*7.+tw(q*1.7)*1.6)-.5)-.25)*.045;return r+(.30-1.05*min(dot(e,e),.9)+(vn3(e*4.+s*3.)-.5)*.26)*smoothstep(.30,-.20,w);}
float cutH(vec3 p,vec4 c,float s){return dot(c.xyz,p)-c.w-relief(p,c.xyz,c.w,s);}
`;
// 體積一：密度（r）、正在長的地方（g）。每次形狀改變時一層一層重畫
GLSL.volA = GLSL.common + GLSL.shardFn + GLSL.cutFn + `
uniform vec3 uLo,uHi,uRes3;uniform float uZ;uniform int uN;uniform mat4 uMiA[16];uniform vec4 uCut[16];uniform vec4 uPar[16];out vec4 o;
void main(){vec3 p=mix(uLo,uHi,vec3(gl_FragCoord.xy,uZ+.5)/uRes3);float cell=(uHi.y-uLo.y)/uRes3.y;float sd=9.,em=0.;
 for(int i=0;i<uN;i++){vec3 q=(uMiA[i]*vec4(p,1)).xyz;float l=length(q);if(l>1.6){sd=min(sd,(l-1.25)*uPar[i].z);continue;}
  float s=(l-textureLod(uSh,shUV(normalize(q+1e-5),uPar[i].w),0.).w)*uPar[i].z;
  if(uPar[i].x>0.){float h=cutH(q,uCut[i],uPar[i].y)*uPar[i].z;s=max(s,h);if(s<cell)em=max(em,exp(h*2.6)*smoothstep(.02,.34,-s)*uPar[i].x);}
  sd=min(sd,s);}
 o=vec4(clamp(.5-sd/(cell*2.),0.,1.),em,0,1);}`;
// 體積二：兩盞燈和環境光穿到這裡還剩多少
GLSL.volB = GLSL.common + `
precision highp sampler3D;uniform sampler3D uVA;uniform vec3 uLo,uHi,uRes3,uL1,uL2;uniform float uZ;out vec4 o;
float occ(vec3 p){vec3 q=(p-uLo)/(uHi-uLo);return any(greaterThan(abs(q-.5),vec3(.5)))?0.:textureLod(uVA,q,0.).r;}
float go(vec3 p,vec3 d,float st,int n){float a=0.;for(int i=0;i<n;i++)a+=occ(p+d*st*(float(i)+.6));return a*st;}
void main(){vec3 p=mix(uLo,uHi,vec3(gl_FragCoord.xy,uZ+.5)/uRes3);
 float a=exp(-go(p,uL1,.15,9)*1.9),b=exp(-go(p,uL2,.15,9)*1.9);
 float c=0.;for(int i=0;i<6;i++){vec3 d=i==0?vec3(0,1,0):i==1?vec3(.94,.33,0):i==2?vec3(-.47,.33,.82):i==3?vec3(-.47,.33,-.82):i==4?vec3(.5,-.8,.3):vec3(-.5,-.8,-.3);c+=exp(-go(p,d,.17,4)*1.7);}
 o=vec4(a,b,c/6.,1);}`;
GLSL.noise3 = GLSL.common + `
uniform float uZ;out vec4 o;float tn(vec3 p,float f){p*=f;vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);float r=0.;for(int k=0;k<8;k++){vec3 e=vec3(k&1,(k>>1)&1,(k>>2)&1);vec3 w=mix(1.-u,u,e);r+=w.x*w.y*w.z*h13(mod(i+e,f)+f);}return r;}
void main(){vec3 p=vec3(gl_FragCoord.xy,uZ+.5)/32.;o=vec4(tn(p,4.)*.55+tn(p,8.)*.30+tn(p,16.)*.15,tn(p+.37,8.)*.5+tn(p+.21,16.)*.5,0,1);}`;

GLSL.heroVS = GLSL.common + GLSL.shardFn + GLSL.cutFn + `
layout(location=0) in vec3 aD;uniform mat4 uVP,uM;uniform float uLayer,uCap,uSwell;uniform vec4 uCutP,uCutQ;out vec3 vO;out vec3 vW;invariant gl_Position;
void main(){
 if(uCap>.5){vec3 n=uCutP.xyz,t=normalize(cross(n,vec3(.31,.2,.93))),b=cross(n,t);vec3 p=(t*aD.x+b*aD.y)*1.2+n*uCutP.w;vO=p+n*relief(p,n,uCutP.w,uCutQ.y);}
 else{vec3 d=normalize(aD);vO=d*textureLod(uSh,shUV(d,uLayer),0.).w;}
 vec4 w=uM*vec4(vO,1);vW=w.xyz;gl_Position=uVP*vec4(w.xyz*uSwell,1);}`;
GLSL.cutTest = `
uniform float uCap;uniform vec4 uCutP,uCutQ;uniform float uLayer;
float edgeD(vec3 p){if(uCutQ.x<=0.)return 9.;float r=textureLod(uSh,shUV(normalize(p),uLayer),0.).w;
 if(uCap>.5){float e=r-length(p);if(e<0.)discard;return e;}float h=cutH(p,uCutP,uCutQ.y);if(h>0.)discard;return -h;}
`;
GLSL.depthFS = GLSL.common + GLSL.shardFn + GLSL.cutFn + GLSL.cutTest + `
in vec3 vO;in vec3 vW;out vec4 o;void main(){edgeD(vO);o=vec4(0);}`;

GLSL.heroFS = GLSL.common + `precision highp sampler3D;
` + GLSL.shardFn + GLSL.cutFn + GLSL.cutTest + `
in vec3 vO;in vec3 vW;out vec4 o;
uniform mat4 uVP,uM,uMi,uMh;uniform float uDim,uGain;uniform vec3 uCam,uFwd,uL1,uL2,uLo,uHi;uniform float uT,uGlow,uSwell,uDense,uYoung,uBr,uFr,uWarm,uClear,uMot,uPale,uTop;uniform vec2 uVr;
vec3 vl(vec3 p){return vec3(p.x*uVr.x-p.z*uVr.y,p.y,p.x*uVr.y+p.z*uVr.x);} // 轉回體積自己的座標
uniform samplerCube uEnv;uniform sampler2D uBack;uniform sampler3D uVA,uVB,uNz;uniform int uSteps,uVSteps;
const vec3 YF[4]=vec3[4](vec3(4.6,2.2,0),vec3(11.,4.6,7.),vec3(19.,7.5,3.),vec3(43.,17.,0));const vec4 YA=vec4(.34,.29,.21,.16);
uniform float uWr;float wr(vec3 p){vec4 n=textureLod(uNz,p,0.);return 1.-abs(n.r*.7+n.g*.3-.5)*4.2;}
vec3 wn(vec3 n){return normalize((transpose(uMi)*vec4(n,0)).xyz);}
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(d*d);}
void main(){
 float ed=edgeD(vO);vec3 cam=uCam/uSwell,V=normalize(vW-cam);vec3 dO=normalize(vO);
 vec4 s=textureLod(uSh,shUV(dO,uLayer),0.),ex=textureLod(uSh2,shUV(dO,uLayer),0.);vec3 nO=normalize(s.xyz);
 if(uCap>.5){float h=cutH(vO,uCutP,uCutQ.y);vec3 g=vec3(0);for(int k=0;k<uOct-1;k++){vec3 o3=vec3(0);o3[k]=.012;g[k]=cutH(vO+o3,uCutP,uCutQ.y)-h;}nO=normalize(g);ex.rg=vec2(0);}
 if(uYoung>0.){vec3 q=vO*vec3(9.,5.,9.);nO=normalize(nO+(vec3(vn3(q),vn3(q+17.),vn3(q+31.))-.5)*.62*uYoung);}
 // 中等大小的皺褶：扭過的雜訊取稜線，順著長軸拉長
 float crease=0.;if(uYoung<1.&&uCap<.5){vec3 w=vO+(textureLod(uNz,vO*.31+uLayer*.17,0.).rgr-.5)*.55;vec3 k=vec3(.62,.36,.62)*.72;float e=.035;
  float a=wr(w*k),x=wr((w+vec3(e,0,0))*k),y=wr((w+vec3(0,e,0))*k),z=wr((w+vec3(0,0,e))*k);nO=normalize(nO-(vec3(x,y,z)-a)/e*.10*uWr*(1.-uYoung)*(uFr>0.?.3:1.));crease=smoothstep(.72,1.,a)*(1.-uYoung);}
 vec3 N=wn(nO);if(dot(N,V)>-.02)N=normalize(N-V*(dot(N,V)+.05));
 float ci=clamp(-dot(N,V),0.,1.),F=.04+.96*pow(1.-ci,5.);
 vec3 vH=(uMh*vec4(vO,1)).xyz; // 花紋的座標綁在這一塊自己身上（併好之後的位置），音晶怎麼動花紋都跟著走
 vec4 nz=textureLod(uNz,vH*.55,0.),nz2=textureLod(uNz,vH*1.7+.3,0.);
 float smudge=smoothstep(.40,.62,nz.r*.55+nz2.r*.45);
 // 往裡面走：每一步看這裡有多濃、兩盞燈穿到這裡剩多少
 float gr=h12(gl_FragCoord.xy+fract(uT)*vec2(311.,173.));
 vec3 T=refract(V,N,1./1.32);vec3 Th=normalize((uMh*vec4((uMi*vec4(T,0)).xyz,0)).xyz);float L=2.3,dt=L/float(uVSteps);vec3 acc=vec3(0),thr=vec3(1);vec3 p=vW,Lw=vl(vW),Lt=vl(T);float path=0.;
 for(int i=0;i<uVSteps;i++){float ds=dt*(float(i)+.25+.65*gr);vec3 q=vW+T*ds,qh=vH+Th*ds;vec3 u=(Lw+Lt*ds-uLo)/(uHi-uLo);if(any(greaterThan(abs(u-.5),vec3(.5))))break;
  vec4 a=textureLod(uVA,u,0.);if(a.r>.02){vec3 l=textureLod(uVB,u,0.).rgb;float n=textureLod(uNz,qh*mix(vec3(.62),vec3(.55,.24,.55),uYoung)+.11,0.).r;float dn=uDense*mix(1.,1.35,uYoung)*(.05+2.1*smoothstep(.42,.64,n))*a.r;
   vec3 e=exp(-dn*dt*mix(vec3(1.12,1.22,.78),vec3(1.5,1.8,.62),uYoung));
   vec3 S=(vec3(.52,.63,1.04)*l.r*l.r*.46+vec3(.95,.58,.66)*l.g*l.g*.13+vec3(.15,.14,.50)*l.b*.20)*mix(vec3(1),vec3(.17,.12,.50),uYoung)+vec3(1.,.47,.42)*pow(1.-l.b,1.5)*smoothstep(.44,.60,textureLod(uNz,qh*.42+.41,0.).r)*.5*(1.-uYoung)+vec3(.92,.90,1.25)*a.g*(.10+2.9*smoothstep(.44,.66,n))*a.g*1.7;
   acc+=thr*(1.-e)*S;thr*=e;path+=dt*a.r;p=q;}
 }
 // 背後那一面的折射：只留大塊的明暗和一點粉橘，不留清楚的倒影
 vec3 inner=vec3(0);float fold=0.,deep=0.;if(uCutQ.x<=0.){vec3 d=(uMi*vec4(T,0)).xyz,P=vO*.99;float t=0.,pt=0.,ps=.01;vec3 q=P;float A=dot(d,d),Bq=dot(P,d),C=dot(P,P)-1.7;float st=(-Bq+sqrt(max(Bq*Bq-A*C,0.)))/A/float(uSteps);vec4 hs=vec4(0,1,0,1);
  for(int i=0;i<uSteps;i++){t+=st;q=P+d*t;vec4 h=textureLod(uSh,shUV(normalize(q),uLayer),0.);float sd=h.w-length(q);if(sd<0.){t=mix(pt,t,ps/(ps-sd));q=P+d*t;hs=textureLod(uSh,shUV(normalize(q),uLayer),0.);break;}ps=sd;pt=t;hs=h;}
  vec3 M=-wn(hs.xyz),o1=refract(T,M,1.32);if(dot(o1,o1)<.01)o1=reflect(T,M);
  inner=textureLod(uEnv,o1,3.5).rgb;inner=mix(inner,textureLod(uEnv,reflect(T,M),3.3).rgb,.35);
  vec4 h2=textureLod(uSh2,shUV(normalize(q),uLayer),0.);fold=smoothstep(.05,.8,h2.r+h2.g*.35);deep=smoothstep(.1,1.1,t*length(d));}
 vec4 c4=uVP*vec4((p+T*1.2)*uSwell,1);vec2 sc=clamp(c4.xy/c4.w*.5+.5,.01,.99);
 vec3 back=textureLod(uBack,sc,2.2).rgb*1.1+vec3(.012,.007,.045);
 vec3 vb=(Lw-uLo)/(uHi-uLo);vec3 ls=textureLod(uVB,clamp(vb+vl(N)*.035,0.,1.),0.).rgb;
 float w1=max(0.,dot(N,uL1)*.55+.45),w2=max(0.,dot(N,uL2)*.6+.4);
 vec3 c=acc+thr*(back+inner*mix(uClear,.05,uYoung)*vec3(.70,.72,1.));
 c+=vec3(.60,.58,1.12)*w1*w1*ls.r*.018*(1.-.6*uYoung)+vec3(.80,.62,.90)*w2*w2*ls.g*.02;
 if(uYoung<1.){float M=1.-uYoung,lo=textureLod(uNz,(vH+Th*.35)*vec3(.44,.30,.44)+.37,0.).r,md=textureLod(uNz,(vH+Th*.22)*vec3(.71,.46,.71)+.13,0.).r,fi=textureLod(uNz,(vH+Th*.10)*vec3(1.9,1.1,1.9)+.7,0.).r;
  c*=mix(vec3(1),vec3(.50,.50,.80),fold*M*.62*smoothstep(.25,.8,ci));
  float l0=dot(c,vec3(.3,.5,.2)),pm=smoothstep(.49,.62,lo)*smoothstep(.15,.75,ci)*smoothstep(.05,.6,path);
  c=mix(c,l0*vec3(.84,.79,1.56),.82*M);c=mix(c,(l0*.92+.16)*mix(vec3(1.34,.75,1.26),vec3(1.42,.70,.72),clamp((uWarm-1.)*.35,0.,1.)),clamp(pm*uWarm,0.,1.)*M);
  float cl=smoothstep(.34,.68,md*.72+fi*.28);c*=mix(vec3(1),mix(vec3(.27,.22,.52),vec3(1.30,1.27,1.36),cl),M*uMot);c+=vec3(1.,.42,.26)*smoothstep(.60,.72,lo)*smoothstep(.4,1.,ci)*.30*M;
  c*=mix(vec3(1),vec3(.46,.46,.86),crease*.60*smoothstep(.2,.7,ci));}
 // 還在長的那一塊：邊上是透的深紫，中間一絲一絲的白色雲絮，越靠近切面越亮
 if(uYoung>0.){vec3 rt=normalize(cross(uFwd,vec3(0,1,0)));float lat=dot(vW-vec3(uLo+uHi)*.5,rt)/(.5*length((uHi-uLo).xz)*.72);
  vec3 q=vH+Th*.16,q2=vH+Th*.42;q+=(vec3(vn3(vH*2.3),vn3(vH*2.3+9.),vn3(vH*2.3+21.))-.5)*.34;
  float a=0.,b=vn3(q2*vec3(2.1,1.1,2.1)+11.);
  for(int k=0;k<uOct;k++)a+=vn3(q*YF[k].xyx+YF[k].z)*YA[k];
  float mid=1.-smoothstep(.10,.80,abs(lat+.10)+(b-.5)*.5),th=smoothstep(.05,.7,path);
  float cl=smoothstep(.42,.64,a*.76+b*.24+(mid-.5)*.12),fall=mix(.26,.14+1.05*exp(-max(ed,0.)*1.5),min(1.,uCutQ.x*4.));
  vec3 y=mix(vec3(.022,.011,.130),vec3(.062,.040,.27),smoothstep(.3,.7,a))*(.6+.6*ls.b)+vec3(.12,.085,.34)*cl*(1.-mid)*.55+vec3(.60,.53,.98)*cl*mid*th*fall*.50+vec3(.95,.95,1.12)*pow(cl*mid,3.)*th*fall*.48+vec3(.85,.30,.52)*smoothstep(.50,.80,vn3(q*4.2+5.))*(1.-cl)*mid*fall*.07;
  y+=vec3(.14,.11,.55)*pow(1.-ci,3.)*.30;y*=.72+.28*mid;c=mix(c,y,.97*uYoung);}
 // 表面：粗糙反光。平常只有一層很淡的光，面正對著燈的地方才會爆白
 vec3 R=reflect(V,N);vec3 rf=textureLod(uEnv,R,4.2).rgb;c=mix(c,rf*vec3(.72,.66,1.)*(1.-.75*uYoung),F*mix(.34,.55,uYoung))+rf*vec3(.014,.011,.026)*(1.-.7*uYoung);
 vec3 H1=normalize(uL1-V),H2=normalize(uL2-V),L3=normalize(vec3(-.75,.35,.62)),H3=normalize(L3-V);
 float rg=mix(.34,.22,smudge);
 float sp=ggx(max(0.,dot(N,H1)),rg)*max(0.,dot(N,uL1))*ls.r+ggx(max(0.,dot(N,H3)),rg)*max(0.,dot(N,L3))*.55+ggx(max(0.,dot(N,H2)),rg)*max(0.,dot(N,uL2))*ls.g*.35;
 c+=vec3(1.,.985,1.08)*sp*.105*mix(.10,1.9,smudge)*(1.-.75*uYoung);
 // 稜線：斷斷續續的細亮邊
 float lit=smoothstep(-.35,.8,dot(N,normalize(vec3(-.3,.9,.2))));
 c+=vec3(.92,.90,1.05)*(ex.r*(.03+.55*lit*smoothstep(.46,.72,ex.b))+ex.g*.030)*(1.-.8*uYoung);
 c+=vec3(.9,.9,1.1)*pow(nz2.g,9.)*step(.80,h13(floor(vH*170.)))*.8*ls.r; // 細小的晶面閃點
 // 還在長的斷面：邊緣一顆一顆亮起來
 if(uCutQ.x>0.){float bead=smoothstep(.55,.80,vn3(vO*150.+uT*.6));c+=(1.-.72*uPale)*uCutQ.x*vec3(.95,.94,1.14)*(exp(-ed*130.)*(.30+6.5*bead));
  if(uCap>.5)c+=uCutQ.x*vec3(.90,.88,1.2)*(.02+.75*pow(vn3(vO*3.1+4.),4.)+1.6*pow(vn3(vO*17.),9.));}
 c*=1.+(gr-.5)*.10;c*=(1.+uGlow)*uBr;c*=mix(vec3(1),vec3(.33,.28,.56),uDim*(uCap>.5?.6:1.))*uGain; // 還沒點亮：同一種玻璃，只是暗

 {float l=dot(c,vec3(.3,.5,.2));l=mix(l,l*l*1.7,.45);c=mix(c,l*mix(vec3(.66,.47,1.95),vec3(1.08,1.0,1.30),smoothstep(.18,1.0,l))*1.25+vec3(.016,.008,.060),uPale);
  if(uYoung>0.&&uPale>0.&&uCap<.5&&uFr<=0.){float g=0.;for(int k=0;k<uOct-2;k++){float S=k==0?20.:38.;vec3 q=vO*vec3(S,S*.62,S)+vn3(vO*6.)*3.,id=floor(q),f=fract(q)-.5;float h=h13(id);f+=vec3(h-.5,fract(h*7.)-.5,fract(h*13.)-.5)*.5;g+=step(.60,h)*smoothstep(.24,.05,length(f))*(.35+.65*pow(abs(sin(uT*(.6+h)+h*90.)),4.));}c+=vec3(.92,.88,1.15)*g*uYoung*uPale*(.25+5.*smoothstep(-.1,.75,dot(N,normalize(vec3(-.55,.75,.1)))));}
  c*=mix(1.,mix(.34,2.3,smoothstep(-.35,1.15,vW.y)),uTop);} // 生長鏡頭：淡白透亮、上亮下暗
 if(uFr>0.){float k=dot(N,normalize(-uFwd*.45+vec3(0,.75,0)+cross(uFwd,vec3(0,1,0))*-.5)),b=smoothstep(.36,.70,textureLod(uNz,(vH+Th*.3)*vec3(.40,.26,.40)+uLayer*.13,0.).r*.72+nz.r*.18+nz2.g*.10),h=(.05+.20*smoothstep(-.2,1.,k)+.85*b*b*smoothstep(-.7,.5,k))*mix(.35,1.,smoothstep(.1,.75,ci))*uFr*.86;c+=h*mix(vec3(.56,.38,1.30),vec3(.93,.90,1.16),smoothstep(.12,.70,h));}
 o=vec4(c,dot(vW*uSwell-uCam,uFwd));
}`;

// ---------- 漂浮碎片（便宜版折射，大量 instance）----------
GLSL.fragVS = GLSL.common + GLSL.shardFn + `
layout(location=0) in vec3 aD;layout(location=1) in vec4 i0;layout(location=2) in vec4 i1;layout(location=3) in vec4 i2;
uniform mat4 uVP;uniform float uT,uG,uKick,uMode,uPulse,uE,uLit;uniform vec3 uCam,uFwd;uniform vec4 uTiltQ;
out vec3 vO;out vec3 vW;out vec4 vQ;out vec3 vS;out vec4 vX;
// i0: 位置種子, i1: 尺寸xyz + layer, i2: 轉軸 + 速度
void main(){
 vec3 c;float sc=1.;float fade=1.;
 if(uMode>2.5){c=i0.xyz; // 照原片擺在畫面上的碎片，位置由 render.js 每格算
 }else if(uMode<.5){ // 中型碎片：繞著中軸慢慢飄
  float a=i0.x+uT*.035*(.6+.8*fract(i0.w*7.3));float r=i0.y*(1.+uKick*.05);
  c=vec3(cos(a)*r,i0.z+.12*sin(uT*.5+i0.w*30.),sin(a)*r);
  float vis=smoothstep(i0.w*.45+.08,i0.w*.45+.35,uG);sc=vis;
 }else if(uMode>1.5){ // 炸開的小碎片
  vec3 d=normalize(i0.xyz);float h=fract(i0.w*61.7);float R=(.9+10.5*h*h+1.5*fract(i0.w*17.))*(1.-exp(-uE*(4.+2.*h)))+uE*.25;c=d*R;sc=smoothstep(0.,.04,uE)*(1.35+1.1*exp(-uE*3.));
 }else{ // 小碎屑：波浪狀的環
  float a=i0.x+uT*(.05+.035*sin(i0.w*50.));float ring=i0.y;
  float wide=mix(1.55,1.,smoothstep(.45,.95,uG));
  float w=sin(a*3.+ring*2.1+uT*.25)*.30+sin(a*7.-ring*3.+uT*.4)*.13;
  float r=(ring+w+(fract(i0.w*91.7)-.5)*.34)*wide+uKick*.10*(fract(i0.w*13.)-.2);
  float y=i0.z+mix(.95,0.,smoothstep(.55,.98,uG))+sin(a*2.+ring*1.7)*.22+sin(a*5.+uT*.3)*.10+(fract(i0.w*37.)-.5)*.34+uKick*.12*(fract(i0.w*29.)-.3);
  c=vec3(cos(a)*r,y,sin(a)*r);
  sc=smoothstep(i0.w*.35+.18,i0.w*.35+.32,uG);
 }
 if(uMode<2.5)c=qrot(uTiltQ,c);
 float cd=dot(c-uCam,uFwd);
 if(uMode>.5&&uMode<1.5)sc*=1.+.2*uLit;
 if(uMode<2.5)sc*=uMode<.5?smoothstep(1.2,6.5,cd):smoothstep(.5,1.7,cd); // 不要貼在鏡頭上
 if(uMode<2.5){float D=dot(-uCam,uFwd);if(cd>.05&&cd<D-.3){vec3 e=c-uCam;sc*=smoothstep(1.3,2.5,length(e-uFwd*cd)*D/cd);}} // 擋在音晶前面的讓開
 float an=uT*i2.w+i0.w*40.;vec4 q=vec4(normalize(i2.xyz)*sin(an*.5),cos(an*.5));
 vec3 d=normalize(aD);float r=textureLod(uSh,shUV(d,i1.w),0.).w;
 vO=d*r;vS=i1.xyz*sc;vQ=q;vW=c+qrot(q,vO*vS);vX=vec4(i1.w,i0.w,sc,uMode>2.5?0.:uMode);
 gl_Position=sc<.01?vec4(2,2,2,1):uVP*vec4(vW,1);
}`;
GLSL.fragFS = GLSL.common + GLSL.shardFn + `
in vec3 vO;in vec3 vW;in vec4 vQ;in vec3 vS;in vec4 vX;out vec4 o;
uniform vec3 uCam,uFwd;uniform samplerCube uEnv;uniform float uT,uPulse,uLit;
void main(){vec3 V=normalize(vW-uCam);vec3 d=normalize(vO);vec4 s=textureLod(uSh,shUV(d,vX.x),0.);vec4 ex=textureLod(uSh2,shUV(d,vX.x),0.);
 vec3 iS=1./max(vS,1e-4);iS/=max(iS.x,max(iS.y,iS.z));
 vec3 N=normalize(qrot(vQ,s.xyz*iS));if(dot(N,V)>-.02)N=normalize(N-V*(dot(N,V)+.05));
 float ci=clamp(-dot(N,V),0.,1.);float F=.05+.95*pow(1.-ci,5.);
 vec3 T=refract(V,N,1./1.5);vec4 iq=vec4(-vQ.xyz,vQ.w);vec3 t=qrot(iq,T);
 vec3 e=normalize(vO+t*1.5);vec4 s2=textureLod(uSh,shUV(e,vX.x),0.);vec3 N2=-normalize(qrot(vQ,s2.xyz*iS));
 vec3 T2=refract(T,N2,1.5);if(dot(T2,T2)<.01)T2=reflect(T,N2);
 vec3 c=textureLod(uEnv,T2,vX.w>.5?1.5:5.).rgb;
 float dark=mix(.30,.95,pow(h11(vX.y*77.),2.));
 float z=dot(vW-uCam,uFwd);
 if(vX.w>1.5){ // 炸開的碎片：粉白，被中間的光照亮
  float w=h11(vX.y*53.);vec3 b=mix(vec3(1.05,.62,.62),vec3(.60,.58,1.15),step(.62,w));float l=clamp(dot(N,-normalize(vW))*.5+.6,0.,1.);c=b*(.10+.9*l*l)*(.35+1.5*exp(-length(vW)*.22))+textureLod(uEnv,reflect(V,N),1.).rgb*F*.8+c*.12;
 }else if(vX.w>.5){ // 碎屑：紫，偶爾閃一下
  c=c*vec3(.11,.095,.30)+vec3(.022,.015,.080);
  float tw=pow(max(0.,sin(uT*(1.5+3.*h11(vX.y*9.))+vX.y*90.)),18.);
  c+=textureLod(uEnv,reflect(V,N),0.).rgb*(F*.35+.03+tw*.40)*vec3(.80,.80,1.1);
  c*=1.+uPulse*.6+uLit*1.6;c+=vec3(.42,.40,.70)*uLit*pow(clamp(dot(N,normalize(vec3(-.3,.9,-.2)))*.5+.5,0.,1.),3.)*(.15+.85*h11(vX.y*23.));
 }else{
  {float m=vn3(vO*vec3(3.,1.6,3.)+vX.y*50.)*.65+vn3(vO*vec3(9.,4.,9.)+vX.y*31.)*.35;c=mix(vec3(dot(c,vec3(.33))),c,.25);c=min(c,vec3(1.))*mix(vec3(.12,.085,.42),vec3(.38,.31,.86),dark)*dark+vec3(.042,.026,.160)+vec3(.40,.34,.86)*smoothstep(.42,.70,m)*(.25+.75*dark)*.75*ci;}
  c+=textureLod(uEnv,reflect(V,N),.6).rgb*F*(.55+1.2*uLit);
  float wr=dot(N,normalize(vec3(-.42,.80,-.42)))*.5+.5;c=c*.55+vec3(.40,.36,.80)*wr*wr*(.10+.42*dark)*(.55+.9*ex.b);c+=vec3(.8,.8,1.)*ex.r*.30*dark*ex.b;
  {float hl=pow(clamp(dot(N,normalize(vec3(-.35,.9,-.2)))*.5+.5,0.,1.),5.);c+=uLit*(vec3(.75,.70,1.05)*hl*(.25+.9*h11(vX.y*41.))+vec3(.9,.88,1.1)*ex.r*.5*ex.b);}
 }
 c=mix(vec3(.060,.040,.145),c,exp(-max(z-9.,0.)*.055));
 o=vec4(c,z);}`;

// ---------- 弧線 ----------
GLSL.arcVS = GLSL.common + `
layout(location=0) in vec2 aU;layout(location=1) in vec4 a0;layout(location=2) in vec4 a1;layout(location=3) in vec4 a2;
uniform mat4 uVP;uniform vec3 uCam,uFwd;uniform float uT,uPix,uAsp;uniform vec4 uTiltQ;
out vec3 vN,vTn,vW;out vec4 vA;
uniform float uBz;vec3 path(float s){if(uBz>.5){float q=1.-s;return a0.xyz*q*q+a1.xyz*2.*s*q+a2.xyz*s*s;}float th=a1.x+s*a1.y;float r=a0.x+a0.y*s;float y=a0.z+a0.w*s+.05*sin(th*2.+a1.w*9.);return qrot(uTiltQ,vec3(cos(th)*r,y,sin(th)*r));}
void main(){if(uBz>.5){float s=aU.x;vec3 P=path(s),T=normalize(path(s+.004)-path(s-.004)),B=normalize(cross(T,P-uCam)),U=cross(B,T);float z=dot(P-uCam,uFwd),w=max(a0.w,z*uPix*.55);vec3 N=B*cos(aU.y)+U*sin(aU.y);vW=P+N*w;vN=N;vTn=T;vA=vec4(length(a2.xyz-a0.xyz)*s,a1.w,a2.w,0.);gl_Position=a0.w<=0.?vec4(2,2,2,1):uVP*vec4(vW,1);return;}
 float s=mix(a2.x,a2.y,aU.x);vec3 P=path(s),Q=path(s+.004);vec3 T=normalize(Q-P);
 vec3 up=qrot(uTiltQ,vec3(0,1,0));vec3 B=normalize(cross(T,up));vec3 U=cross(B,T);
 float len=abs(a2.y-a2.x)*abs(a1.y)*a0.x;float e=min(aU.x,1.-aU.x)*len/max(a1.z,1e-3);float cap=sqrt(clamp(1.-pow(1.-min(e*.5,1.),2.),0.,1.));
 float z=dot(P-uCam,uFwd);vec4 cp=uVP*vec4(P,1);vec4 c0=uVP*vec4(0,0,0,1);vec2 sd=(cp.xy/max(cp.w,.05)-c0.xy/c0.w)*vec2(uAsp,1.);
 // 擋在音晶前面的那一段讓開（變細），免得轉到某些角度什麼都看不到
 float way=mix(1.,smoothstep(.20,.75,length(sd)),smoothstep(.8,1.8,c0.w-z)*step(.05,cp.w));float w=max(min(a1.z,z*.0095)*mix(.14,1.,way),z*uPix*.62)*cap;
 vec3 N=B*cos(aU.y)+U*sin(aU.y);vW=P+N*w;vN=N;vTn=T;vA=vec4(s*abs(a1.y)*a0.x,a1.w,a2.z,a2.w);
 gl_Position=len<.02?vec4(2,2,2,1):uVP*vec4(vW,1);}`;
GLSL.arcFS = GLSL.common + `
in vec3 vN,vTn,vW;in vec4 vA;out vec4 o;uniform vec3 uCam,uFwd;uniform float uT,uCu,uBz;
void main(){vec3 N=normalize(vN),T=normalize(vTn),V=normalize(uCam-vW);
 float u=vA.x,sd=vA.y*31.;float z=dot(vW-uCam,uFwd);
 float m=vn1(u*3.1+sd)*.55+vn1(u*11.+sd*2.)*.30+vn1(u*37.+sd*3.+atan(N.y,N.x)*2.)*.35;
 vec3 L1=normalize(vec3(-.75,.75,-.35)),L2=normalize(vec3(.65,.55,.5));
 vec3 H1=normalize(L1+V),H2=normalize(L2+V);
 float s1=pow(max(0.,1.-pow(dot(T,H1),2.)),150.),s2=pow(max(0.,1.-pow(dot(T,H2),2.)),170.);
 float dif=.45+.55*clamp(dot(N,L1)*.5+.5,0.,1.);
 vec3 cu=mix(vec3(.70,.25,.27),vec3(.46,.33,.62),clamp(vn1(u*.35+sd*4.)*1.2-.1+smoothstep(6.,11.,z)*.7,0.,1.));
 cu=mix(cu,vec3(.80,.33,.27),uCu*.8);vec3 c=cu*mix(.22+.75*m,.10+1.25*m*m,uCu)*dif*(1.+uCu*.25);
 float sp=smoothstep(.62,.95,vn1(u*23.+sd*5.))*smoothstep(.35,.8,vn1(u*2.3+sd));
 c+=vec3(1.,.80,.92)*(s1*(.6+3.4*m*m)+s2*(.20+1.2*m*m))*vA.z;
 c+=vec3(1.,.78,.78)*sp*(.75+2.2*(s1+s2))*vA.z*(1.+uCu*.8);
 c+=vec3(1.,.9,.95)*vA.w*(.6+m*1.6);
 float rim=pow(1.-abs(dot(N,V)),2.);c+=vec3(.30,.20,.42)*rim*.35;
 c=mix(vec3(.10,.065,.20),c,exp(-max(z-9.,0.)*.075*(1.-uCu*.8)));
 if(uBz>.5){float l=dot(c,vec3(.3,.5,.2)),w=smoothstep(.62,.86,vn1(u*41.+sd)*.6+vn1(u*9.+sd*3.)*.4+(u<1.?0.:0.));l=l/(1.+l*.9);c=l*vec3(1.06,.54,.74)*(.55+.9*m)*1.25+vec3(.95,.85,1.02)*w*.9;c*=vA.z*1.25;}
 o=vec4(c,z);}`;

// ---------- 加亮層：網格線、電光、光斑（自己跟深度比）----------
GLSL.lineVS = GLSL.common + `
layout(location=0) in vec2 aU;layout(location=1) in vec4 a0;layout(location=2) in vec4 a1;layout(location=3) in vec4 a2;
uniform mat4 uVP;uniform vec2 uRes;uniform float uG,uT,uRt;uniform vec3 uCam,uFwd;out vec4 vA;out vec3 vC;out vec2 vZ;
// a0: 起點+種子, a1: 終點+寬, a2: 出現區間(進,滿,退,留)
void main(){vec4 A=uVP*vec4(a0.xyz,1),B=uVP*vec4(a1.xyz,1);
 float g=smoothstep(a2.x,a2.y,uG)*mix(1.,a2.w,smoothstep(a2.z,a2.z+.12,uG));
 float grow=smoothstep(a2.x,a2.y+.06,uG);
 float nw=.4;if(A.w<nw&&B.w<nw){gl_Position=vec4(2,2,2,1);return;}
 if(A.w<nw)A=mix(A,B,(nw-A.w)/(B.w-A.w));if(B.w<nw)B=mix(B,A,(nw-B.w)/(A.w-B.w));
 vec2 a=A.xy/A.w*uRes,b=B.xy/B.w*uRes;vec2 d=b-a;float l=max(length(d),1e-3);d/=l;
 vec4 P=mix(A,B,aU.x*grow);float w=abs(a1.w);vec2 off=vec2(-d.y,d.x)*aU.y*w*1.8*uRt;
 gl_Position=P+vec4(off/uRes*P.w,0,0);
 vA=vec4(aU.x,aU.y,a0.w,length(a1.xyz-a0.xyz));vZ=vec2(P.w,g*(a1.w<0.?.42:1.));
 vC=a0.w>.90?vec3(1.,.20,.22)*1.1:mix(vec3(.62,.56,1.),vec3(1.,.94,1.05),fract(a0.w*17.));}`;
GLSL.lineFS = GLSL.common + `
in vec4 vA;in vec3 vC;in vec2 vZ;out vec4 o;uniform sampler2D uScene;uniform vec2 uPx;uniform float uT,uTn,uLk;uniform vec3 uCam,uFwd;
void main(){float zs=textureLod(uScene,gl_FragCoord.xy*uPx,0.).a;if(vZ.x>zs)discard;
 float e=1.-abs(vA.y);float a=smoothstep(0.,.55,e);
 float u=vA.x*vA.w;float n=vn1(u*2.6+vA.z*97.),n2=vn1(u*13.+vA.z*31.);
 float dash=smoothstep(.34,.50,n)*(.35+.65*smoothstep(.3,.6,n2));float hot=smoothstep(.72,.95,vn1(u*5.+vA.z*211.+floor(uT*3.)*.37));
 float end=smoothstep(0.,.04,vA.x)*smoothstep(1.,.96,vA.x);
 vec3 cc=mix(vC,vC.r>vC.b*1.4?vC*1.3:vec3(.80,.72,1.25)*max(vC.r,max(vC.g,vC.b)),uTn);o=vec4(cc*a*(dash*.13+hot*.50+uTn*.022)*(1.+.8*uTn)*uLk*end*vZ.y*smoothstep(.8,3.5,vZ.x+dot(uCam,uFwd)),0);}`;

GLSL.sparkVS = GLSL.common + `
layout(location=0) in vec2 aU;layout(location=1) in vec4 a0;layout(location=2) in vec4 a1;layout(location=3) in vec4 a2;
uniform mat4 uVP;uniform vec2 uRes;uniform float uRt;uniform vec4 uTiltQ;out vec4 vA;out vec2 vZ;
// a0: 半徑, 高度, 起角, 角長  a1: 種子, 強度, 粗細, 抖動  a2: 高度斜率, 鋸齒...
vec3 path(float s){float sd=a1.x;float th=a0.z+s*a0.w;float u=s*abs(a0.w)*a0.x;
 float j=(vn1(u*1.5+sd*71.)-.5)*.50+(vn1(u*4.6+sd*133.)-.5)*.20+(vn1(u*13.+sd*57.)-.5)*.030;
 float k=(vn1(u*2.3+sd*41.)-.5)*.40+(vn1(u*9.+sd*19.)-.5)*.14;
 float r=a0.x+k*a1.w;float y=a0.y+a2.x*s+j*a1.w;return qrot(uTiltQ,vec3(cos(th)*r,y,sin(th)*r));}
void main(){float s=aU.x;vec4 A=uVP*vec4(path(s-.004),1),B=uVP*vec4(path(s+.004),1),P=uVP*vec4(path(s),1);
 if(min(min(A.w,B.w),P.w)<.5||a1.y<.004){gl_Position=vec4(2,2,2,1);return;}
 vec2 d=B.xy/B.w*uRes-A.xy/A.w*uRes;d/=max(length(d),1e-3);
 float w=clamp(a1.z*uRes.y*3.4/P.w,3.*uRt,30.*uRt)*(.55+.9*vn1(aU.x*abs(a0.w)*a0.x*2.7+a1.x*51.));
 gl_Position=P+vec4(vec2(-d.y,d.x)*aU.y*w*1.9/uRes*P.w,0,0);
 vA=vec4(s*abs(a0.w)*a0.x,aU.y,a1.x,a1.y);vZ=vec2(P.w,s);}`;
GLSL.sparkFS = GLSL.common + `
in vec4 vA;in vec2 vZ;out vec4 o;uniform sampler2D uScene;uniform vec2 uPx;
void main(){float zs=textureLod(uScene,gl_FragCoord.xy*uPx,0.).a;if(vZ.x>zs)discard;
 float u=vA.x;float n=vn1(u*3.3+vA.z*83.),n2=vn1(u*9.5+vA.z*29.),n3=vn1(u*27.+vA.z*7.);
 float seg=smoothstep(.40,.58,n*.6+n2*.4);float hot=smoothstep(.60,.80,n2*.65+n3*.35);
 float e=1.-abs(vA.y);float core=smoothstep(.35,.9,e),halo=e*e;
 float end=smoothstep(0.,.08,vZ.y)*smoothstep(1.,.90,vZ.y);
 float bd=smoothstep(.45,.9,vn1(u*46.+vA.z*13.));vec3 c=vec3(.17,.13,.85)*halo*(.30+seg*.9+hot*1.1)+vec3(.80,.82,1.12)*core*(.10+seg*(.18+.75*bd)+hot*(1.2+2.4*bd));
 o=vec4(c*vA.w*end,0);}`;

GLSL.dotVS = GLSL.common + `
layout(location=0) in vec2 aU;layout(location=1) in vec4 a0;layout(location=2) in vec4 a1;layout(location=3) in vec4 a2;
uniform mat4 uVP;uniform vec2 uRes;uniform float uRt;uniform vec3 uCam,uFwd;out vec2 vU;out vec4 vA;out vec4 vC;
// a0: 位置+大小(世界)  a1: 顏色+種類  a2: 旋轉,長寬比,種子,-
void main(){vec4 P=uVP*vec4(a0.xyz,1);if(P.w<.45||a0.w<=0.){gl_Position=vec4(2,2,2,1);return;}
 float px=min(a0.w*3.73*uRes.y/P.w,uRes.y*(a1.w>3.5?3.:.15));px=max(px,1.1*uRt);float c=cos(a2.x),s=sin(a2.x);vec2 q=aU*vec2(a2.y,1.);q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
 gl_Position=P+vec4(q*px/uRes*P.w,0,0);vU=aU;vA=vec4(a1.w,a2.z,P.w,px);vC=vec4(a1.xyz,smoothstep(.5,1.5,P.w));}`;
GLSL.dotFS = GLSL.common + `
in vec2 vU;in vec4 vA;in vec4 vC;out vec4 o;uniform sampler2D uScene;uniform vec2 uPx;
void main(){float zs=textureLod(uScene,gl_FragCoord.xy*uPx,0.).a;float vis=smoothstep(-.05,.25,zs-vA.z);if(vis<=0.)discard;
 float r=length(vU);float a;vec3 c=vC.rgb;
 if(vA.x<.5){a=exp(-r*r*5.)*smoothstep(1.,.7,r);}                                   // 塵
 else if(vA.x<1.5){float d=smoothstep(1.,.86,r);a=d*(.05+vA.y*.5+.55*smoothstep(.55,.90,r));c=mix(c,c*vec3(1.25,.92,.86),smoothstep(.0,.8,vU.x));} // 失焦光圈
 else if(vA.x<2.5){vec2 p=vU+(vec2(vn3(vec3(vU*1.7,vA.y*50.)),vn3(vec3(vU*1.7,vA.y*50.+9.)))-.5)*.30;            // 失焦碎晶：軟邊、形狀不規則
  float q=length(p),n=vn3(vec3(vU*1.6,vA.y*31.));a=smoothstep(.92,.42,q)*(.45+.9*n)*smoothstep(1.,.85,r);}
 else{float an=atan(vU.y,vU.x);float n=.86+.28*vn3(vec3(cos(an)*3.3+7.,sin(an)*3.3+7.,vA.y));float q=r/n;c=c*smoothstep(.36,.22,q)*7.+vec3(1.,.70,.78)*exp(-q*q*11.)*.75*smoothstep(1.,.6,r);o=vec4(c*vC.a,0);return;} // 爆炸中間的光
 o=vec4(c*a*vC.a*vis,0);}`;

// ---------- 後製 ----------
GLSL.dof = GLSL.common + `
in vec2 uv;out vec4 o;uniform sampler2D uScene;uniform vec2 uPx;uniform float uFocus,uK,uMax,uDef,uDz;uniform int uN;
float coc(float z){return clamp(max(abs(z-uFocus)/z-uDz,0.)*uK+uDef,0.,uMax);}
void main(){vec4 c=texture(uScene,uv);float cc=coc(c.a);float rot=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 acc=min(c.rgb,vec3(9.));float W=1.,near=0.;
 for(int i=0;i<uN;i++){float f=sqrt((float(i)+.5)/float(uN));float r=f*uMax;float a=float(i)*2.39996+rot;vec2 d=vec2(cos(a),sin(a))*r;
  vec4 s=textureLod(uScene,uv+d*uPx,0.);float k=coc(s.a);if(s.a>c.a)k=min(k,cc*1.6);
  float w=smoothstep(r-1.2,r+.8,k);acc+=min(s.rgb,vec3(9.))*w;W+=w;if(s.a<c.a-.4)near+=w;}
 near/=float(uN);o=vec4(acc/W,max(smoothstep(.35,1.6,cc),clamp(near*2.6,0.,1.)));}`;
GLSL.mix = GLSL.common + `
in vec2 uv;out vec4 o;uniform sampler2D uScene,uDof;uniform vec2 uPx;void main(){vec3 a=texture(uScene,uv).rgb;ivec2 q=ivec2(gl_FragCoord.xy),m=textureSize(uScene,0)-1;
 // 去掉單顆的亮暗雜點：夾在上下左右四格的範圍裡
 vec3 n0=texelFetch(uScene,clamp(q+ivec2(1,0),ivec2(0),m),0).rgb,n1=texelFetch(uScene,clamp(q-ivec2(1,0),ivec2(0),m),0).rgb,n2=texelFetch(uScene,clamp(q+ivec2(0,1),ivec2(0),m),0).rgb,n3=texelFetch(uScene,clamp(q-ivec2(0,1),ivec2(0),m),0).rgb;
 vec3 av=(n0+n1+n2+n3)*.25,sd=sqrt(max(((n0-av)*(n0-av)+(n1-av)*(n1-av)+(n2-av)*(n2-av)+(n3-av)*(n3-av))*.25,0.));
 a=clamp(a,av-sd*.55-.004,av+sd*.75+.004);
 vec4 b=(texture(uDof,uv+uPx*vec2(.9,.4))+texture(uDof,uv+uPx*vec2(-.4,.9))+texture(uDof,uv+uPx*vec2(-.9,-.4))+texture(uDof,uv+uPx*vec2(.4,-.9)))*.25;o=vec4(mix(a,b.rgb,b.a),1);}`;
GLSL.down = GLSL.common + `
in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uFirst;
vec3 S(vec2 d){vec3 c=min(texture(uTex,uv+d*uPx).rgb,vec3(14.));if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.42,1.6,l);c/=1.+l*.06;}return c;}
void main(){vec3 c=S(vec2(0))*.25+(S(vec2(1,1))+S(vec2(-1,1))+S(vec2(1,-1))+S(vec2(-1,-1)))*.125
 +(S(vec2(2,0))+S(vec2(-2,0))+S(vec2(0,2))+S(vec2(0,-2)))*.0625;o=vec4(c,1);}`;
GLSL.up = GLSL.common + `
in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uW;
void main(){vec3 c=texture(uTex,uv).rgb*.25;vec2 p=uPx*1.1;
 c+=(texture(uTex,uv+vec2(p.x,0)).rgb+texture(uTex,uv-vec2(p.x,0)).rgb+texture(uTex,uv+vec2(0,p.y)).rgb+texture(uTex,uv-vec2(0,p.y)).rgb)*.125;
 c+=(texture(uTex,uv+p).rgb+texture(uTex,uv-p).rgb+texture(uTex,uv+vec2(p.x,-p.y)).rgb+texture(uTex,uv+vec2(-p.x,p.y)).rgb)*.0625;o=vec4(c*uW,1);}`;
GLSL.final = GLSL.common + `
in vec2 uv;out vec4 o;uniform sampler2D uHdr,uBloom;uniform float uT,uCA,uBl,uAsp,uRt;uniform vec3 uWh;
vec3 shoulder(vec3 x){vec3 a=min(x,vec3(.55));vec3 b=max(x-.55,0.);return a+.45*(1.-exp(-b/.45*.92));}
void main(){vec2 p=uv-.5;float r2=dot(p*vec2(uAsp,1.)/max(uAsp,1.)*1.3,p*vec2(uAsp,1.)/max(uAsp,1.)*1.3);vec2 d=p*(.0008+.0075*r2)*uCA;
 vec3 c;c.r=texture(uHdr,uv+d).r;c.g=texture(uHdr,uv).g;c.b=texture(uHdr,uv-d).b;
 vec3 b;b.r=texture(uBloom,uv+d*1.6).r;b.g=texture(uBloom,uv).g;b.b=texture(uBloom,uv-d*1.6).b;
 c+=b*uBl;
 if(uWh.x+uWh.y+uWh.z>0.){float q=length((uv-vec2(-.40,.5))*vec2(uAsp,1.4));if(uWh.x>0.)c=mix(c,vec3(.12,.075,.24)*(.3+uv.y),uWh.x);c+=vec3(3.,2.8,3.4)*uWh.x*smoothstep(1.32,1.22,q)+vec3(1.0,.62,1.1)*uWh.x*exp(-max(q-1.25,0.)*9.);c*=1.+uWh.z*vec3(.62,.28,.30);c+=vec3(1.1,.55,.55)*pow(uWh.z,9.)*.8+vec3(5.,4.6,5.2)*uWh.y*uWh.y;}
 c*=1.-.46*smoothstep(.08,.62,dot(p,p)*1.5);
 float l=dot(c,vec3(.25,.6,.15));c+=vec3(.0015,.0006,.004);
 c=mix(vec3(l),c,1.05);c=max(c-.0022,0.)*1.02;
 c=shoulder(c);c=pow(c,vec3(1./2.2));
 float g=h12(floor(gl_FragCoord.xy/max(uRt,1.))+fract(uT)*vec2(713.,391.));c+=(g-.5)*.018;
 o=vec4(c,1);}`;

// ---------- 爆炸：金色噴濺、蝴蝶、花 ----------
// 金色噴濺：七八股像液體的金粉，全部在頂點著色器裡算
GLSL.goldVS = GLSL.common + `
uniform mat4 uVP;uniform vec2 uRes;uniform float uE,uRt;out vec4 vC;out float vZ;
void main(){float id=float(gl_VertexID);float j=floor(h11(id*.137+1.)*9.);float s=pow(h11(id*.311+2.),.75),a=6.2832*h11(id*.173+3.),h=h11(id*.219+4.);
 float ja=j*2.39996+.6;float jy=1.-2.*(j+.5)/9.;float js=sqrt(1.-jy*jy);vec3 d=normalize(vec3(cos(ja)*js,jy,sin(ja)*js)+.25*vec3(h11(j+7.)-.5,h11(j+8.)-.5,h11(j+9.)-.5));
 vec3 b=normalize(cross(d,vec3(.3,.2,.9))),u=cross(b,d);
 float E=1.-exp(-uE*13.);float L=(1.5+1.5*h11(j+20.))*E;
 float bend=.55*(h11(j+30.)-.5);float ang=a+s*3.*(h11(j+40.)-.5);
 float w=(.10+.26*h11(j+50.))*(.35+1.1*s*s)*(.6+.4*sin(ang*3.+j*2.+s*5.));w*=mix(1.,.55+.9*h,.5); // 薄薄一層殼，邊緣是破的
 vec3 p=d*(.25+L*s*(.86+.20*sin(ang*2.+j)+.10*h))+(b*cos(ang)+u*sin(ang))*w*(.5+.5*E)+b*bend*L*s*s*1.3;
 vec3 n=vec3(vn3(p*2.3+j),vn3(p*2.3+19.),vn3(p*2.3+37.))-.5;float t=max(0.,uE-.12);p+=n*(.25+1.7*t)+d*t*.25*h;p.y-=.10*t*t;
 vec4 P=uVP*vec4(p,1);float life=1.-smoothstep(.45+1.1*h,.9+1.3*h,uE);
 if(P.w<.4||life<=0.){gl_Position=vec4(2,2,2,1);gl_PointSize=1.;return;}
 gl_Position=P;gl_PointSize=clamp((.013+.020*h*h)*(1.+1.6*exp(-uE*5.))*3.73*uRes.y/P.w,1.4*uRt,22.*uRt);float br=(.8+1.5*pow(h11(id*.71),4.)*2.)*life*(1.2+7.*exp(-uE*6.));
 vC=vec4(mix(vec3(1.,.58,.16),vec3(1.,.86,.50),h)*br,1);vZ=P.w;}`;
GLSL.goldFS = GLSL.common + `
in vec4 vC;in float vZ;out vec4 o;uniform sampler2D uScene;uniform vec2 uPx;
void main(){float zs=textureLod(uScene,gl_FragCoord.xy*uPx,0.).a;if(vZ>zs+.1)discard;float r=length(gl_PointCoord-.5)*2.;o=vec4(vC.rgb*smoothstep(1.,.3,r)*.62,0);}`;
// 蝴蝶：左右兩片翅膀，形狀在像素著色器裡切
GLSL.flyVS = GLSL.common + `
layout(location=0) in vec3 aD;layout(location=1) in vec4 i0;layout(location=2) in vec4 i1;layout(location=3) in vec4 i2;
uniform mat4 uVP;uniform vec3 uCam,uFwd;uniform float uE;out vec2 vU;out vec3 vN,vW;out float vS;
// i0: 方向+最後的距離  i1: 大小, 出現時間, 拍翅速度, 相位  i2: 身體轉向
void main(){float e=max(0.,uE-i1.y);float k=1.-exp(-e*3.4);vec3 c=i0.xyz*i0.w*mix(.25,1.,k)+vec3(sin(uE*1.7+i1.w),.6*sin(uE*2.3+i1.w*2.)+.35*e,cos(uE*1.3+i1.w))*.10*(1.+e);
 float fl=.55+.75*(.5+.5*sin(uE*i1.z+i1.w));float ca=cos(fl),sa=sin(fl);vec3 l=vec3(aD.x*ca*aD.z,aD.x*sa,aD.y);vec3 n=vec3(-sa*aD.z,ca,0);
 vec4 q=normalize(i2);float s=i1.x*smoothstep(0.,.16,e);vW=c+qrot(q,l)*s;vN=qrot(q,n);vU=aD.xy;vS=i1.w;
 float z=dot(c-uCam,uFwd);s*=smoothstep(.8,2.,z);vW=c+qrot(q,l)*s;gl_Position=s<.002?vec4(2,2,2,1):uVP*vec4(vW,1);}`;
GLSL.flyFS = GLSL.common + `
in vec2 vU;in vec3 vN,vW;in float vS;out vec4 o;uniform vec3 uCam,uFwd;uniform float uE;
float el(vec2 p,vec2 c,vec2 r,float a){p-=c;float s=sin(a),k=cos(a);p=vec2(k*p.x+s*p.y,-s*p.x+k*p.y)/r;return length(p);}
void main(){float w=.035*sin(atan(vU.y,vU.x)*17.);float A=el(vU,vec2(.50,.40),vec2(.64,.36),.62)+w,B=el(vU,vec2(.30,-.30),vec2(.37,.34),-.8)+w*1.5;float m=min(A,B);if(m>1.)discard;
 float an=atan(vU.y,vU.x+.02);float vein=smoothstep(.10,.0,abs(fract(an*5.2)-.5)-.02)*smoothstep(.08,.3,length(vU));
 vec3 V=normalize(uCam-vW),L=normalize(-vW);float back=abs(dot(normalize(vN),L)),sp=pow(abs(dot(reflect(-V,normalize(vN)),L)),6.);float near=1.6/(1.+length(vW)*length(vW)*.10);
 vec3 c=mix(vec3(1.0,.74,.44),vec3(1.05,.95,.80),smoothstep(1.,.2,m))*(1.-.42*vein)*(1.-.35*smoothstep(.86,1.,m));
 c*=(.42+.75*back*near+1.5*sp*near)*(1.+2.2*exp(-uE*2.2));o=vec4(c,dot(vW-uCam,uFwd));}`;
// 花瓣和小葉子
GLSL.petVS = GLSL.common + `
layout(location=0) in vec2 aU;layout(location=1) in vec4 i0;layout(location=2) in vec4 i1;layout(location=3) in vec4 i2;
uniform mat4 uVP;uniform vec3 uCam,uFwd;uniform float uE;out vec2 vU_;out vec3 vN,vW;out float vK;
// i0: 根部+出現時間  i1: 朝向+長  i2: 側向+寬；長度是負的代表枝條上的葉子
void main(){float k=smoothstep(0.,.62,uE-i0.w);k=k*(1.6-.6*k);vec3 d=normalize(i1.xyz),s=normalize(i2.xyz-d*dot(i2.xyz,d)),n=cross(s,d);float L=abs(i1.w)*k*1.6,W=i2.w*k*1.6;float v=aU.y,u=aU.x;
 float sh=pow(sin(3.1416*pow(clamp(v,.001,.999),.62)),.7);float cu=i1.w<0.?.25:.55;
 vec3 b=i0.xyz*1.6*mix(.35,1.,smoothstep(0.,.9,uE-i0.w+.25));
 vW=b+d*L*v+s*u*W*sh+n*(L*cu*(v*v-.35*v)-W*.45*(1.-u*u)*sh*.8);vN=normalize(n-d*cu*(2.*v-.35)+s*u*.9);vU_=aU;vK=fract(dot(i0.xyz,vec3(3.1,5.7,9.3)));if(i1.w<0.)vK+=2.;
 gl_Position=k<=0.?vec4(2,2,2,1):uVP*vec4(vW,1);}`;
GLSL.petFS = GLSL.common + `
in vec2 vU_;in vec3 vN,vW;in float vK;out vec4 o;uniform vec3 uCam,uFwd;uniform float uE;uniform samplerCube uEnv;
void main(){vec2 vU=clamp(vU_,vec2(-1,0),vec2(1));vec3 N=dot(vN,vN)>1e-6?normalize(vN):vec3(0,1,0),V=normalize(uCam-vW),L=-vW/max(length(vW),1e-3);if(dot(N,V)<0.)N=-N;float r=length(vW);float leaf=step(1.5,vK),h=fract(vK);
 float st=.5+.5*sin(vU.x*26.+sin(vU.y*7.)*1.5);vec3 b=mix(mix(vec3(.62,.28,.36),vec3(.50,.32,.52),h),vec3(.52,.42,.72),leaf);b*=.50+.34*st;b=mix(b,vec3(.75,.55,.62),.5*vU.x*vU.x*vU.x*vU.x);
 float d=dot(N,L),th=max(0.,-d)*.8+max(0.,d);float fall=3.2/(1.+r*r*1.1);
 vec3 R=reflect(-V,N);vec3 c=b*(.13+th*fall)+textureLod(uEnv,R,2.).rgb*vec3(.55,.42,.60)*(.16+.6*pow(clamp(1.-dot(N,V),0.,1.),3.))+vec3(1.,.72,.70)*pow(max(0.,dot(R,L)),9.)*fall*.55;
 c+=vec3(.30,.24,.75)*.22*max(0.,N.y);if(!(c.r>=0.&&c.g>=0.&&c.b>=0.))c=b*.2;o=vec4(min(c,vec3(9.)),dot(vW-uCam,uFwd));}`;
