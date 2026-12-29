"""Incremental encodes for the three streaming tiers and mobile MP4.

A camera cut can be prepared while the next is still being traced. Each source
is the corresponding final, native silent picture. No soundtrack is read by
'prepare'. Before muxing, verify both checksums, exact PTS, closed GOP access
points on a common two-second grid and the decoder configuration at every cut.
The public path accepts only the repository score and the clean effects bus.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess as sp
import tempfile
import time

import delivery as out
import develop
import finish
import plan
import sound

WEB = {str(h): (h, *recipe, 'fast') for h,recipe in out.TIERS.items()}
FORMATS = {**WEB, 'phone': (1080, 17.3, 14200, '4.2', 'medium')}

def verify(file, shape, count, origin):
    """All frames advance by one sixtieth, despite B-picture decode order."""
    probe=json.loads(sp.check_output([
        'ffprobe','-v','error','-show_data_hash','sha256','-show_entries',
        'stream=codec_type,codec_name,width,height,avg_frame_rate,time_base,extradata_hash,color_space,color_transfer,color_primaries,pix_fmt:packet=pts,flags',
        '-of','json',file]))
    track,=probe['streams']
    assert (track['width'],track['height'])==shape
    assert track['codec_name']=='h264' and all(track[k]=='bt709' for k in ('color_space','color_transfer','color_primaries'))
    assert track['avg_frame_rate']=='60/1' and track['time_base']=='1/60000'
    assert track['pix_fmt']=='yuv420p'
    packets=probe['packets']
    assert sorted(int(p['pts']) for p in packets)==list(range(0,count*1000,1000)),file
    keys={int(p['pts'])//1000 for p in packets if 'K' in p['flags']}
    expected=set(range(-origin%120,count,120))|{0}
    if not keys.issuperset(expected):raise ValueError((file,'missing access points',sorted(expected-keys)))
    return track['extradata_hash']

def profile(shot,kind):
    v=shot.version
    cmd=out.video(v,*FORMATS[kind])
    if kind in WEB:
        # A fresh VBV reservoir at each edit otherwise adds up to two
        # seconds of bandwidth to every short shot. Start just below half
        # full and allow a one-second reservoir for the public streams.
        i=cmd.index('-x264-params')+1
        cmd[i]+=':vbv-init=0.38'
        cmd[cmd.index('-bufsize')+1]=cmd[cmd.index('-maxrate')+1]
    # A cut need not begin on a segment boundary. The first GOP stops at
    # the next boundary on the global clock. The remainder are all 120 frames.
    cuts=','.join(f'{i/60:.9f}' for i in range(-shot.first%120,shot.count,120) if i)
    if cuts:cmd+=['-force_key_frames',cuts,'-forced-idr','1']
    cmd+=['-an','-video_track_timescale','60000','-movie_timescale','60000']
    return cmd

def output(base,s,kind):
    return base/'tiers'/kind/s.filename()

def expected(s,kind,digest):
    return dict(src=digest,cmd=profile(s,kind),start=s.first,count=s.count)

def stored(path,config):
    proof=path.with_suffix('.json')
    if path.exists() and proof.exists():
        record=json.loads(proof.read_text())
        if record['key']==config and develop.sha(path)==record['sha']:
            return record['codec']
    return None

def validated(base,s):
    src=base/'printed'/s.filename()
    log=src.parent/'proof'/(s.name+'.source')
    if not log.exists() or not src.exists():return None
    proof=json.loads(log.read_text())
    digest=develop.sha(src)
    if proof['inputs']['recipe']!=develop.recipe() or proof['sha']!=digest:return None
    return digest

def make(base,s,kind,digest):
    target=output(base,s,kind)
    config=expected(s,kind,digest)
    if stored(target,config):return False
    target.parent.mkdir(exist_ok=True,parents=True)
    work=target.with_suffix('.partial.mp4')
    start=time.monotonic()
    out.command('-threads','2','-i',base/'printed'/s.filename(),'-map','0:v:0',*config['cmd'],work)
    code=verify(work,out.size(s.version,FORMATS[kind][0]),s.count,s.first)
    work.replace(target)
    log=target.with_suffix('.json')
    tmp=log.with_suffix('.partial')
    tmp.write_text(json.dumps(dict(key=config,sha=develop.sha(target),codec=code)))
    tmp.replace(log)
    print('Encoded',s.name,kind,s.count,'frames',round(time.monotonic()-start,2),'s',
          round(target.stat().st_size*480/s.count/1e6,2),'Mbit/s',flush=True)
    return True

def listing(base,v,kind,shots):
    # Only file names from plan.py are permitted in the concat demuxer file.
    directory=base/'tiers'/kind
    codes=set()
    lines=['ffconcat version 1.0']
    for s in shots:
        assert s.version==v
        path=output(base,s,kind)
        digest=validated(base,s)
        if not digest:raise ValueError('Print must be verified: '+s.name)
        codec=stored(path,expected(s,kind,digest))
        if not codec:raise ValueError('Rebuild '+kind+' '+s.name)
        codes.add(codec)
        lines.extend([f"file '{path.name}'",f'duration {s.count/60:.12f}'])
    if len(codes)!=1:raise ValueError(('Inconsistent avcC',v,kind,codes))
    index=directory/(v+'.ffconcat')
    index.write_text('\n'.join(lines)+'\n')
    return ['-f','concat','-safe','0','-i',index]

def package_web(base,v,dest):
    out.require_public()
    dest.mkdir(exist_ok=True,parents=True)
    shots=list(plan.timeline(v))
    duration=shots[-1].end
    with tempfile.TemporaryDirectory(prefix='web-',dir=dest.parent) as td:
        temp=Path(td)
        for track in ('score','effects'):
            src=temp/(track+'.m4a')
            sound.render(v,src,fx_only=track=='effects')
            out.command('-i',src,'-map','0:a:0','-c:a','copy',*out.playlist(v+'-'+track),folder=temp)
        for kind in WEB:
            stem=v+'-'+kind
            out.command(*listing(base,v,kind,shots),'-map','0:v:0','-an','-c:v','copy',*out.playlist(stem),folder=temp)
            print(stem, out.rates(temp,stem,duration),flush=True)
        out.manifests(v,temp,[1080,720,1440],duration)
        for path in sorted(temp.iterdir()):
            if path.suffix in ('.m3u8','.mp4'):path.replace(dest/path.name)

def phone(base,v,master,dest):
    if dest.is_relative_to(out.ROOT):raise RuntimeError('Mobile copies must remain outside the repository')
    out.inspect(v,master)
    dest.mkdir(exist_ok=True,parents=True)
    target=dest/out.name(v,1080)
    temp=target.with_suffix('.partial.mp4')
    shots=list(plan.timeline(v))
    out.command(*listing(base,v,'phone',shots),'-i',master,'-map','0:v:0','-map','1:a:0',
                '-c','copy','-video_track_timescale','60000','-movie_timescale','60000',
                '-movflags','+faststart',temp)
    out.inspect(v,temp,1080)
    temp.replace(target)

def main():
    command=argparse.ArgumentParser(description=__doc__)
    command.add_argument('action',choices=['prepare','web','phone','status'])
    command.add_argument('base',type=Path)
    command.add_argument('--version',choices=plan.SIZE)
    command.add_argument('--shot',action='append')
    command.add_argument('--dest',type=Path)
    command.add_argument('--master',type=Path)
    args=command.parse_args()
    base=args.base.resolve()
    if args.action in ('prepare','status'):
        ready,done,builds=[],0,0
        for s in plan.all_cuts():
            if args.version and args.version!=s.version:continue
            if args.shot and s.name not in args.shot:continue
            digest=validated(base,s)
            if not digest:continue
            for k in FORMATS:
                if args.action=='prepare':
                    builds+=int(make(base,s,k,digest))
                elif not stored(output(base,s,k),expected(s,k,digest)):
                    ready.append(s.name)
                    break
            else:done+=s.count
        print('Available across all four encodes:',done,'frames. Encodes made:',builds,'Remaining prints:',*ready,flush=True)
    else:
        if not args.dest or not args.version:command.error('Specify --dest and --version')
        if args.action=='web':package_web(base,args.version,args.dest.resolve())
        else:
            if not args.master:command.error('Specify --master to supply the audio')
            phone(base,args.version,args.master.resolve(),args.dest.resolve())

if __name__=='__main__':main()
