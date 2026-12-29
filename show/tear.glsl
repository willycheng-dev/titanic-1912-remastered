float seam(vec3 p){
 // The keel is continuous. Tearing is confined to a 2.3 m-wide strip,
 // with no lengthwise bias on the upper decks.
 float d=.52*sin(p.y*.71+p.z*.91)+.26*sin(p.z*3.07-p.y*1.85)+.23*sin(p.y*3.7-p.z*7.84)+.14*sin(p.y*7.3+p.z*12.9);
 return 28.+d*smoothstep(-10.51,-6.,p.z)*smoothstep(28.97,29.83,tm);
}
