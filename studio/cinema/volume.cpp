// Deferred volumetric pass. World-space SPH kernels, directional self-shadow,
// and per-camera Beer-Lambert integration up to the Cycles depth sample.
// Inputs and accumulation are in scene-linear radiance, before AgX.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
using namespace std;
struct Lobe { float e, s; };
inline float mix1(float a, float b,float f) { return a+f*(b-a); }
inline Lobe mix2(const Lobe &a,const Lobe &b,float f){
    return {mix1(a.e,b.e,f),mix1(a.s,b.s,f)};
}
inline float seed(int i,int j) {
    uint32_t u=uint32_t(i)*1791u+uint32_t(j)*213391u;
    u^=u>>16;u*=0x7feb352du;u^=u>>15;u*=0x846ca68bu;u^=u>>16;
    return float(u&65535u)/65536.f;
}
// Periodic 3-D velocity and erosion field. Integrated in world coordinates,
// not in screen space: occluders and camera parallax agree with the geometry.
constexpr int SIDE=96;
struct Eddy{float x,y,z,n;};
static vector<Eddy> vortices;
inline float lattice(int x,int y,int z,int n){
    return seed((x%n)+(z%n)*n,y%n)*2.f-1.f;
}
inline float octave(float x,float y,float z,int n){
    x*=n;y*=n;z*=n;
    int a=int(x),b=int(y),c=int(z); x-=a;y-=b;z-=c;
    x=x*x*(3.f-2.f*x);y=y*y*(3.f-2.f*y);z=z*z*(3.f-2.f*z);
    auto plane=[&](int k){
        return mix1(mix1(lattice(a,b,k,n),lattice(a+1,b,k,n),x),
                    mix1(lattice(a,b+1,k,n),lattice(a+1,b+1,k,n),x),y);
    };
    return mix1(plane(c),plane(c+1),z);
}
static void initialize(){
    if(!vortices.empty())return;
    vortices.resize(SIDE*SIDE*SIDE);
    #pragma omp parallel for
    for(int k=0;k<SIDE;k++)for(int j=0;j<SIDE;j++)for(int i=0;i<SIDE;i++){
        float x=float(i)/SIDE,y=float(j)/SIDE,z=float(k)/SIDE;
        // Each velocity component is independent of its own axis (div v=0).
        auto fx=[](float u,float v,float w){
            return 1.33f*octave(u,v,w,5)+.81f*octave(u,v,w,10)+.48f*octave(u,v,w,20);
        };
        vortices[(k*SIDE+j)*SIDE+i]={fx(y,z,.32f),fx(x,z,.63f),fx(x,y,.73f),
            octave(x,y,z,6)+.79f*octave(x,y,z,12)+.55f*octave(x,y,z,24)+.33f*octave(x,y,z,48)};
    }
}
inline int repeat(int i){return (i%SIDE+SIDE)%SIDE;}
extern "C" int mist(int W,int H,float *rgb,const float *z,const float *cam,
    const float *origin,const float *coeff,const float voxel,int nx,int ny,int nz,int N,const float *pts){
    const int plane=nx*ny;
    if(nx<4||ny<4||nz<4||size_t(plane)*nz>36000000) return -1;
    vector<Lobe> grid(size_t(plane)*nz,{0,0});
    // Compact C2 splats; deposition in a fixed metric frame avoids swimming
    // when the camera or the bounds of a plume change.
    for(int i=0;i<N;i++){
        const float *v=pts+4*i;
        const float x=(v[0]-origin[0])/voxel,y=(v[1]-origin[1])/voxel,h=(v[2]-origin[2])/voxel;
        const float r0=v[3]/voxel, r=max(1.56f,r0), ir2=1.f/(r*r);
        float strength=min(1.f,r0/r);strength*=strength;
        const int z2=min(nz-2,int(h+r)),y2=min(ny-2,int(y+r)),x2=min(nx-2,int(x+r));
        for(int k=max(1,int(h-r));k<=z2;k++){
            float zz=(k-h)*(k-h);
            for(int j=max(1,int(y-r));j<=y2;j++){
                float yz=zz+(j-y)*(j-y);
                if(yz>=r*r) continue;
                auto *a=&grid[k*plane+j*nx];
                for(int t=max(1,int(x-r));t<=x2;t++){
                    float w=max(0.f,1.f-ir2*(yz+(t-x)*(t-x)));
                    a[t].e+=strength*w*w*w;
                }
            }
        }
    }
    initialize();
    const float tm=coeff[7], warp=coeff[8];
    if(warp>0.f){
        vector<float> wind(size_t(plane)*nz);
        int xo=lroundf(origin[0]/voxel),yo=lroundf(origin[1]/voxel),zo=lroundf(origin[2]/voxel);
        const float flow[3]={-tm*2.f,-tm*2.f,-tm*2.f};
        int adv[3];float blend[3];
        for(int j=0;j<3;j++){adv[j]=int(floorf(flow[j]));blend[j]=flow[j]-adv[j];}
        #pragma omp parallel for
        for(int h=2;h<nz-2;h++){
            for(int r=2;r<ny-2;r++){
                int b=repeat(r+yo+adv[1]),c=repeat(h+zo+adv[2]);
                for(int i=2;i<nx-2;i++){
                    int a=repeat(i+xo+adv[0]);
                    int idx=(c*SIDE+b)*SIDE+a;
                    const auto &v=vortices[idx];
                    const auto &w=vortices[((c+1)%SIDE*SIDE+(b+1)%SIDE)*SIDE+(a+1)%SIDE];
                    float x=i+warp*mix1(v.x,w.x,blend[2]);
                    float y=r+warp*mix1(v.y,w.y,blend[2]);
                    float z=h+warp*mix1(v.z,w.z,blend[2]);
                    int xx=int(x),yy=int(y),zz=int(z);
                    if(xx<0||yy<0||zz<0||xx>=nx-1||yy>=ny-1||zz>=nz-1)continue;
                    const Lobe *p=&grid[(zz*ny+yy)*nx+xx];
                    x-=xx;y-=yy;z-=zz;
                    auto one=[&](const Lobe *p){
                        return mix1(mix1(p[0].e,p[1].e,x),mix1(p[nx].e,p[nx+1].e,x),y);
                    };
                    const float rho=mix1(one(p),one(p+plane),z);
                    const float n=mix1(v.n,w.n,blend[2]);
                    wind[(h*ny+r)*nx+i]=rho*clamp(.81f+n*1.2f,.008f,2.4f);
                }
            }
        }
        for(size_t i=0;i<wind.size();++i)grid[i].e=wind[i];
    }
    const float k=coeff[0]*voxel;
    const float glow=coeff[4],scatter=coeff[5],anis=coeff[6];
    vector<float> shadow(plane,1.f),last(plane,1.f);
    // A directional key from above, towards port. Soft scatter fill at depth.
    for(int h=nz-1;h>=0;--h){
        for(int j=1;j<ny;j++){
            for(int i=1;i<nx;i++){
                int q=j*nx+i;
                auto &f=grid[h*plane+q];
                const float rim=.56f*last[q]+.24f*last[q-nx]+.20f*last[q-1];
                float w=f.e;
                if(w>0.f){
                    w=(w*2.5f)/(1.f+w*.93f);
                    f.e=k*w;
                    f.s=f.e*(glow+scatter*rim);
                    shadow[q]=rim/(1.f+f.e*1.1f);
                }else shadow[q]=rim;
            }
        }
        shadow.swap(last);
    }
    const float start[3]={(cam[0]-origin[0])/voxel,(cam[1]-origin[1])/voxel,(cam[2]-origin[2])/voxel};
    const int high[3]={nx-1,ny-1,nz-1};
    #pragma omp parallel for schedule(dynamic,8)
    for(int y=0;y<H;++y){
        float v=cam[12]*(H-1.f-2.f*y)/H;
        for(int x=0;x<W;++x){
            const int i=y*W+x;
            float u=cam[12]*(2.f*x+1.f-W)/H;
            float d[3],near=0.f,far=z[i]/voxel;
            for(int q=0;q<3;q++){
                d[q]=cam[q+3]+u*cam[q+6]+v*cam[q+9];
                float inv=1.f/(abs(d[q])<1e-8f?1e-8f:d[q]);
                float a=-start[q]*inv,b=(high[q]-start[q])*inv;
                near=max(near,min(a,b));far=min(far,max(a,b));
            }
            if(far<=near) continue;
            const float m=sqrtf(1.f+u*u+v*v);
            float stride=1.08f/m;
            const float phase=1.f+anis*clamp((-.26f*d[0]-.48f*d[1]+.83f*d[2])/m,-1.f,1.f);
            float T=1.f,L=0.f;
            // A sub-voxel dither is fixed in screen space, even at 60 Hz.
            for(float t=near+(.22f+.56f*seed(x,y))*stride;t<far && T>.004f;t+=stride){
                float a=start[0]+d[0]*t,b=start[1]+d[1]*t,c=start[2]+d[2]*t;
                const int h=int(c),r=int(b),j=int(a);
                if(h<0||r<0||j<0||h>=nz-1||r>=ny-1||j>=nx-1)continue;
                const auto *p=&grid[h*plane+r*nx+j];
                a-=j;b-=r;c-=h;
                auto one=[&](const Lobe *p){
                    return mix2(mix2(p[0],p[1],a),mix2(p[nx],p[nx+1],a),b);
                };
                Lobe f=mix2(one(p),one(p+plane),c);
                if(f.e>1e-7f){
                    // Erosion below the voxel scale, filtered through each ray segment.
                    float xx=2.51f*(start[0]+d[0]*t+origin[0]/voxel)-tm*3.f;
                    float yy=2.51f*(start[1]+d[1]*t+origin[1]/voxel)-tm*1.27f;
                    float zz=2.51f*(start[2]+d[2]*t+origin[2]/voxel)-tm*4.f;
                    int m=int(floorf(xx)),n=int(floorf(yy)),o=int(floorf(zz));
                    float micro=vortices[(repeat(o)*SIDE+repeat(n))*SIDE+repeat(m)].n;
                    float tau=f.e*clamp(1.07f+.68f*micro,.21f,1.96f),tr=1.f/(1.f+tau*(1.f+tau*(.5f+tau*.16666667f)));
                    L+=T*(1.f-tr)*(f.s/f.e);
                    T*=tr;
                }
            }
            if(T<1.f)for(int q=0;q<3;q++)rgb[4*i+q]=T*rgb[4*i+q]+coeff[1+q]*L*phase;
        }
    }
    return 0;
}

