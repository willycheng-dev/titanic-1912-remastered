import { lights } from './scuttles.mjs'
import { midship, disaster, fracture } from './descent.mjs'

// Generate stable emitter addresses rather than respawning the particles
// each frame. 52 actual scuttle positions, deck rupture and counter vents.
export function vents() {
  const outlets=[]
  const byX=lights.slice().sort((a,b)=>a[0]-b[0])
  for (let j=0;j<52;j++) {
    const [x,y,z]=byX[Math.floor((j+.5)/52*byX.length)]
    outlets.push([x*.00001-midship,(j%2?1:-1)*(y*.00001+.091),z*.00001])
  }
  for(let j=0;j<24;j++)
    outlets.push([fracture+(j%2?1:-1)*.724,-11.8+23.6*((j*7)%24+.5)/24,3.23+16.12*((j*17+3)%24)/24])
  for(let j=0;j<10;j++)
    outlets.push([118+1.2*j,(j%2?1:-1)*(6.87-.21*j),11.21+4.26*((j*13)%10)/10])
  return outlets
}

export const stations=13
// Previous poses are evaluated on the continuous, edited timeline.
// For an abrupt seek, the trail already contains the flow preceding it.
export function sampleLog(t,sim,write){
  for(let i=0;i<stations;i++){
    const {bow,stern}=disaster(sim(t-.4*i))
    write(i,bow,stern)
  }
}
