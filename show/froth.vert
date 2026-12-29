uniform vec3 pastFwd[STOPS],pastAft[STOPS];
uniform float take,plumb,lens,density;
attribute vec4 phase;
varying vec3 tint;
varying float cover,seed,age,kind;
vec3 moveWithShip(vec3 p,vec3 key){
 vec2 cs=vec2(cos(key.z),sin(key.z));
 vec2 q=key.xy+p.x*cs+p.z*vec2(-cs.y,cs.x);
 return vec3(q.x,p.y,q.y);
}
void main(){
 float u=phase.y,v=phase.z,k=abs(phase.w);
 bool mist=phase.w<0.;
 kind=mist?1.:0.;
 float clock=take-201.;
 float s=position.x*.374+position.y*.37+position.z*.46;
 bool aft=position.x>28.;
 bool crack=abs(position.x-28.)<1.5;
 bool end=position.x>115.;
 float fall=smoothstep(202.1,211.,take);
 float unseal=(1.-smoothstep(213.,242.6,take))*smoothstep(201.,202.6,take);
 // The air parcel first follows the moving metal. As drag builds, the
 // trail retains a fraction of its true release point in world space.
 float life=fract(phase.x+clock/4.8);
 age=4.8*life;
 float ageKey=age*2.5;
 int i=min(int(ageKey),STOPS-2);
 float within=ageKey-float(i);
 vec3 now=aft?pastAft[0]:pastFwd[0];
 vec3 earlier=aft?mix(pastAft[i],pastAft[i+1],within):mix(pastFwd[i],pastFwd[i+1],within);
 vec3 p=moveWithShip(position,now);
 vec3 birth=moveWithShip(position,earlier);
 float free=smoothstep(0.,1.61,age);
 float lift=age*(3.2+4.94*fall+2.31*float(end))*(.71+.58*v);
 float inertia=mix(.33,.117,fall)*(.68+.63*k)*free;
 p=mix(p,birth,inertia);
 float spread=.31+age*(1.71+.61*sin(s+.15*clock))*(end?1.53:1.);
 float spin=s+u*6.283+.37*age*(1.+.78*k)+.2*sin(s+clock*.6);
 vec2 rotor=vec2(cos(spin),sin(spin));
 float radius=spread*sqrt(v);
 vec2 curl=vec2(cos(.62*age+clock*.84+s),sin(.48*lift+u*6.283));
 p.xy+=rotor*radius+(.55+.51*age)*curl*free;
 p.xy+=vec2(sin(s)*age*.86,sign(position.y)*age*(.82+.53*cos(s)));
 p.z+=lift+free*(2.32*sin(.32*lift+s+v*4.89)+.72*cos(.52*clock+.11*lift));
 vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
 float vigor=.59+.41*sin(clock*1.43+s+.66*age);
 float emergence=smoothstep(.0,.28,age)*(1.-smoothstep(1.44,4.79,age));
 float size=mist?(2.77*spread+1.81)*(.73+.61*k):(.057+.39*k*k*k*k);
 float axis=lens*size/max(1.,clip.w);
 float side=clamp(axis,mist?1.97:1.27,mist?156.:23.);
 float amplitude=(crack?.86:end?1.01:1.)*(.58+.42*vigor);
 float angle=abs(dot(normalize(cameraPosition-p),vec3(0.,0.,1.)));
 float veil=(.86+.28*fall)*(1.-.55*smoothstep(.51,.991,angle));
 float visible=unseal*emergence*smoothstep(.41,4.33,-p.z)*smoothstep(.58,6.71,-cameraPosition.z);
 visible*=smoothstep(mist?7.1:2.7,mist?41.:11.,clip.w)*(1.-smoothstep(774.,1320.,clip.w));
 visible*=smoothstep(-3800.,-3791.,p.z);
 float thin=clamp(axis/side,0.,1.);
 float light=.68+.325*cos(.046*(p.z+plumb)-.12*p.x+.2*p.y+.36*clock);
 float shallow=1.-smoothstep(69.,427.,plumb);
 vec3 frost=vec3(.12,.222,.31)*(.44+.54*shallow);
 tint=mist?frost*(.52+.77*light):vec3(.31,.64,.87)*(.39+.61*u)*(.61+.59*shallow);
 cover=visible*density*amplitude*thin*(mist?.112*veil:.87);
 seed=u*6.8+v*2.47;
 gl_PointSize=side;
 gl_Position=cover>.00012?clip:vec4(4.,4.,1.,1.);
}
