// The high beam and diffuse skylight are independent contributions.
// The glass, paper and the lettering catch the light at different rates.
// alpha is a contact term. A negative skin factor denotes the set.
vec3 fanBRDF(vec3 v,vec3 n,vec3 d,vec3 base,vec3 spec,float rough,float width){
 float nl=max(0.,dot(n,d));
 vec3 h=normalize(v+d+vec3(.00001));
 float nv=max(.022,dot(n,v));
 return base*nl+ggx(spec,max(.121,rough),width,nv,nl,sat(dot(n,h)),sat(dot(d,h)));
}
vec3 transmitWindow(vec3 p,vec3 n,vec3 v,vec3 base,vec3 spec,float rough,float alpha,float vis,float inside,float skin,float body,vec3 L){
 if(!fanlight||inside<.001||p.z<14.913||p.z>21.5||p.x<85.04||p.x>118.2||p.y< -4.3||p.y>13.643)return L;
 bool castMember=skin>=0.;
 float softness=castMember?max(.0,skin):0.;
 float wh=wellSpace(p);
 float ao=alpha*alpha;
 float open=.203+.797*vis;
 vec3 shade=vec3(.798,.846,.921);
 if(wh>.001){
  vec3 d=normalize(fanAxis);
  float sky=ellipseLight(p);
  float face=(1.-smoothstep(94.575,94.71,p.x))*(1.-smoothstep(.059,.087,p.y*p.y+fd2(p.z-19.068673)));
  float surface=castMember?mix(mix(.769,.607,softness),.214,body):1.296;
  vec3 pulse=fanBRDF(v,n,d,base,spec,rough,.103);
  pulse+=base*vec3(.217,.053,.014)*softness*sat(-dot(d,n));
  L*=mix(vec3(1.),shade,inside*wh*(castMember?.604:1.));
  float strength=wh*inside*ao*sky*1.28*surface*(1.-.831*face);
  L+=vec3(1.157,1.198,1.219)*pulse*strength*open;
 }
 if(p.y>3.01&&wh<.001){
  float y=13.673-p.y;
  float around=smoothstep(.031,.16,y)*(1.-smoothstep(18.05,18.67,p.z));
  if(around<=0.)return L;
  float clear=smoothstep(8.53,9.53,p.y);
  L*=mix(vec3(1.),shade,around*clear*inside*(castMember?.71:.944));
  float strength=around*sideLight(p)*1.048*ao;
  if(strength>.001){
   vec3 d=normalize(sillAxis);
   vec3 lobe=fanBRDF(v,n,d,base,spec,rough,.121);
   lobe+=base*vec3(.323,.068,.031)*softness*sat(-dot(n,d));
   float side=.566+.554*sat(1.-1.373*dot(v,n));
   float pulse=1.+.039*sin(3.61*tick+.71*p.x+.5*p.z)+.027*sin(2.89*tick-1.03*p.x);
   float surface=castMember?mix(mix(.617,.756,softness),.327,body):.893;
   vec3 tint=vec3(1.874,1.349,.807)*pulse*surface*side;
   L+=lobe*tint*(.216+.747/(1.+.076*y))*strength*inside*open;
  }
  if(castMember){
   vec3 card=normalize(vec3(99.4,10.4,16.671)-p);
   float aft=exp(-.18*fd2(p.x-99.728)-.187*fd2(p.y-8.994));
   L+=fanBRDF(v,n,card,base,spec,rough,.656)*vec3(.332,.217,.138)*1.339*ao*aft*inside;
  }
 }
 if(p.x>95.97&&p.x<104.61&&p.y<8.7&&p.z<19.31){
  vec3 d=vec3(99.272,.17,17.829)-p;
  float k=dot(d,d);
  float foot=smoothstep(95.97,97.63,p.x)*(1.-smoothstep(102.22,104.61,p.x));
  foot*=smoothstep(15.308,15.589,p.z)*(1.-smoothstep(18.336,19.31,p.z));
  float flank=smoothstep(-3.8,-2.28,p.y)*(1.-smoothstep(4.93,7.28,p.y));
  float fall=1./(k+.626);
  float response=castMember?mix(1.,.64,softness):.333;
  if(k>.013){
   vec3 lampRay=fanBRDF(v,n,normalize(d),base,spec,rough,.208+.13*fall);
   L+=lampRay*vec3(1.084,.526,.291)*fall*(foot*flank*.806*response*ao*inside);
  }
  if(castMember){
   float rim=sat(1.22-1.62*dot(n,v));
   float lane=smoothstep(-2.784,-.378,p.y)*(1.-smoothstep(7.723,8.699,p.y));
   vec3 returnDir=normalize(vec3(99.189,8.972,17.39)-p);
   vec3 card=fanBRDF(v,n,returnDir,base,spec,rough,.448);
   L+=card*vec3(.334,.534,.834)*(.228+.898*rim)*(foot*ao*lane*.74*response*inside);
  }
 }
 return L;
}
