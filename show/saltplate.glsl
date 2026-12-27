// Same lap gauges as src/light.hpp in the full negative. The normals
// arrive in world coordinates, so recover the longitudinal component
// before addressing seams. A camera pan must not slide the plate texture.
vec3 plateOptics(vec3 p, float alongNormal, float dx){
 float station=p.x+134.55;
 float run=station+.18*p.y*alongNormal;
 float z=p.z-.55*square(saturate((81.-station)/81.))-.73*square(saturate((station-202.)/67.));
 z+=smoothstep(7.,10.3,-p.z)*(.75*abs(p.y)+.06*p.y);
 float band=z*.727;
 float panel=(run+floor(band)*2.67)*.13;
 float field=dust(floor(vec2(panel,band)))-.5;
 float open=1.-smoothstep(.12,.86,dx);
 float fine=1.-smoothstep(.051,.38,dx);
 float grit=noise2(vec2(run*1.43,z*.71))-.5;
 float wear=noise2(vec2(run*5.7,z*.34))-.5;
 float wrinkle=noise2(vec2(run*.521,z*1.716))-.5;
 float edge=min(abs(fract(band+.5)-.5)*1.372,abs(fract(panel+.5)-.5)*7.69);
 float radius=max(.009,.54*dx);
 float joint=exp(-square(edge/radius))*open*min(1.,.031/radius);
 vec2 head=(fract(vec2(run*6.15,band-.066)+.5)-.5)*vec2(.1626,1.372);
 float rivet=exp(-dot(head,head)/square(radius))*min(1.,.022/radius)*fine;
 float contrast=(1.-smoothstep(.53,1.78,dx))*(.204*field+.124*wrinkle);
 float tone=1.018+contrast+.238*open*grit+.174*wear*fine-.52*joint-.32*rivet;
 return vec3(tone,joint+.81*rivet,grit*open);
}
