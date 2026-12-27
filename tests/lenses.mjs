// The first pose must also work with a tall or square frame. Project keys
// through the same off-axis camera as the WebGL renderer, without a GPU.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {oceanLens} from '../show/meridian.js'
const shots = JSON.parse(readFileSync(new URL('./timeline.json',import.meta.url)))
const min = Math.min, max = Math.max
function inspect(id, aspect, count=240) {
  const [start, end] = shots[id]
  let left=2,right=-1,top=2,bottom=-1,least=100,step=0
  let previous
  for (let i=0;i<=count;i++) {
    const t=start+(end-start)*(i/count)
    const {pos,at,fov,level}=oceanLens({id,start,end},t,aspect)
    assert.equal(level,1)
    assert(fov>=14 && fov<=85)
    assert(pos[2]>=2.6)
    const [x,y,z]=pos
    const scale=Math.hypot(at[0]-x,at[1]-y)
    const a=(at[0]-x)/scale,b=(at[1]-y)/scale,c=(at[2]-z)/scale
    const gate=2*Math.tan(fov*Math.PI/360)
    const project=([u,v,h])=>{
      const d=(u-x)*a+(v-y)*b
      assert(d>0 && d<4240)
      return [.5+((u-x)*b-(v-y)*a)/(d*gate*aspect),.5-((h-z)/d-c)/gate]
    }
    const keys=[[0,0,9],[269.1,0,9],[40.1,0,61],[232,0,59],...[80,116,152,188].map(u=>[u,0,42])].map(project)
    left=min(left,keys[0][0]);right=max(right,keys[1][0])
    top=min(top,...keys.map(k=>k[1]));bottom=max(bottom,...keys.map(k=>k[1]))
    least=min(least,keys[1][0]-keys[0][0])
    if(previous)step=max(step,...keys.map(([u,v],i)=>Math.hypot(u-previous[i][0],v-previous[i][1])))
    previous=keys
  }
  return {left,right,top,bottom,least,step}
}
const aspects=[.4,.45,9/19.5,.5,9/16,.67,.8,1,1.1,1.2,4/3,1.43,1.54,16/9,2,40/17,2.6]
const compact=({left,right,top,bottom,least,step})=>[left,right,top,bottom,least,step].map(k=>k.toFixed(3)).join(' ')
for(const aspect of aspects) {
  for(const id of [0,1,27,28]){
    const s=inspect(id,aspect)
    if(process.env.VERBOSE)console.log(aspect.toFixed(2),id,compact(s))
    assert(s.least>.24 && s.step<.011 && s.bottom<.96)
    if(id!==1)assert(s.left>.02 && s.right<.98 && s.top>.01)
    if(aspect<=1){
      assert(s.left>.016 && s.right<.99 && s.least>.58)
      if(aspect<.66) assert(s.top>.011)
    }
  }
}
console.log('PASS • initial exterior cameras across '+aspects.length+' aspect ratios')
