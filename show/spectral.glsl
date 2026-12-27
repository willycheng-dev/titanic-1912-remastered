vec4 longSwell(vec2 u, float t, float footprint){
 vec3 large=chop(u,t);
 vec4 live=bandAt(u*(1./187.),.0,log2(max(1.,footprint*.343)),2.016);
 vec4 shortSea=bandAt((u+.79*live.xy)*(1./41.5),1.,log2(max(1.,footprint*1.542)),.801);
 vec4 v=.96*live+.78*shortSea;
 v.xyz+=.625*large;
 return v;
}
