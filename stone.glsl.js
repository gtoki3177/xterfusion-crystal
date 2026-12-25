// 第一顆石頭的著色器：斷面高度圖 → 逐像素走進石頭裡
GLSL.stoneFn = `
uniform sampler2D uPro;uniform vec4 uBox;uniform float uAmp,uGk,uTwo;float uPh;const float ZR=-.10,ZF=.34;
float frontZ(float x){return ZF-.42*pow(abs(x+.02),2.2);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
// 有稜有角的破面：每一格是一個斜的三角錐坑，全部由平面組成，平面和平面交在一起就是銳利的稜
vec2 gD;float gH; // 最靠近的那一片：離中心多遠、它的亂數
float scoop(vec2 p,float s,float k,out float cr){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec3 h=h33(vec3(i+g,s));float w=.5+.5*sin(uPh*(1.2+h.y*1.6)+h.z*6.283);
  vec2 d=g+vec2(h.x,h.y)*.86+.07-f;d+=.10*vec2(sin(uPh+h.z*9.),cos(uPh*.8+h.x*9.));float an=h.z*6.283+h.x*3.;vec2 u=vec2(cos(an),sin(an)),n2=vec2(-u.y,u.x);float x1=dot(d,u),y1=dot(d,n2)*.866,v=max(x1,max(-.5*x1+y1,-.5*x1-y1))*k+dot(d,h.zx-.5)*.9+w*.55;if(v<a){b=a;a=v;gD=d;gH=h.x;}else b=min(b,v);}
 cr=b-a;return a;}
// 石頭敲開的紋路：從破裂點往外一圈一圈的貝殼紋（一邊陡一邊緩），越外圈越多放射狀的細裂紋
float shell(float n,float f,float amp){vec2 q=gD+vec2(cos(gH*40.),sin(gH*40.))*.62;float r=length(q),w=r*f+n*1.6+gH*7.,k=fract(w),rib=min(k*1.35,(1.-k)*3.86)-.5;
 float an=atan(q.y,q.x)*(9.+floor(gH*6.))+n*2.2+r*2.,hk=abs(fract(an)-.5)*2.-.5;return (rib*(.55+.9*fract(gH*13.+floor(w)*.618))+hk*.55*smoothstep(.35,1.1,r))*amp;}
float detail(vec2 p,out float cr){vec2 w=p+(vec2(vn3(vec3(p*2.1,uPh*.3)),vn3(vec3(p*2.1+7.,uPh*.3)))-.5)*.13;w+=(vec2(vn3(vec3(p*7.,3.)),vn3(vec3(p*7.+7.,3.)))-.5)*.022;
 float c1,c2,c3,n1=vn3(vec3(p*4.3,5.));float a=scoop(w*vec2(2.3,2.9),1.,1.1,c1)-.5,s1=shell(n1,7.,.0105),b=scoop(w*vec2(5.6,6.6)+3.,2.,1.2,c2)-.5,s2=shell(n1,4.,.0060),c=scoop(w*15.+5.,3.,1.2,c3)-.5;
 cr=min(c1,min(c2*1.3,c3*3.));
 return a*.25+b*.125+c*.016+s1+s2+(vn3(vec3(p*46.,uPh))-.5)*.0022+(vn3(vec3(p*110.,uPh))-.5)*.0010;}
float hgt(vec2 q,out float cr){vec4 a=texture(uPro,vec2((q.x-uBox.x)/(uBox.y-uBox.x)*(127./128.)+.5/128.,.5));float zf=frontZ(q.x),s=clamp((q.y-ZR)/max(zf-ZR,.05),0.,1.);
 float c0,c1;uPh=2.1;vec2 q2=q+vec2(uTwo*3.,0.);float d0=detail(q2,c0);uPh=5.3;float d1=detail(q2+vec2(4.7,2.9),c1);cr=mix(c0,c1,uGk);float d=mix(d0,d1,uGk)+(vn3(vec3(q2*3.1,8.))-.5+.5*(vn3(vec3(q2*7.3,3.))-.5))*.95*(uGk-.5),bowl=mix(4.*s*(1.-s)*.16,0.,uTwo);
 float b=mix(a.r,a.g,mix(smoothstep(0.,1.,s),s,uTwo))-bowl-max(0.,ZR-q.y)*mix(.55,1.3,uTwo);
 return b+(d+.02)*uAmp*mix(.85,1.,min(1.,abs(q.y-ZR)*6.));}
`;
GLSL.stoneH = GLSL.common + GLSL.stoneFn + `
in vec2 uv;out vec4 o;void main(){vec2 q=vec2(mix(uBox.x,uBox.y,uv.x),mix(uBox.z,uBox.w,uv.y));float cr;float h=hgt(q,cr);o=vec4(h,cr,0,1);}`;
GLSL.stoneN = GLSL.common + `
in vec2 uv;out vec4 o;uniform sampler2D uH;uniform vec4 uBox;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(uH,0)-1;vec4 c=texelFetch(uH,p,0);
 float x0=texelFetch(uH,max(p-ivec2(1,0),ivec2(0)),0).r,x1=texelFetch(uH,min(p+ivec2(1,0),m),0).r,y0=texelFetch(uH,max(p-ivec2(0,1),ivec2(0)),0).r,y1=texelFetch(uH,min(p+ivec2(0,1),m),0).r;
 vec2 e=2.*vec2(uBox.y-uBox.x,uBox.w-uBox.z)/vec2(m+1);o=vec4(c.r,(x1-x0)/e.x,(y1-y0)/e.y,c.g);}`;
