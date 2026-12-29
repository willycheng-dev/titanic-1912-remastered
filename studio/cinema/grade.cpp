// Negative finishing at camera resolution. DIS vectors only classify agreement
// for temporal denoising of *this* native sample. Never synthesize a frame.
#include <algorithm>
#include <cmath>
#include <cstdint>
using namespace std;
static inline float luma(const uint16_t *p){
    return (.0722f*p[0]+.7152f*p[1]+.2126f*p[2])*(1.f/65535.f);
}
static inline unsigned noise(unsigned v){
    v^=v>>16;v*=0x7feb352du;v^=v>>15;v*=0x846ca68bu;v^=v>>16;
    return v;
}
extern "C" void print_frame(uint16_t *out,const uint16_t *current,const uint16_t *previous,
        const uint16_t *next,const float *mv0,const float *mv1,const float *light,
        const float *settings, int w,int h,int index, int denoise){
    float contrast=settings[3],saturation=settings[4],edge=settings[5],
        bloom=settings[6],lift=settings[7],gain=settings[8],acutance=settings[9];
    const int small=w/4;
    #pragma omp parallel for schedule(static)
    for(int row=0;row<h;row++){
        float v=(2.f*row-h)/h;
        for(int x=0;x<w;x++){
            int i=3*(row*w+x);
            auto p=current+i;
            float Y=luma(p);
            int ia=(row!=0?-3*w:0),ib=(row+1==h?0:3*w);
            int il=(x!=0?-3:0),ir=(x+1==w?0:3);
            float mean=(luma(p+ia)+luma(p+ib)+luma(p+il)+luma(p+ir))*.25f;
            float value[3]={p[0]*(1.f/65535.f),p[1]*(1.f/65535.f),p[2]*(1.f/65535.f)};
            float sum[3]={0,0,0},total=1.f;
            if(denoise){
                for(int k=0;k<2;k++){
                    const float *vec=(k?mv1:mv0)+2*((row>>2)*small+(x>>2));
                    float a=x+4*vec[0],b=row+4*vec[1];
                    if(a<0||b<0||a>=w-1||b>=h-1)continue;
                    int u=int(a),v=int(b);
                    a-=u;b-=v;
                    const uint16_t *o=(k?next:previous)+3*(v*w+u);
                    float prior[3],error=0;
                    for(int c=0;c<3;c++){
                        float h0=o[c]*(1-a)+o[3+c]*a;
                        float h1=o[3*w+c]*(1-a)+o[3*w+3+c]*a;
                        prior[c]=(h0*(1-b)+h1*b)*(1.f/65535.f);
                        float delta=value[c]-prior[c];
                        error+=delta*delta;
                    }
                    // Confidence collapses at occlusions, emissive flicker and fine edges.
                    float weight=.55f/(1.f+error*455.f+abs(Y-mean)*23.f);
                    for(int c=0;c<3;c++)sum[c]+=prior[c]*weight;
                    total+=weight;
                }
            }
            float bl=((noise((unsigned)(i+index*157711u))&65535u)/65535.f-.5f)*.0034f;
            float u=(2.f*x-w)/w;
            float lens=max(0.f,(u*u+v*v)*.61f-.10f);
            float V=1.f-edge*lens*lens;
            float sharp=clamp(Y-mean,-.095f,.095f)*acutance;
            float L=0.f;
            for(int c=0;c<3;c++){
                float q=(value[c]+sum[c])/total;
                float t=clamp((q+sharp)*settings[c]*gain,0.f,1.f);
                t+=contrast*t*(1.f-t)*(2*t-1.f);
                t+=lift*(1-t)*(1-t);
                // A fine shoulder and two-scale lens scatter in the highlights.
                t+=min(.16f,light[i+c]*bloom)*(1.f-t);
                value[c]=t;
                L+=t*(c==0?.0722f:(c==1?.7152f:.2126f));
            }
            for(int c=0;c<3;c++){
                float q=(L+saturation*(value[c]-L))*V+bl;
                out[i+c]=uint16_t(clamp(q*65535.f+.5f,0.f,65535.f));
            }
        }
    }
}
