// The second bank opens up with the key change at the stern.
uniform sampler2D airTable;
uniform bool skyReady;
const vec3 breakDir=vec3(.36349,-.90517,.2244);
// A gap in the higher layer sweeps through the existing moon path in
// the long shot. The same cone lights the sky and the wind-driven surface.
const vec3 apertureDir=vec3(.19812,-.90453,.37758);
float openingCone(){
 return smoothstep(175.67,181.5,take)*(1.-smoothstep(185.11,189.21,take));
}
float openingLight(){
 return .048+.237*smoothstep(157.,176.,take)+.71*smoothstep(190.9,198.12,take)-.19*smoothstep(201.,204.,take);
}
vec3 wetCloud(vec3 d,float mip){
 if(!skyReady)return upperOcean(d)*.57;
 float change=openingLight();
 vec3 drift=(cameraPosition*.79+vec3(-6.34,-3.67,0.)*(take-167.)+vec3(-9.31,0.,0.)*min(.0,take-159.5))*.000925;
 vec4 cloud=throughCloud(airTable,d,skyKey,drift,3,mip,smoothstep(.346,.94,change));
 float s=saturate(dot(d,breakDir));
 float halo=.108*pow(s,9.)+.171*pow(s,46.)+.241*pow(s,218.)+.399*pow(s,1397.);
 vec3 result=cloud.rgb+vec3(.633,.849,.97)*(change*cloud.w*halo);
 float skyDot=saturate(dot(d,apertureDir));
 result+=vec3(.548,.841,1.)*openingCone()*cloud.w*(.162*pow(skyDot,53.)+.39*pow(skyDot,244.));
 // A distress light also illuminates the low cloud behind it.
 if(distress.w>.0001){
  vec3 p=normalize(distress.xyz-cameraPosition);
  float l=saturate(dot(d,p));
  result+=distress.w*vec3(.88,.9,.985)*(.11*pow(l,18.)+.59*pow(l,182.))*(.34+.74*cloud.w);
 }
 return result;
}
vec3 mistline(vec3 d){
 float silver=pow(saturate(dot(d,skyKey)),27.);
 vec3 fog=vec3(.0164,.0262,.0417)+vec3(.054,.074,.087)*silver;
 return fog+vec3(.054,.079,.095)*openingLight()*pow(saturate(dot(d,breakDir)),12.);
}