// Analytic single scatter inside a survey light. Each beam is decomposed
// into a core and a softer elliptic lobe. Integrate each Gaussian between
// the entrance pupil and the first surface along that pixel's camera ray.
// This keeps even a very faint haze stable across slow camera moves.
extern "C" void oceanLight(int W,int H,float* rgb,const float* depth,
                           const float* cam,int count,const float* lights){
    #pragma omp parallel for
    for(int y=0;y<H;y++) for(int x=0;x<W;x++){
        int i=y*W+x;
        float v=cam[12]*(H-1.f-2*y)/H,u=cam[12]*(2*x+1.f-W)/H;
        float d[3],m=1.f/sqrtf(1.f+u*u+v*v);
        float far=min(depth[i]/m,440.f);
        for(int k=0;k<3;k++)d[k]=(cam[3+k]+u*cam[6+k]+v*cam[9+k])*m;
        float scatter=0.f;
        for(int j=0;j<count;j++){
            const float *l=lights+9*j;
            float dr=0.f,dd=0.f,rr=0.f,rt=0.f;
            for(int k=0;k<3;k++){
                float r=cam[k]-l[k];
                dr+=d[k]*r;dd+=d[k]*l[3+k];rr+=r*r;rt+=r*l[3+k];
            }
            float p=l[6],q=l[7]-p;
            // exp(-(a*t^2+2*b*t+c))
            float a=p+q*dd*dd,b=dr*p+rt*dd*q,c=rr*p+rt*rt*q;
            float s=1.f/sqrtf(a);
            float glow=expf(min(0.f,b*b/a-c))*.886227f*s;
            scatter+=l[8]*glow*(erff((a*far+b)*s)-erff(b*s))*(1.f-.35f*dd);
        }
        // Absorption in the red band becomes dominant over a long path.
        float t=min(far,170.f);
        rgb[4*i  ]=rgb[4*i  ]*expf(-t*.0054f)+scatter*.17f;
        rgb[4*i+1]=rgb[4*i+1]*expf(-t*.0014f)+scatter*.65f;
        rgb[4*i+2]=rgb[4*i+2]*expf(-t*.0006f)+scatter;
    }
}