GLSL.stoneFS = GLSL.common + `precision highp sampler3D;
in vec2 uv;out vec4 o;
uniform sampler2D uHt;uniform sampler3D uNz;uniform samplerCube uEnv;uniform vec4 uBox,uKey,uPl[10];uniform vec3 uCam,uFwd,uOff;uniform mat4 uVP,uIVP;uniform float uT,uTwo,uSc,uBase,uMelt;uniform int uNP,uN1,uN2,uBi;
uniform sampler2D uS1;uniform vec3 uFast; // 第二遍：x 是不是第二遍，yz 把距離換成深度
vec4 ht(vec2 q){return textureLod(uHt,(q-uBox.xz)/(uBox.yw-uBox.xz),0.);}
float up(vec3 p){return p.y-ht(p.xz).r;}
float nz(vec3 p){return textureLod(uNz,p,0.).r;}
float nf(vec3 p){return textureLod(uNz,p,0.).g;}
float wr(vec3 p){vec4 n=textureLod(uNz,p,0.);return 1.-abs(n.r*.7+n.g*.3-.5)*4.2;} // 皺褶的稜線，跟長完的音晶同一種
// 亮的硬邊色塊：石頭裡看到另一邊的切面
// 亮度對顏色：從原片量出來的（深靛 → 紫 → 淡紫 → 白）
vec3 ramp(float l){vec3 c=mix(vec3(1.02,.45,2.34),vec3(.86,.40,2.72),smoothstep(.012,.07,l));c=mix(c,vec3(.90,.55,2.27),smoothstep(.09,.20,l));c=mix(c,vec3(.92,.70,1.88),smoothstep(.20,.33,l));c=mix(c,vec3(.92,.80,1.60),smoothstep(.33,.50,l));c=mix(c,vec3(.95,.99,1.11),smoothstep(.50,.90,l));return c*l;}
vec3 facets(vec3 p,vec3 d){vec3 w=p*vec3(3.6,2.6,3.6)+(vec3(vn3(p*3.),vn3(p*3.+9.),vn3(p*3.+17.))-.5)*1.5;vec3 i=floor(w),f=fract(w);float a=9.,b=9.,id=0.;
 for(int k=0;k<uBi*uBi*uBi;k++){vec3 g=vec3(k%uBi,(k/uBi)%uBi,k/(uBi*uBi))-1.;float h=h13(i+g+3.1);vec3 c=g+.5+(vec3(h,fract(h*17.3),fract(h*91.7))-.5)*.8-f;float v=dot(c,c);if(v<a){b=a;a=v;id=h;}else b=min(b,v);}
 return vec3(id,b-a,fract(id*37.7));}
void main(){
 // 第二遍（高解析度）：平順的地方直接用第一遍的顏色，只有輪廓和稜線重算
 if(uFast.x>.5){ivec2 m=textureSize(uS1,0),q=clamp(ivec2(uv*vec2(m)),ivec2(0),m-1);vec4 c=texelFetch(uS1,q,0);float a0=c.a,a1=c.a,l0=9.,l1=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec4 k=texelFetch(uS1,clamp(q+ivec2(x,y),ivec2(0),m-1),0);a0=min(a0,k.a);a1=max(a1,k.a);float l=dot(k.rgb,vec3(.3,.5,.2));l=l/(.25+l);l0=min(l0,l);l1=max(l1,l);}
  if(a1<0.)discard;
  if(a0>0.&&a1-a0<.03*a0&&l1-l0<.22){if(uMelt>0.&&h12(gl_FragCoord.xy+17.)<uMelt)discard;vec4 u=uFast.x>1.5?c:textureLod(uS1,uv,0.);gl_FragDepth=(uFast.y*u.a+uFast.z)/u.a*.5+.5;o=u;return;}}
 if(uMelt>0.&&h12(gl_FragCoord.xy+17.)<uMelt)discard;
 vec2 s=uv*2.-1.;vec4 A=uIVP*vec4(s,1,1);vec3 ro=(uCam-uOff)/uSc,rd=normalize(A.xyz/A.w-uCam);
 float t0=0.,t1=99.;int fi=-1;for(int i=0;i<uNP;i++){float a=dot(uPl[i].xyz,rd),b=uPl[i].w-dot(uPl[i].xyz,ro);if(abs(a)<1e-5){if(b<0.)discard;continue;}float t=b/a;if(a<0.){if(t>t0){t0=t;fi=i;}}else t1=min(t1,t);}
 if(t1<=t0)discard;
 vec3 P=ro+rd*t0;float gr=h12(gl_FragCoord.xy+fract(uT)*vec2(311.,173.));
 bool cap=up(P)>0.;if(cap){float dt=(t1-t0)/float(uN1),t=t0,p=t0;bool hit=false;for(int i=0;i<uN1;i++){p=t;t+=dt;if(up(ro+rd*t)<0.){hit=true;break;}}if(!hit)discard;
  for(int i=0;i<uBi*2+2;i++){float m=(p+t)*.5;if(up(ro+rd*m)<0.)t=m;else p=m;}t0=t;P=ro+rd*t;}
 vec4 H=ht(P.xz);vec3 N=cap?normalize(vec3(-H.g,1.,-H.b)):uPl[max(fi,0)].xyz;float edge=cap?0.:H.r-P.y; // 離斷面多遠
 float rim=9.;for(int i=0;i<uNP;i++)if(i!=fi||cap)rim=min(rim,uPl[i].w-dot(uPl[i].xyz,P));if(!cap)rim=min(rim,edge);
 vec3 bp=P*vec3(1.,.45,1.);float fold=0.;if(!cap){vec3 w=P+(textureLod(uNz,P*.31+.17,0.).rgr-.5)*.55,k=mix(vec3(.62,.30,.62),vec3(.50,.22,.50),uTwo);float e=.03,a=wr(w*k);N=normalize(N-(vec3(wr((w+vec3(e,0,0))*k),wr((w+vec3(0,e,0))*k),wr((w+vec3(0,0,e))*k))-a)/e*mix(.10,.075,uTwo));fold=smoothstep(.55,1.,a);}
 if(!cap)N=normalize(N+(vec3(vn3(bp*5.),vn3(bp*5.+9.),vn3(bp*5.+21.))-.5)*.16+(vec3(vn3(P*31.),vn3(P*31.+9.),vn3(P*31.+21.))-.5)*.012);
 if(dot(N,rd)>-.03)N=normalize(N-rd*(dot(N,rd)+.06));float ci=clamp(-dot(N,rd),0.,1.),F=.045+.955*pow(1.-ci,5.);
 // ---- 裡面 ----
 vec3 T=refract(rd,N,1./1.36);float te=99.;int ei=0;for(int i=0;i<uNP;i++){float a=dot(uPl[i].xyz,T);if(a>1e-5){float t=(uPl[i].w-dot(uPl[i].xyz,P))/a;if(t<te){te=t;ei=i;}}}te=min(te,1.9);
 vec3 K=uKey.xyz,acc=vec3(0),thr=vec3(1);float dt=te/float(uN2),tx=te;bool out2=false;vec3 q=P;
 vec3 ap=vec3(.12,mix(2.1,4.2,uTwo),.0); // 白絲從這一點往下散開
 for(int i=0;i<uN2;i++){float t=dt*(float(i)+.15+.8*gr);q=P+T*t;float u=up(q);if(cap&&u>.004&&t>.05){out2=true;tx=t;break;}
  vec3 r=q-ap;float rl=max(length(r),.05);vec3 an=r/rl;
  vec3 qw=q+(vec3(nz(q*1.3),nz(q*1.3+.37),nz(q*1.3+.71))-.5)*.30;an+=(qw-q)*.6;float fan=nz(vec3(an.xz*1.45,rl*.62)+.13)*.42+nz(vec3(an.xz*3.3,rl*1.15)+.41)*.30+nf(vec3(an.xz*5.3,rl*1.9)+.77)*.18+nf(vec3(an.xz*11.,rl*3.1)+.27)*.10;
  float cld=nz(qw*vec3(.75,.50,.75)+.27)*.52+nz(qw*vec3(1.9,1.1,1.9)+.6)*.24+nf(qw*vec3(3.7,1.7,3.7))*.16+nf(qw*vec3(8.1,3.3,8.1))*.10;
  float c=smoothstep(.465,.585,mix(fan,cld,mix(.48,.80,uTwo)));vec3 kd=(q-K)*vec3(1.,mix(.78,.42,uTwo),1.);float kl=dot(kd,kd);
  float core=exp(-kl*13.),halo=exp(-sqrt(kl)*mix(3.0,2.2,uTwo)),dep=exp(min(u,0.)*-0.-max(-u,0.)*mix(1.15,.25,uTwo));
  vec3 e=vec3(.92,.94,1.10)*core*uKey.w*(.18+1.15*c)+mix(vec3(.60,.52,.98),vec3(.80,.82,1.02),c)*halo*uKey.w*(.03+.75*c)*(.35+.65*dep);
  e+=vec3(.050,.027,.205)*(.40+.5*c)*(.55+.45*dep)*mix(1.,1.15,uTwo)+vec3(.40,.33,.78)*c*mix(.10,.17,uTwo)*(.35+.65*dep);
  e+=vec3(1.,.28,.42)*smoothstep(.60,.72,nz(q*.9+.53))*halo*uKey.w*.8*(1.-uTwo);
  float dn=mix(.9,1.1,uTwo)+mix(6.5,5.,uTwo)*c;vec3 a=exp(-dn*dt*vec3(1.05,1.18,.80));acc+=thr*(1.-a)*e;thr*=a;}
 {vec3 fc=facets(P*mix(vec3(.8),vec3(1.15,.6,1.),uTwo)+T*(cap?.22:.30)+vec3(0,uBase+.3,0),T);acc*=mix(1.,cap?mix(.35,1.9,fc.x*fc.x):mix(.42,1.35,fc.x),cap?.9:mix(.62,.40,uTwo)*smoothstep(.44,.56,nz(P*.9+.2)));
  vec3 a=P+T*.10,w=(vec3(nz(a*1.7),nz(a*1.7+.37),nz(a*1.7+.71))-.5);vec3 r=a+w*.07-ap;float rl=length(r);vec3 an=r/rl;
  float f1=nz(vec3(an.xz*2.1,rl*.75)+.31)*.40+nf(vec3(an.xz*4.6,rl*1.1)+.11)*.32+nf(vec3(an.xz*8.5,rl*1.5)+.57)*.20+nf(vec3(an.xz*17.,rl*2.6)+.17)*.08;
  float f2=nz(a*vec3(1.15,.62,1.15)+w*.25+.1)*.42+nf(a*vec3(2.6,1.0,2.6)+w*.3)*.30+nf(a*vec3(6.1,2.1,6.1)+.4)*.18+nf(a*vec3(13.,4.5,13.)+.4)*.10;
  if(!cap){vec3 r2=a-ap;float l2=length(r2);vec2 sv=r2.xz/l2+vec2(r2.x*.25,0.);f1=nz(vec3(sv*1.5,l2*.42)+.31)*.38+nf(vec3(sv*3.6,l2*.70)+.11)*.30+nf(vec3(sv*8.,l2*1.1)+.57)*.20+nf(vec3(sv*17.,l2*1.7)+.17)*.12;}
  float f=smoothstep(cap?.36:.40,cap?.64:.60,mix(f1,f2,cap?.7:mix(.18,.12,uTwo))),fb=smoothstep(.40,.60,nz(a*vec3(.55,.33,.55)+w*.15+.63));f=f*.6+fb*.55;vec2 ld=(P.xy-K.xy)*mix(vec2(1.5,.75),vec2(1.6,.55),uTwo);acc*=mix(1.,mix(cap?.18:mix(.18,.62,uTwo),cap?1.7:mix(1.7,1.45,uTwo),f)*mix(mix(mix(.17,.62,uTwo),1.25,exp(-dot(ld,ld)*1.5)),1.,cap?.6:0.),cap?.6:1.);}
 // ---- 另一邊的面 ----
 {q=P+T*tx;vec3 fc=facets(q*mix(1.,.6,uTwo)+vec3(0,uBase,0),T);vec3 M;if(out2){vec4 h=ht(q.xz);M=-normalize(vec3(-h.g,1.,-h.b));}else M=-uPl[ei].xyz;M=normalize(M+(vec3(fc.x,fc.z,fract(fc.x*7.7))-.5)*1.05);if(dot(M,T)>0.)M=-M;
  vec3 o1=refract(T,M,1.36);bool tir=dot(o1,o1)<.01;vec3 R1=reflect(T,M);vec3 k=q-K;float near=exp(-dot(k,k)*3.2)*uKey.w;
  vec3 e=textureLod(uEnv,tir?R1:o1,2.2).rgb*vec3(.55,.50,.92)*.12;float on=step(.50,fc.x)*smoothstep(.0,.05,fc.y),grain=.72+.56*nf(q*2.9);
  e+=vec3(.80,.80,1.08)*on*grain*(.03+1.5*near)*mix(1.,.35,uTwo);acc+=thr*e*(cap?1.:.30);}
 if(cap)acc*=mix(.34+.85*pow(max(dot(N,normalize(vec3(-.55,.50,.67))),0.),1.5),1.,uTwo*.6); // 斷面照朝向分明暗，亮的地方才看得出一片一片
 if(!cap){vec3 o1=refract(T,normalize(-N+vec3(.55*sin(P.y*3.+P.x*5.),.35,.4)),1.36);if(dot(o1,o1)<.01)o1=reflect(T,N);vec3 iv=textureLod(uEnv,o1,2.6).rgb;float il=dot(iv,vec3(.3,.5,.2));
  acc=acc*mix(.62,.85,uTwo)*mix(1.,.55,fold)*(.55+1.1*smoothstep(-.25,.75,dot(N,normalize(vec3(-.55,.6,.6)))))+vec3(.42,.38,.80)*il*.16;} // 皺褶把光折開：一面亮一面暗，稜線是深的
 vec3 c=acc;
 // ---- 表面 ----
 vec3 R=reflect(rd,N);vec3 rf=textureLod(uEnv,R,cap?1.2:3.5).rgb;c=mix(c,rf*vec3(.86,.84,1.1),F*(cap?mix(.75,.25,uTwo):.45))+rf*vec3(.020,.017,.034)*(cap?1.:1.6);
 vec3 L=normalize(K+vec3(0,.10,0)-P);if(cap){float cr=H.a;c+=vec3(.90,.88,1.12)*smoothstep(.055,.0,cr)*(.05+.95*pow(nf(P*2.3+.2),3.)*3.)*mix(.55,.20,uTwo)*(.25+exp(-dot(P-K,P-K)*2.)*uKey.w);
  vec3 hv=normalize(normalize(vec3(-.55,.75,-.45))-rd);c+=vec3(1.,.97,1.1)*pow(max(dot(N,hv),0.),90.)*mix(5.5,.35,uTwo);hv=normalize(normalize(vec3(.75,.55,-.35))-rd);c+=vec3(.8,.78,1.1)*pow(max(dot(N,hv),0.),120.)*mix(4.,.5,uTwo);}
 // 邊緣和斷面上一顆一顆的亮點
 {vec3 g=P*mix(95.,150.,uTwo),id=floor(g);float h=h13(id);vec3 f=fract(g)-.5-(vec3(h,fract(h*7.),fract(h*13.))-.5)*.5;float tw=pow(abs(sin(uT*(.5+h)+h*90.+dot(rd,vec3(40.,30.,20.)))),6.);
  float band=smoothstep(.46,.62,nz(vec3(P.x-P.y,P.x*.25+P.y*.25,P.z)*vec3(2.6,.8,2.2)+.35)*.6+nf(vec3(P.x-P.y,P.x*.3+P.y*.3,P.z)*vec3(5.,1.3,4.))*.4);
  float dense=cap?mix(.10,1.,uTwo)*band+(1.-uTwo)*.8*smoothstep(.30,.02,ci)*smoothstep(.40,.56,nf(P*2.7+.6)):.0;float re=cap?rim:edge;float ed=exp(-abs(re)*mix(60.,46.,uTwo))*smoothstep(.42,.58,nf(P*3.7+.1));dense=max(dense,ed*(cap?1.7:mix(.8,1.3,uTwo)));
  float pt=step(1.-.30*dense,h)*smoothstep(.55,.12,length(f));c+=vec3(.94,.92,1.16)*pt*(.25+3.4*tw)*mix(1.5,1.05,uTwo);
  if(cap&&uTwo>0.)c+=vec3(.42,.36,.80)*band*uTwo*(.05+.55*pow(nf(P*9.),2.)+.5*step(.72,h13(floor(P*330.))));
  c+=vec3(.85,.84,1.15)*exp(-abs(re)*130.)*smoothstep(.50,.70,nf(P*2.9+.6))*mix(cap?1.5:.5,.25,uTwo);}
 {float l=dot(c,vec3(.3,.5,.2)),pk=max(0.,c.r-c.g*1.55)*.8;l=.86*pow(l,1.42)*(l>1.?pow(l,-.42):1.);{float w=cap?(1.-uTwo)*.8*exp(-max(rim,0.)*9.):1.,tx2=smoothstep(.34,.66,nz(P*1.1+.4)*.45+nf(P*vec3(4.,1.6,4.))*.33+nf(P*vec3(11.,4.,11.)+.3)*.22);l=l*mix(1.,mix(1.05,1.05,uTwo),w)+(.010+(cap?.115:.018)*tx2*tx2)*w*mix(1.,.62,uTwo);}l=l<.40?l:.40+(l-.40)/(1.+(l-.40)*1.15);c=ramp(l)+vec3(.9,.12,.25)*pk;} c*=1.+(gr-.5)*.07;
 // 斷面上像太陽照在水面的反光：反射方向落在幾塊很亮的光源裡就整片過曝，光源的邊是硬的；加在壓亮度之後才會刺眼，也才進得了泛光
 if(cap){float nk=exp(-dot(P-K,P-K)*5.);c*=mix(mix(vec3(.50,.44,.72),vec3(.46,.43,.62),nk),vec3(.85),uTwo);c*=mix(.32,1.3,smoothstep(.10,.95,dot(N,normalize(vec3(-.62,.55,.56)))));
  vec3 Ng=normalize(N+(vec3(nf(P*1.5),nf(P*1.5+.37),nf(P*1.5+.71))-.5)*mix(.42,.6,uTwo));vec3 Rg=reflect(rd,Ng);float w1=nz(Rg*.42+.31),w2=nf(Rg*.55+.17);
  float s1=smoothstep(.65,.70,w1),s2=smoothstep(.75,.80,w2),rm=exp(-abs(rim)*26.)*smoothstep(.44,.60,nf(P*1.9+.6));
  c+=vec3(1.,.98,1.10)*mix(4.*s1*(.35+nk)+7.*s2*(.5+.8*rm),1.2*s1*rm+5.*s2*(.25+rm),uTwo);}
 else{vec3 hv=normalize(normalize(vec3(-.65,.55,.55))-rd);c+=vec3(1.,.97,1.12)*(pow(max(dot(N,hv),0.),160.)*1.6+pow(max(dot(N,hv),0.),22.)*.07);}
 vec3 W=P*uSc+uOff;vec4 cp=uVP*vec4(W,1);gl_FragDepth=cp.z/cp.w*.5+.5;o=vec4(max(c,vec3(0)),dot(W-uCam,uFwd));}`;
