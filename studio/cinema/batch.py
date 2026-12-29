"""Native Cycles website build. Rebuild only absent contiguous pieces.
The release contains graded inputs (10-bit negatives), never the private soundtrack.
"""
import json, os, sys, subprocess as sp, time, tempfile
from pathlib import Path
import film
HERE=Path(__file__).resolve().parent
CONFIG=json.loads((HERE/'dispatch.json').read_text())
TAG=CONFIG['tag']
def shots(kind):
    if kind=='day':
        for version in ['tour','promo']:
            for s in film.shots(version):
                if s[1]<29:
                    yield version,s[0],film.frames(s),s[1]
    else:
        import sink
        for version in ['tour','promo']:
            for s in sink.list_shots(version):
                yield version,'n'+s[0],sink.frames(s),int(s[0])
def budget(i):
    return next(row[1:] for row in CONFIG['budget'] if i in row[0])
def chunks():
    for v,k,n,i in shots(CONFIG['phase']):
        if CONFIG.get('only') and k not in CONFIG['only']:continue
        samples,cost=budget(i)
        size=max(8,round(CONFIG.get('seconds',2600)/cost))
        num=max(1,round(n/size))
        for j in range(num):
            a,b=round(n*j/num),round(n*(j+1)/num)
            yield (v,k,a,b-1,samples,cost)
def filename(t):
    v,k,a,b,_,_=t
    return f'{TAG}-{v}-{k}-{a:04d}-{b:04d}.mkv'
def assets():
    for delay in [0,3,12,30]:
        if delay: time.sleep(delay)
        try:
            # gh release view may truncate the assets after the first page.
            base='repos/{owner}/{repo}/releases/'
            ref=sp.check_output(['gh','api',base+'tags/'+TAG,'--jq','.id'],text=True).strip()
            assert ref.isdigit()
            records=sp.check_output(['gh','api',base+ref+'/assets?per_page=100','--paginate',
                '--jq','.[]|select(.state=="uploaded" and .size>0)|.name'],text=True)
            return set(records.splitlines())
        except (sp.CalledProcessError,ValueError):pass
    raise RuntimeError('release lookup failed')
def distribute(have):
    todo=[t for t in chunks() if filename(t) not in have]
    if not todo:return []
    total=sum((t[3]+1-t[2])*t[5]+35 for t in todo)
    size=CONFIG.get('jobSeconds',11500)
    count=min(len(todo),max(CONFIG.get('jobs',18),int(total/size+.99)))
    assert count<=256
    bins=[[0,[]] for _ in range(count)]
    for t in sorted(todo,key=lambda t:-(t[3]+1-t[2])*t[5]):
        row=min(bins,key=lambda b:b[0]);row[1].append(t);row[0]+=(t[3]+1-t[2])*t[5]+35
    return sorted(bins,reverse=True)
def check(f,v,n):
    z=sp.check_output(['ffprobe','-loglevel','error','-select_streams','v:0','-count_packets','-show_streams','-of','json',f])
    s=json.loads(z)['streams'][0]
    assert (s['width'],s['height'])==((2560,1440) if v=='tour' else (1440,2560))
    assert int(s['nb_read_packets'])==n and s['r_frame_rate']=='60/1'
def build(t,work):
    v,k,a,b,samples,cost=t
    dest=work/filename(t)
    start=time.monotonic()
    with tempfile.TemporaryDirectory(dir=work) as temp:
        args=([HERE/'sink.py',work,k[1:]] if k.startswith('n') else [HERE/'shoot.py',work,v,k])
        print('render',dest.name,samples,'spp',flush=True)
        env=dict(os.environ,CINEMA_VERSION=v,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS=str(min(8,os.cpu_count() or 4)))
        sp.run([sys.executable,*args,str(a),str(b),'1','1440',str(samples),temp],env=env,check=True)
        assert sorted(os.listdir(temp))==[f'{j:04d}.png' for j in range(a,b+1)]
        sp.run(['ffmpeg','-v','error','-nostdin','-xerror','-y','-framerate','60','-start_number',str(a),'-i',temp+'/%04d.png',
         '-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int','-c:v','libx264','-preset','fast','-crf','9',
         '-pix_fmt','yuv420p10le','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-g','30',dest],check=True)
    check(dest,v,b-a+1)
    for delay in [0,3,12,30,60]:
        if delay:time.sleep(delay)
        if not sp.call(['gh','release','upload',TAG,dest]):break
        if dest.name in assets():break
    else:raise RuntimeError('upload failed '+dest.name)
    elapsed=time.monotonic()-start
    print('built',dest.name,round(elapsed,1),'sec',round(elapsed/(b-a+1),2),'sec/frame',flush=True)
    dest.unlink()
def main():
    mode=sys.argv[1]
    if mode=='show':
        bins=distribute(set())
        print(len(bins),'jobs',len(list(chunks())),'pieces',sum(e[0] for e in bins)/3600,'CPU hours',max(e[0] for e in bins)/3600,'max')
        return
    work=Path(sys.argv[2]).resolve();plan=work/'plan.json'
    if mode=='plan':
        bins=distribute(assets());plan.write_text(json.dumps(bins))
        print(json.dumps(list(range(len(bins)))))
    elif mode=='run':
        start=time.monotonic()
        todo=json.loads(plan.read_text())[int(sys.argv[3])][1]
        have=assets()
        for t in todo:
            if filename(t) in have:continue
            if time.monotonic()-start>19400:raise TimeoutError('resume missing pieces on next pass')
            build(t,work)
    elif mode=='check':
        names=[filename(t) for t in chunks()]; assert len(names)==len(set(names))
        missing=sorted(set(names)-assets());print(len(names)-len(missing),'/',len(names),missing[:10]);sys.exit(bool(missing))
if __name__=='__main__':main()
