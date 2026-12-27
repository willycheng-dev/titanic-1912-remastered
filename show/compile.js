// The five base day programs can link in parallel with texture and mesh
// downloads. Calling LINK_STATUS immediately after each link serialises
// the driver. Only defer when the context supports nonblocking readiness.
export function batch(g) {
  const ext=g.getExtension('KHR_parallel_shader_compile')
  if(!ext?.COMPLETION_STATUS_KHR)return null
  const pending=[]
  let work=null
  return {
    enqueue(handle,check){
      if(work)throw Error('initial shader batch already closed')
      pending.push([handle,check])
    },
    ready(){
      return work ??= (async()=>{
        const limit=performance.now()+2400
        // Some drivers do not finish jobs until the command buffer is flushed.
        g.flush()
        while(!g.isContextLost() && performance.now()<limit &&
          pending.some(([handle])=>!g.getProgramParameter(handle,ext.COMPLETION_STATUS_KHR))) {
          await new Promise(resolve=>setTimeout(resolve,12))
        }
        let failure=null
        for(const [,check] of pending){
          try{check()}catch(error){failure??=error}
        }
        pending.length=0
        if(failure)throw failure
      })()
    }
  }
}