// 生長第 3 鏡：半秒的失焦大特寫，直接照畫面上的位置畫。座標是最後一格的，鏡頭移動和變清楚另外算
GLSL.macroFS = GLSL.common + `
in vec2 uv;out vec4 o;uniform float uK,uW,uT,uAsp;uniform vec2 uSf;
float S(float a){return smoothstep(-uW,uW,a);}
float el(vec2 p,vec2 c,vec2 r,float a){p-=c;float s=sin(a),k=cos(a);p=vec2(k*p.x+s*p.y,k*p.y-s*p.x);return (1.-length(p/r))*min(r.x,r.y);}
float sg(vec2 p,vec2 a,vec2 b,float w){vec2 q=p-a,d=b-a;return w-length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
void main(){vec2 p=vec2(uv.x,1.-uv.y);p.x=(p.x-.5)*uAsp/1.7778+.5;vec2 v=p*vec2(1.778,1.);p-=uSf;vec2 q=p*vec2(1.778,1.);
 float fine=1./(1.+uW*28.);vec2 wq=q+(vec2(vn3(vec3(q*5.,2.)),vn3(vec3(q*5.,7.)))-.5)*.10;
 float n1=vn3(vec3(wq*6.,1.))-.5,n2=vn3(vec3(wq*17.,4.))-.5,n3=vn3(vec3(wq*46.,9.))-.5,n=n1*.10+(n2*.055+n3*.022)*fine;
 vec3 c=mix(vec3(.115,.075,.135),vec3(.165,.115,.235),smoothstep(.9,.1,v.y)*smoothstep(-.1,.7,v.x));
 c=mix(c,vec3(.31,.22,.47),smoothstep(.34,.0,abs(p.x-.52+.35*p.y))*smoothstep(.75,.1,p.y)*.75);
 c=mix(c,vec3(.24,.155,.50),smoothstep(.02+uW,-.10-uW,dot(p-vec2(.30,.60),vec2(.55,.83))-.13)*smoothstep(.13,.32,p.x+.10*uW)*smoothstep(.50,.62,p.y+uW)*.9);
 // 外面那塊
 float bl=el(q+vec2(n1,n2)*.03,vec2(.815,.27),vec2(.17,.105),-.75);c=mix(c,vec3(.40,.31,.66),smoothstep(-.13,.03,bl)*.8);c=mix(c,vec3(.855,.845,.925),smoothstep(-.030-uW,.040+uW,bl));
 c=mix(c,vec3(.45,.36,.66),smoothstep(.13,.0,abs(p.x-.60+.4*(p.y-.05)))*smoothstep(.22,.0,p.y)*.6);
 // 音晶的外緣：一條折線
 float yE=p.x<.50?mix(.62,.37,(p.x-.31)/.19):mix(.37,.0,(p.x-.50)/.24);yE+=.012*sin(p.x*23.);float e1=(p.y-yE)*.62,e2=(p.x-(.295+.022*smoothstep(.6,1.,p.y)))*1.6,in_=min(e1,e2),I=S(in_);
 vec3 b=mix(vec3(.43,.34,.70),vec3(.60,.54,.83),smoothstep(-.25,.35,n1*2.+n2*1.4*fine));b=mix(b,vec3(.66,.64,.88),smoothstep(.45,.75,p.y)*smoothstep(.70,.55,p.x)*.6);
 // 右邊的切面
 float fr=S((q.x-1.60+.55*(p.y-.30))*.75);vec3 fc=mix(vec3(.66,.62,.88),vec3(.42,.33,.62),smoothstep(.62,.95,p.y+n1*.5));fc=mix(fc,vec3(.80,.80,.95),smoothstep(.1,.5,n1+.2)*.5);b=mix(b,fc,fr);
 // 白色的雲
 float m=max(el(q,vec2(.83,.80),vec2(.36,.27),.2),el(q,vec2(.72,.98),vec2(.22,.16),0.));m=max(m,el(q,vec2(1.10,.44),vec2(.17,.11),-.6));m=max(m,el(q,vec2(1.02,1.0),vec2(.20,.20),0.));m=max(m,el(q,vec2(.62,.66),vec2(.13,.08),-.6));
 float hole=max(el(q,vec2(.95,.61),vec2(.17,.075),-.25),el(q,vec2(.80,1.04),vec2(.09,.07),.5));m=min(m+n,-hole*1.1-n*.8+.012);
 b=mix(b,vec3(.74,.73,.93),S(m+.035)*.55*(1.-fr));b=mix(b,vec3(.855,.85,.925),S(m)*(1.-fr*.9));
 // 粉白色那條和紅色
 float pk=el(q+vec2(n1,n2)*.10*fine,vec2(1.45,.30),vec2(.34,.15),-.83)+n*.6;b=mix(b,vec3(.99,.895,.925),smoothstep(-.03-uW,.03+uW,pk)*(1.-fr*.8));
 float rd=el(q+n*.8,vec2(1.36,.64),vec2(.13,.155),.25)+n*.5;b=mix(b,mix(vec3(.96,.62,.80),vec3(.70,.46,.80),smoothstep(.55,.78,p.y)),smoothstep(-.05-uW,.05+uW,rd)*(1.-fr)*.95);
 b=mix(b,vec3(.985,.86,.93),smoothstep(-.03-uW,.03+uW,el(q+n*.5,vec2(1.06,.96),vec2(.15,.085),.3))*.8);
 float r2=sg(q,vec2(1.60,.33),vec2(1.36,.90),.012);b=mix(b,vec3(.99,.80,.93),smoothstep(-.022-uW*.8,.014+uW*.3,r2+n2*.012)*.9);
 float r3=sg(q,vec2(1.68,.0),vec2(1.80,.20),.03)+n*.5;b=mix(b,vec3(.97,.52,.70),smoothstep(-.05-uW,.05+uW,r3));
 float w=max(el(q,vec2(1.50,.05),vec2(.06,.045),-.6),max(el(q,vec2(1.70,.21),vec2(.045,.035),0.),el(q,vec2(1.55,.985),vec2(.12,.075),.1)));w=max(w,el(q,vec2(1.77,.98),vec2(.05,.05),0.));b=mix(b,vec3(.36,.24,.60),smoothstep(-.06-uW,.0,w)*.5);b=mix(b,vec3(.90,.88,.955),S(w+n*.4));
 // 邊上那條細的折光
 float ln=exp(-pow((in_-.010)/(.007+uW*.5),2.))*step(in_,.2)*(.45+.55*vn3(vec3(q*vec2(30.,9.),3.)))/(1.+uW*30.);b=mix(b,vec3(.30,.21,.47),ln*.8);b+=vec3(.30,.28,.32)*exp(-pow((in_-.024)/.006,2.))*smoothstep(.1,.7,vn3(vec3(q*24.,5.)))/(1.+uW*60.);
 c=mix(c,b,I);
 float rn=abs(length((p-vec2(.411,.10))/vec2(.048,.135))-1.);c+=vec3(.30,.17,.44)*smoothstep(.05,.0,rn)*smoothstep(.72,1.,uK)*(1.-I)*(.4+.6*h12(floor(gl_FragCoord.xy*.5)))*.5;
 c+=(h12(gl_FragCoord.xy+fract(uT)*71.)-.5)*.012;o=vec4(c,1);}`;
