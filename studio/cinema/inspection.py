"""Verify the final files, independently of the encoders and the web checks.

python studio/cinema/inspection.py tour --public /path/to/public --films dist/films --decode
A private pair can be compared locally with --personal /path/to/personal.
Report only stream properties and digest equality. Never print recording metadata.
"""
import argparse
import json
import hashlib
import subprocess as sp
from pathlib import Path
import numpy as np
import delivery as d
import plan
import sound

def require(condition,why):
    if not condition:raise ValueError(why)

def packet_clock(path,shape,frames,decode=False,segmented=False):
    args=['ffprobe','-v','error','-select_streams','v:0','-show_entries',
      'stream=time_base,width,height,codec_name,pix_fmt,color_space,color_transfer,color_primaries:packet=pts,flags',
      '-of','json',str(path)]
    result=json.loads(sp.check_output(args))
    stream,=result['streams']
    require((stream['width'],stream['height'])==shape,('incorrect size',stream))
    require(stream['codec_name']=='h264' and stream['pix_fmt']=='yuv420p',stream)
    for prop in ['color_space','color_transfer','color_primaries']:
        require(stream[prop]=='bt709',stream)
    pts=[int(x['pts']) for x in result['packets']]
    require(len(pts)==frames,('frame count',path.name,len(pts)))
    require(stream['time_base']=='1/60000',stream)
    require(sorted(pts)==list(range(0,1000*frames,1000)),('missing or repeated PTS',path.name))
    keys={p//1000 for p,x in zip(pts,result['packets']) if 'K' in x['flags']}
    if segmented:require(set(range(0,frames,120)).issubset(keys),('no IDR on segment boundary',path.name))
    require(0 in keys,('not random access',path.name))
    if decode:
        sp.run(['ffmpeg','-nostdin','-loglevel','error','-xerror','-threads','4','-i',path,
                '-map','0:v:0','-an','-fps_mode','passthrough','-f','null','-'],check=True)
    return dict(size=list(shape),samples=frames,keys=len(keys),decoded=decode)

def elementary(path,track):
    return sp.check_output(['ffmpeg','-nostdin','-loglevel','error','-xerror','-i',path,'-map',track,
       '-c','copy','-f','hash','-hash','sha256','-'],text=True).strip()

def levels(path,n):
    # AAC padding can be a fraction of an access unit. Compare the common span.
    pcm=sound.read(path)
    require(abs(len(pcm)-n)<2048,('unexpected audio duration',path.name,len(pcm),n))
    pcm=pcm[:n]
    peak=float(np.max(np.abs(pcm)))
    rms=float(np.sqrt(np.mean(pcm**2)))
    require(.0001<rms<.6 and .01<peak<=1.,('audio level',path.name,peak,rms))
    return dict(peak_dBFS=round(float(20*np.log10(peak)),2),rms_dBFS=round(float(20*np.log10(rms)),2))

def photo(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('version',choices=d.MOVIES)
    for key in ('public','personal','films','printed','out'):
        parser.add_argument('--'+key,type=Path)
    parser.add_argument('--decode',action='store_true')
    args=parser.parse_args()
    v=args.version
    frames=d.count(v)
    n=800*frames
    report={'version':v,'duration':frames/60,'fps':60,'frames':frames}
    if args.personal and args.personal.resolve().is_relative_to(d.ROOT):raise ValueError('Keep personal files outside this repository')
    if args.printed:
        seen=set()
        findings=[]
        for s in plan.timeline(v):
            root=args.printed/'proof'
            proof=json.loads((root/(s.name+'.json')).read_text())
            ready=json.loads((root/(s.name+'.source')).read_text())
            require(ready['sha']=='sha256:'+photo(args.printed/s.filename()),s.name+' changed after approval')
            require(len(proof['frames'])==proof['native']==s.count and not proof['errors'],proof['errors'])
            for i in [0,s.count//2,s.count-1]:
                require((root/(s.name+f'-{i:04d}.jpg')).stat().st_size>100,'missing review plate')
            if proof['jumps'] or proof['flutter']:
                findings.append(dict(shot=s.name,motion=proof['jumps'],brightness=proof['flutter']))
            for key in ready['inputs']['assets']:
                require(key not in seen,('duplicate negative',key))
                seen.add(key)
        report.update(shots=len(plan.shots(v)),segments=len(seen),review=findings)
    public=args.public/d.name(v) if args.public else None
    personal=args.personal/d.name(v) if args.personal else None
    mobile=args.personal/d.name(v,1080) if args.personal else None
    for role,p,edge in [('public',public,1440),('personal',personal,1440),('mobile',mobile,1080)]:
        if p is None:continue
        d.inspect(v,p,edge)
        fields=packet_clock(p,d.size(v,edge),frames,decode=args.decode)
        if role=='public':require(p.stat().st_size<2*1024**3,'over release limit')
        fields.update(bytes=p.stat().st_size,sha256=photo(p),audio=levels(p,n))
        report[role]=fields
        print(role,fields,flush=True)
    if personal:
        require(elementary(personal,'0:a')==elementary(mobile,'0:a'),'different soundtrack in mobile copy')
    if public and personal:
        require(elementary(public,'0:v')==elementary(personal,'0:v'),'public picture differs from private')
        require(elementary(public,'0:a')!=elementary(personal,'0:a'),'private track must not be deployed')
        report['matching_picture_distinct_audio']=True
    if args.films:
        d.require_public()
        for k in d.TIERS:
            stem=f'{v}-{k}'
            file=args.films/(stem+'.m3u8')
            fields=packet_clock(file,d.size(v,k),frames,decode=args.decode,segmented=True)
            fields['average_bps'],fields['peak_bps']=d.rates(args.films,stem,frames/60)
            report[stem]=fields
            print(stem,fields,flush=True)
        score=args.films/(v+'-score.m3u8')
        fx=args.films/(v+'-effects.m3u8')
        require(elementary(score,'0:a')!=elementary(fx,'0:a'),'no clean foley mix')
        report['stream_audio']=dict(score=levels(score,n),effects=levels(fx,n))
        if public:
            require(elementary(score,'0:a')==elementary(public,'0:a'),'unexpected public streaming soundtrack')
            report['public_sound_matches_stream']=True
    if args.out:
        args.out.write_text(json.dumps(report,indent=2)+'\n')
    print('Verified',v,flush=True)

if __name__=='__main__':main()
