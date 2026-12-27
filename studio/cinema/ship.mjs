// Unpacks every room and deck of the ship for Blender: node ship.mjs <work folder>
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const out=process.argv[2]+'/geo/'
const models=JSON.parse(readFileSync('src/models.json','utf8'))
const {outputFiles}=await build({stdin:{contents:`export {decode} from './show/yard.js'; export {shots,shotPose} from './src/cuts.js'; export {source,feature} from './src/picture.js'`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',loader:{'.glsl':'text','.frag':'text','.vert':'text'},define:{__PACKETS__:JSON.stringify(models.chunks),__BELL_VERSIONS__:JSON.stringify(models.hashes)}})
globalThis.fetch=async u=>new Response(readFileSync('dist/'+String(u).split('?')[0].replace(/^.*?dist\//,'')));globalThis.location??={href:'http://localhost/'}
const f=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'))
mkdirSync(out,{recursive:true})
const parts=[...new Set(f.shots.flatMap(s=>s.parts))]
for(const p of [...parts,'range']){try{const {info,verts,faces}=await f.decode(p);writeFileSync(out+p+'.v',verts);writeFileSync(out+p+'.f',faces);writeFileSync(out+p+'.json',JSON.stringify(info));console.log(p,verts.length/24,faces.length/12|0,'groups',info.groups.length,'lights',info.lights?.length,'copies',info.groups.filter(g=>g.copies).length,Object.keys(info).join())}catch(e){console.log(p,String(e).slice(0,150))}}
const Q={};for(const s of f.shots)if(s.key!=='night')Q[s.id]={key:s.key,parts:s.parts,sky:s.sky,poses:[16/9,9/16].map(a=>[0,.25,.5,.75,1].map(u=>f.shotPose(s,s.start+(s.end-s.start)*u,a)))}
writeFileSync(out+'../poses.json',JSON.stringify(Q))
