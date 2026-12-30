"""Assemble deterministic MP4 releases, lightweight mobile copies and the web films.
No code here can upload. The only music in the public path is dist/score.m4a.
All HLS variants use the same 2 s random access points. The viewer's personal
score is played locally against a separate effects-only playlist.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess as sp
import tempfile
import sys
import plan
import finish
import sound

ROOT=Path(__file__).resolve().parents[2]
MUSIC='6312983c2fc4e168946ea314e58212624724a281ed4bab89e7c2fb9022ad5cf7'
MOVIES={'tour':'titanic-tour','promo':'titanic-promo-vertical'}
COLOUR=['-pix_fmt','yuv420p','-colorspace','bt709','-color_range','tv','-color_primaries','bt709','-color_trc','bt709']
TIERS={1440:(17.8,12400,'5.1'),1080:(19.1,5350,'4.2'),720:(21.,2260,'3.2')}
def count(v):return sum(s.count for s in plan.timeline(v))
def size(v,u):return (round(u*16/9),u) if v=='tour' else (u,round(u*16/9))
def name(v,x=1440):return MOVIES[v]+f'-{x}p60.mp4'
def require_public():
    if hashlib.sha256(sound.PUBLIC.read_bytes()).hexdigest()!=MUSIC:raise ValueError('Unexpected public score')
def command(*args,folder=None):
    sp.run(['ffmpeg','-nostdin','-loglevel','error','-xerror','-y',*args],cwd=folder,check=True)
def inspect(v,path,level=1440):
    streams=json.loads(sp.check_output(['ffprobe','-v','error','-of','json','-show_streams','-count_packets',path]))['streams']
    assert len(streams)==2
    vid,aud=streams
    assert (vid['width'],vid['height'])==size(v,level) and vid['codec_name']=='h264'
    assert vid['r_frame_rate']==vid['avg_frame_rate']=='60/1',vid
    assert vid['color_space']=='bt709' and int(vid['nb_read_packets'])==count(v)
    assert aud['codec_name']=='aac' and aud['sample_rate']=='48000' and aud['channels']==2
    assert abs(float(aud['duration'])-count(v)/60)<=1/48000
    assert abs(float(vid['start_time']))<1e-5 and abs(float(aud['start_time']))<1e-5
    assert vid['pix_fmt']=='yuv420p'
    with path.open('rb') as f:
        hdr=f.read(4096);assert 0<hdr.find(b'moov') and (b'mdat' not in hdr or hdr.index(b'moov')<hdr.index(b'mdat'))
    print(path.name,vid['width'],vid['height'],count(v),vid['duration'],path.stat().st_size,'bytes',flush=True)
def video(v,u,crf,rate,level,preset):
    w,h=size(v,u)
    scale=['-vf',f'scale={w}:{h}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709:out_color_matrix=bt709,setsar=1'] if u!=1440 else []
    return [*scale,'-c:v','libx264','-threads',os.getenv('ENC_THREADS','4'),'-preset',preset,
            '-fps_mode','passthrough','-profile:v','high','-level:v',level,'-g','120','-sc_threshold','0',
            '-x264-params','aq-mode=3:aq-strength=0.87:ref=4:open-gop=0:colorprim=bt709:transfer=bt709:colormatrix=bt709',
            '-crf',str(crf),'-maxrate',f'{rate}k','-bufsize',f'{rate*2}k',*COLOUR]
def small(v,master,dst):
    inspect(v,master)
    target=dst/name(v,1080)
    writing=target.with_suffix('.working.mp4')
    command('-i',master,'-map','0:v:0','-map','0:a:0',*video(v,1080,17.3,14200,'4.2','medium'),
        '-c:a','copy','-video_track_timescale','60000','-movie_timescale','60000','-movflags','+faststart',writing)
    inspect(v,writing,1080)
    writing.replace(target)

def playlist(stem):
    # Both tracks start on picture zero. Keep B-picture decode preroll and
    # AAC priming in the edit list instead of translating all timestamps.
    return ['-avoid_negative_ts','disabled','-f','hls','-hls_playlist_type','vod','-hls_time','2','-hls_segment_type','fmp4',
        '-hls_flags','independent_segments','-hls_fmp4_init_filename',stem+'-init.mp4',
        '-hls_segment_filename',stem+'-%03d.mp4',stem+'.m3u8']
def fold_audio_tail(folder,stem):
    # When the edit ends exactly on a segment boundary FFmpeg can leave
    # a single AAC packet in a segment of its own because of encoder delay.
    # hls.js then never closes the MediaSource, hanging just before the end.
    # fMP4 allows multiple moof/mdat pairs per segment. Preserve every byte,
    # including the original priming, decode timestamps and last sample.
    path=folder/(stem+'.m3u8')
    text=path.read_text()
    entries=list(re.finditer(r'#EXTINF:([0-9.]+),\n([^\n]+)\n',text))
    if len(entries)<2 or float(entries[-1][1])>.05:return
    a,b=entries[-2:]
    first,last=folder/a[2],folder/b[2]
    assert a.end()==b.start() and first!=last
    duration=float(a[1])+float(b[1])
    with first.open('ab') as f:f.write(last.read_bytes())
    path.write_text(text[:a.start()]+f'#EXTINF:{duration:.6f},\n{first.name}\n'+text[b.end():])
    last.unlink()

def rates(folder,stem,length,visual=True):
    manifest=(folder/(stem+'.m3u8')).read_text()
    assert '#EXT-X-ENDLIST' in manifest and '#EXT-X-PLAYLIST-TYPE:VOD' in manifest
    table=re.findall(r'#EXTINF:([\d.]+),\n([^\n]+)',manifest)
    secs=sum(float(d) for d,f in table)
    if abs(secs-length)>(.0001 if visual else .036):raise RuntimeError((stem,secs,length))
    if visual:assert all(abs(float(d)-2)<1.e-5 for d,f in table[:-1])
    total=0
    peak=0
    for duration,name_ in table:
        f=folder/name_
        assert f.stat().st_size<23*1024**2 and f.stat().st_size>120
        bits=f.stat().st_size*8
        total+=bits
        if float(duration)>.65:peak=max(peak,round(bits/float(duration)))
    return int(total/secs),peak

def manifests(v,folder,choices,length,geometry=size):
    # Separate audio lets the personalized version keep all foley without
    # downloading, modifying or transmitting a user's recording.
    for bus,tail in [('score',''),('effects','-fx')]:
        audio=v+'-'+bus
        fold_audio_tail(folder,audio)
        aavg,apk=rates(folder,audio,length,False)
        data=['#EXTM3U','#EXT-X-VERSION:7','#EXT-X-INDEPENDENT-SEGMENTS',
            f'#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="bed",NAME="Stereo",CHANNELS="2",DEFAULT=YES,AUTOSELECT=YES,URI="{audio}.m3u8"']
        for tier in choices:
            w,h=geometry(v,tier)
            stem=f'{v}-{tier}'
            avg,peak=rates(folder,stem,length)
            init=(folder/(stem+'-init.mp4')).read_bytes()
            q=init.index(b'avcC')+5
            profile='avc1.'+init[q:q+3].hex()
            data.extend([f'#EXT-X-STREAM-INF:BANDWIDTH={int((peak+apk)*1.04)},AVERAGE-BANDWIDTH={avg+aavg},RESOLUTION={w}x{h},FRAME-RATE=60.000,CODECS="{profile},mp4a.40.2",AUDIO="bed"',stem+'.m3u8'])
        (folder/(v+tail+'.m3u8')).write_text('\n'.join(data)+'\n')
def web(v,master,folder,preset='fast'):
    require_public()
    inspect(v,master)
    with tempfile.TemporaryDirectory(prefix='cinema-') as tmp:
        temp=Path(tmp)
        fx=temp/'effects.m4a'
        soundtrack=temp/'score.m4a'
        # Always start with public audio. Discard every audio track in input.
        sound.render(v,fx,fx_only=True)
        sound.render(v,soundtrack)
        for group,src in [('score',soundtrack),('effects',fx)]:
            command('-i',src,'-map','0:a:0','-c:a','copy',*playlist(v+'-'+group),folder=temp)
        for u,(crf,rate,level) in TIERS.items():
            print('HLS',v,u,flush=True)
            cmd=video(v,u,crf,rate,level,preset)
            command('-i',master,'-map','0:v:0','-an',*cmd,*playlist(f'{v}-{u}'),folder=temp)
            print('avg/peak',rates(temp,f'{v}-{u}',count(v)/60),flush=True)
        manifests(v,temp,[1080,720,1440],count(v)/60)
        for path in sorted(temp.iterdir()):
            if path.suffix in ('.m3u8','.mp4'):path.replace(folder/path.name)
def build(v,src,dst,local):
    path=dst/name(v)
    if local and (path.is_relative_to(ROOT) or local.resolve().is_relative_to(ROOT)):
        raise RuntimeError('Private soundtracks must remain outside the repository')
    if not local:require_public()
    with tempfile.TemporaryDirectory() as tmp:
        mix=Path(tmp)/'mix.m4a'
        sound.render(v,mix,local)
        target=path.with_suffix('.working.mp4')
        finish.join(v,src,mix,target)
        inspect(v,target)
        target.replace(path)
def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('task',choices=['master','mobile','hls','check'])
    cli.add_argument('version',choices=plan.SIZE)
    cli.add_argument('src',type=Path)
    cli.add_argument('dst',type=Path,nargs='?')
    cli.add_argument('--local',type=Path)
    args=cli.parse_args()
    v=args.version
    src=args.src.resolve()
    if args.task=='check':return inspect(v,src,1080 if '1080p' in src.name else 1440)
    dst=args.dst.resolve()
    dst.mkdir(exist_ok=True,parents=True)
    if args.task=='master':return build(v,src,dst,args.local)
    if args.local:raise ValueError('Only the private master accepts a recording')
    if args.task=='mobile':
        if dst.is_relative_to(ROOT):raise RuntimeError('Keep mobile copies local')
        return small(v,src,dst)
    if args.task=='hls':return web(v,src,dst)

if __name__=='__main__':main()
