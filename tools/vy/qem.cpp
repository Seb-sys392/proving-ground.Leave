// Quadric edge-collapse simplification (Garland-Heckbert) with open-edge planes, link, flip and sliver checks.
// qem in.bin out.bin target max_err_m : in = int32 nv,nf ; float64 V[nv][3] ; int32 F[nf][3]
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <array>
#include <queue>
#include <unordered_map>
#include <algorithm>
#include <cstdint>
using namespace std; typedef double D; struct V3{D x,y,z;};
static V3 sub(V3 a,V3 b){return{a.x-b.x,a.y-b.y,a.z-b.z};} static V3 cr(V3 a,V3 b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static D dt(V3 a,V3 b){return a.x*b.x+a.y*b.y+a.z*b.z;} static D ln(V3 a){return sqrt(dt(a,a));}
struct Q{D a[10]={0};void add(V3 n,D d,D w){D p[4]={n.x,n.y,n.z,d};int k=0;for(int i=0;i<4;i++)for(int j=i;j<4;j++)a[k++]+=w*p[i]*p[j];}
 void add(const Q&o){for(int i=0;i<10;i++)a[i]+=o.a[i];}
 D ev(V3 v)const{return a[0]*v.x*v.x+2*a[1]*v.x*v.y+2*a[2]*v.x*v.z+2*a[3]*v.x+a[4]*v.y*v.y+2*a[5]*v.y*v.z+2*a[6]*v.y+a[7]*v.z*v.z+2*a[8]*v.z+a[9];}
 bool opt(V3&o)const{D m00=a[0],m01=a[1],m02=a[2],m11=a[4],m12=a[5],m22=a[7],b0=-a[3],b1=-a[6],b2=-a[8];
  D c00=m11*m22-m12*m12,c01=m02*m12-m01*m22,c02=m01*m12-m02*m11,det=m00*c00+m01*c01+m02*c02,tr=m00+m11+m22; if(fabs(det)<1e-5*tr*tr*tr)return false;
  o={(c00*b0+c01*b1+c02*b2)/det,(c01*b0+(m00*m22-m02*m02)*b1+(m01*m02-m00*m12)*b2)/det,(c02*b0+(m01*m02-m00*m12)*b1+(m00*m11-m01*m01)*b2)/det};return true;}};
struct H{D c;int a,b,va,vb;V3 x;bool operator<(const H&o)const{return c>o.c;}};
int main(int n,char**v){FILE*f=fopen(v[1],"rb");int nv,nf;fread(&nv,4,1,f);fread(&nf,4,1,f);vector<V3>P(nv);vector<array<int,3>>F(nf);fread(P.data(),24,nv,f);fread(F.data(),12,nf,f);fclose(f);
 int target=atoi(v[3]);D me=atof(v[4]);vector<Q>q(nv);vector<D>ar(nv,0);vector<vector<int>>vf(nv);vector<char>af(nf,1),av(nv,1);vector<int>ver(nv,0);
 vector<V3>N(nf);unordered_map<uint64_t,vector<int>>ec;auto key=[](int a,int b){if(a>b)swap(a,b);return(uint64_t)a<<32|(uint32_t)b;};
 for(int i=0;i<nf;i++){auto&t=F[i];V3 c=cr(sub(P[t[1]],P[t[0]]),sub(P[t[2]],P[t[0]]));D l=ln(c);V3 u=l>1e-18?V3{c.x/l,c.y/l,c.z/l}:V3{0,0,0};N[i]=u;for(int k=0;k<3;k++){q[t[k]].add(u,-dt(u,P[t[0]]),l/2);ar[t[k]]+=l/2;vf[t[k]].push_back(i);ec[key(t[k],t[(k+1)%3])].push_back(i);}}
 for(auto&e:ec){int a=e.first>>32,b=(int)(e.first&0xffffffff);V3 d=sub(P[b],P[a]);D L=ln(d);if(L<1e-12)continue;bool open=e.second.size()==1;bool cre=e.second.size()==2&&dt(N[e.second[0]],N[e.second[1]])<0.8;if(!open&&!cre)continue;
  for(int fi:e.second){V3 m=cr(d,N[fi]);D l=ln(m);if(l<1e-12)continue;m={m.x/l,m.y/l,m.z/l};D w=(open?12:1.5)*L*L;q[a].add(m,-dt(m,P[a]),w);q[b].add(m,-dt(m,P[a]),w);}}
 auto cost=[&](int a,int b,V3&bx){Q s=q[a];s.add(q[b]);V3 m={(P[a].x+P[b].x)/2,(P[a].y+P[b].y)/2,(P[a].z+P[b].z)/2},o;D best=1e99;D L=ln(sub(P[a],P[b]));auto tr=[&](V3 x){D c=s.ev(x);if(c<best){best=c;bx=x;}};if(s.opt(o)&&ln(sub(o,m))<1.5*L)tr(o);tr(P[a]);tr(P[b]);tr(m);return max(best,0.0)+1e-12*L*L;};
 priority_queue<H>h;auto push=[&](int a,int b){V3 x;D c=cost(a,b,x);h.push({c,a,b,ver[a],ver[b],x});};for(auto&e:ec)push(e.first>>32,(int)(e.first&0xffffffff));
 int cnt=nf;vector<int>na,nb,op;auto nbr=[&](int a,vector<int>&o){o.clear();for(int fi:vf[a])if(af[fi])for(int u:F[fi])if(u!=a)o.push_back(u);sort(o.begin(),o.end());o.erase(unique(o.begin(),o.end()),o.end());};
 auto bad=[&](int w,int other,V3 x){for(int fi:vf[w]){if(!af[fi])continue;auto t=F[fi];if(t[0]==other||t[1]==other||t[2]==other)continue;V3 p[3],r[3];for(int k=0;k<3;k++){p[k]=P[t[k]];r[k]=t[k]==w?x:p[k];}V3 o=cr(sub(p[1],p[0]),sub(p[2],p[0])),m=cr(sub(r[1],r[0]),sub(r[2],r[0]));D lo=ln(o),lm=ln(m);if(dt(o,m)<0.3*lo*lm)return true;D l=max({ln(sub(r[1],r[0])),ln(sub(r[2],r[1])),ln(sub(r[0],r[2]))});D l0=max({ln(sub(p[1],p[0])),ln(sub(p[2],p[1])),ln(sub(p[0],p[2]))});if(lm<0.02*l*l&&lm/(l*l)<lo/(l0*l0))return true;}return false;};
 while(cnt>target&&!h.empty()){H e=h.top();h.pop();int a=e.a,b=e.b;if(!av[a]||!av[b]||ver[a]!=e.va||ver[b]!=e.vb)continue;if(e.c>me*me*max(ar[a]+ar[b],1e-5))continue;
  nbr(a,na);nbr(b,nb);op.clear();for(int fi:vf[a])if(af[fi]){auto&t=F[fi];bool hb=t[0]==b||t[1]==b||t[2]==b;if(hb)for(int u:t)if(u!=a&&u!=b)op.push_back(u);}sort(op.begin(),op.end());op.erase(unique(op.begin(),op.end()),op.end());
  vector<int>co;set_intersection(na.begin(),na.end(),nb.begin(),nb.end(),back_inserter(co));if(co!=op)continue;if(bad(a,b,e.x)||bad(b,a,e.x))continue;
  for(int fi:vf[b]){if(!af[fi])continue;auto&t=F[fi];if(t[0]==a||t[1]==a||t[2]==a){af[fi]=0;cnt--;continue;}for(int k=0;k<3;k++)if(t[k]==b)t[k]=a;vf[a].push_back(fi);}
  av[b]=0;P[a]=e.x;q[a].add(q[b]);ar[a]+=ar[b];ver[a]++;vector<int>k;for(int fi:vf[a])if(af[fi])k.push_back(fi);vf[a]=k;nbr(a,na);for(int u:na)push(a,u);}
 vector<int>mp(nv,-1);vector<V3>OV;vector<array<int,3>>OF;for(int i=0;i<nf;i++)if(af[i]){array<int,3>t;for(int k=0;k<3;k++){int u=F[i][k];if(mp[u]<0){mp[u]=OV.size();OV.push_back(P[u]);}t[k]=mp[u];}OF.push_back(t);}
 f=fopen(v[2],"wb");nv=OV.size();nf=OF.size();fwrite(&nv,4,1,f);fwrite(&nf,4,1,f);fwrite(OV.data(),24,nv,f);fwrite(OF.data(),12,nf,f);fclose(f);}
