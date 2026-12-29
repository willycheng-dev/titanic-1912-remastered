"""Verify, print and assemble native, contiguous Cycles frames.

FONTS=fonts python studio/cinema/finish.py shot tour s07 negatives printed
python studio/cinema/finish.py join tour printed soundtrack.m4a tour.mp4
The site excerpt is made separately from *selected* uncaptioned originals.
"""
from collections import deque
import ctypes as ct
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import tempfile
import time
import cv2
import numpy as np
import plan
from titles import Title

HOME=Path(__file__).resolve().parent
cv2.setNumThreads(1)

def check(path,shape,n,rate=60,decode=False):
    cmd=['ffprobe','-v','error','-select_streams','v:0','-show_streams','-count_packets']
    if decode:cmd+=['-count_frames']
    d=json.loads(sp.check_output(cmd+['-of','json',str(path)]))['streams'][0]
    if (d['width'],d['height'])!=shape or int(d['nb_read_packets'])!=n or d['r_frame_rate']!=f'{rate}/1':
        raise ValueError((path,n,d))
    if decode and int(d['nb_read_frames'])!=n:raise ValueError(('decoded frames',path,n))
    return d

def segments(folder,s):
    ordered=[]
    for f in Path(folder).glob(f'*-{s.name}-*.mkv'):
        m=re.fullmatch(r'.+-(\d{4})-(\d{4})\.mkv',f.name)
        if m:ordered.append((int(m[1]),int(m[2]),f))
    n=0
    for i,j,f in sorted(ordered):
        if i!=n or j<i:raise ValueError(('duplicate or absent frame',n,f))
        check(f,plan.SIZE[s.version],j+1-i)
        n=j+1
    if n!=s.count:raise ValueError((s.name,n,s.count))
    return [f for _,_,f in sorted(ordered)]

def frames(files,w,h):
    for path in files:
        cmd=['ffmpeg','-v','error','-nostdin','-xerror','-threads','2','-i',str(path),'-map','0:v:0',
             '-vf','scale=in_color_matrix=bt709:flags=accurate_rnd+full_chroma_int',
             '-fps_mode','passthrough','-f','rawvideo','-pix_fmt','bgr48le','-']
        proc=sp.Popen(cmd,stdout=sp.PIPE)
        try:
            while True:
                raw=proc.stdout.read(w*h*6)
                if not raw:break
                assert len(raw)==w*h*6,('truncated frame',path)
                yield np.frombuffer(raw,np.uint16).reshape(h,w,3)
            if proc.wait():raise RuntimeError('decoder error: '+str(path))
        finally:
            if proc.poll() is None:proc.terminate()
            proc.stdout.close()
            proc.wait()

def load_grade():
    src=HOME/'grade.cpp'
    key=hashlib.sha256(src.read_bytes()).hexdigest()[:16]
    path=Path(tempfile.gettempdir())/('print-1912-'+key+'.so')
    if not path.exists():
        tmp=str(path)+'.'+str(os.getpid())
        sp.run(['g++','-std=c++17','-O3','-march=native','-ffast-math','-fopenmp','-shared','-fPIC',src,'-o',tmp],check=True)
        os.replace(tmp,path)
    run=ct.CDLL(str(path)).print_frame
    img=np.ctypeslib.ndpointer(dtype='u2',flags='C_CONTIGUOUS')
    f32=np.ctypeslib.ndpointer(dtype='f4',flags='C_CONTIGUOUS')
    run.argtypes=[img]*4+[f32]*4+[ct.c_int]*4
    run.restype=None
    return run

def look(s):
    # B, G, R, S-curve, saturation, edge falloff, lens bloom, black floor,
    # gain and small-scale highlight detail. A constant grade within a shot.
    if s.group=='rooms':
        q=[1.016,1.004,1.,.105,1.018,.137,.126,.005,1.026,.31]
        if s.world in (8,14,18,22,25):q[8]=.993
    elif s.group=='sun':
        q=[1.015,1.011,1.006,.149,1.043,.15,.145,.005,1.013,.29]
        if s.world in (27,28):q=[1.006,1.,1.025,.115,1.032,.19,.22,.006,1.025,.23]
    elif s.night in (5,8):
        q=[1.02,1.,.92,.162,1.06,.205,.193,.004,1.008,.28]
    elif s.night>22:
        q=[1.06,.969,.822,.186,.986,.242,.192,.003,.937,.225]
        if s.night>24:q[8]=.895
    elif s.night==7:
        q=[1.015,1.01,1.,.142,1.07,.177,.21,.004,1.014,.34]
    elif s.night==10:
        q=[1.,1.,1.,.105,1.026,.100,.121,.003,1.,.24]
    else:
        q=[1.051,1.014,.995,.162,1.04,.184,.289,.004,1.023,.235]
        if s.night in (3,4):q[8]=1.016
    return np.asarray(q,'f4')

def optics(image):
    h,w=image.shape[:2]
    small=cv2.resize(image,(w//4,h//4),interpolation=cv2.INTER_AREA).astype('f4')/65535.
    y=cv2.cvtColor(small,cv2.COLOR_BGR2GRAY)
    hot=small*np.maximum(y[:,:,None]-.65,0)*1.75
    core=cv2.GaussianBlur(hot,(0,0),2.7)
    low=cv2.resize(hot,(w//16,h//16),interpolation=cv2.INTER_AREA)
    broad=cv2.resize(cv2.GaussianBlur(low,(0,0),4.35),(w//4,h//4),interpolation=cv2.INTER_CUBIC)
    streak=cv2.GaussianBlur(core,(0,0),sigmaX=14,sigmaY=.8)
    halation=core*.49+broad*.78+streak*.135
    return cv2.resize(halation,(w,h),interpolation=cv2.INTER_LINEAR),np.uint8(y*255+.5)

class Printer:
    def __init__(self,s):
        self.s=s
        self.settings=look(s)
        self.run=load_grade()
        self.flow=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
        self.flow.setFinestScale(0)
    def print(self,current,previous,nxt,index):
        src,gray,light=current
        out=np.empty_like(src)
        vectors=[self.flow.calc(gray,item[1],None) if current is not item
                 else np.zeros((*gray.shape,2),'f4') for item in (previous,nxt)]
        h,w=src.shape[:2]
        assert w%4==0 and h%4==0
        self.run(out,src,previous[0],nxt[0],*vectors,light,self.settings,w,h,index,1)
        return out

def spool(files,w,h,printer):
    src=frames(files,w,h)
    def read():
        frame=next(src,None)
        if frame is None:return None
        light,gray=optics(frame)
        return frame,gray,light
    a=read()
    if a is None:raise ValueError('empty negative')
    prev=a
    k=0
    while a is not None:
        b=read()
        yield printer.print(a,prev,b or a,k),a[1]
        k+=1
        prev,a=a,b

def encoder(path,w,h,rate=60,crf='14',preset='medium'):
    return sp.Popen(['ffmpeg','-v','error','-nostdin','-xerror','-y','-f','rawvideo',
        '-pix_fmt','bgr48le','-s',f'{w}x{h}','-r',str(rate),'-i','-','-an',
        '-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int',
        '-fps_mode','passthrough','-c:v','libx264','-threads',os.environ.get('ENC_THREADS','3'),
        '-preset',preset,'-crf',str(crf),'-profile:v','high','-level:v','5.1' if rate==60 else '4.1',
        '-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-color_range','tv',
        '-g',str(2*rate),'-x264-params','scenecut=0:ref=4:aq-mode=3:aq-strength=0.84',
        '-video_track_timescale',str(rate*1000),'-movie_timescale',str(rate*1000),
        '-movflags','+faststart',str(path)],stdin=sp.PIPE)

# The established mobile player switches resolution on the same 24 Hz keyframe.
# Sample 2635 already-rendered source frames once each, no repeats or blending.
SITE_FIRST=1397
SITE_N=4032-SITE_FIRST
NATIVE_NIGHT=5880
def site_index(s):
    if not s.night or s.version!='tour':return set()
    first=s.first-(12229-NATIVE_NIGHT)
    take={round(i*(NATIVE_NIGHT-1)/(SITE_N-1))-first for i in range(SITE_N)}
    return {i for i in take if 0<=i<s.count}

def site_frame(frame,s):
    # 2560 x 1088 is exactly the 40:17 aperture of the existing feature.
    y0={13:98,14:101,21:74,22:185,25:208,26:162}.get(s.night,176)
    return cv2.resize(frame[y0:y0+1088],(1920,816),interpolation=cv2.INTER_AREA)

def proof(image,path,width):
    frame=np.uint8(image>>8)
    h,w=frame.shape[:2]
    if width<w:frame=cv2.resize(frame,(width,round(h*width/w)),interpolation=cv2.INTER_AREA)
    if not cv2.imwrite(str(path),frame,[cv2.IMWRITE_JPEG_QUALITY,95]):
        raise IOError(path)

def print_shot(s,files,out,partial=False):
    w,h=plan.SIZE[s.version]
    out=Path(out)
    out.mkdir(parents=True,exist_ok=True)
    reads=out/'proof'
    reads.mkdir(exist_ok=True)
    partials=out/(s.name+'.printing.mp4')
    site=out/(s.name+'.excerpt.mp4')
    m=encoder(partials,w,h)
    grab=site_index(s)
    strip=encoder(site,1920,816,24,'12','veryfast') if grab else None
    title=Title(s)
    prev=None
    metrics=[]
    errors=[]
    samples=0
    start=time.monotonic()
    total=s.count if not partial else sum(int(json.loads(sp.check_output([
        'ffprobe','-v','error','-select_streams','v:0','-show_streams','-count_packets','-of','json',f
    ]))['streams'][0]['nb_read_packets']) for f in files)
    try:
        for i,(pic,g) in enumerate(spool(files,w,h,Printer(s))):
            # QA is done on the source, before grading, captions or dither.
            delta=cv2.absdiff(prev,g) if prev is not None else np.zeros_like(g)
            metrics.append([round(float(g.mean()),4),round(float(g.std()),4),int(g.max()),
                            round(float(delta.mean()),5),round(float((delta>30).mean()),6)])
            if g.max()<12 or g.std()<.6:errors.append(('black/flat',i))
            if prev is not None and not delta.any():errors.append(('duplicate',i))
            prev=g
            if i in (0,total//2,total-1):
                proof(pic,reads/f'{s.name}-{i:04d}.jpg',870 if w>h else 495)
            if i==total//2:proof(pic,reads/f'{s.name}-still.jpg',w)
            if i in grab:strip.stdin.write(site_frame(pic,s).tobytes())
            title.apply(pic,i)
            if i==total//2 and title.on:proof(pic,reads/f'{s.name}-title.jpg',1080 if w>h else 640)
            m.stdin.write(pic.tobytes())
            samples+=1
            if i%60==59:print(s.name,samples,'/',total,round((time.monotonic()-start)/samples,3),'sec/frame',flush=True)
    finally:
        m.stdin.close()
        if strip:strip.stdin.close()
        ok=m.wait()==0
        if strip:ok=(strip.wait()==0 and ok)
    if samples!=total or not ok:raise RuntimeError(('print failure',s.name,samples,total))
    check(partials,(w,h),total)
    if strip:check(site,(1920,816),sum(i<total for i in grab),24)
    y=np.array(metrics)
    # Flag high-frequency reversals independently of intentional slow exposure fades.
    scale=np.median(y[1:,3])
    jumps=np.where((y[:,3]>max(9.,scale*3.7))|(y[:,4]>.47))[0]
    flutter=np.where(np.abs(np.diff(y[:,0],2))>5.)[0]+1
    report=dict(name=s.name,native=samples,errors=errors,jumps=jumps.tolist(),flutter=flutter.tolist(),frames=metrics)
    (reads/(s.name+'.json')).write_text(json.dumps(report,separators=(',',':')))
    if errors:raise RuntimeError((s.name,errors))
    target=out/s.filename('.test' if partial else '')
    os.replace(partials,target)
    print(target.name,samples,'frames',round(time.monotonic()-start,1),'s',len(jumps),'motion flags',len(flutter),'light flags',flush=True)

def join(version,folder,score,target):
    folder=Path(folder)
    cuts=list(plan.timeline(version));w,h=plan.SIZE[version]
    total=sum(s.count for s in cuts)
    playlist=folder/(version+'.ffconcat')
    lines=['ffconcat version 1.0']
    for s in cuts:
        path=folder/s.filename()
        check(path,(w,h),s.count)
        lines.extend([f"file '{path.name}'",f'duration {s.count/60:.12f}'])
    playlist.write_text('\n'.join(lines)+'\n')
    sp.run(['ffmpeg','-v','error','-nostdin','-xerror','-y','-f','concat','-safe','0','-i',playlist,
            '-i',score,'-map','0:v:0','-map','1:a:0','-c','copy','-metadata','title=Titanic • 1912 Remastered',
            '-movie_timescale','60000','-video_track_timescale','60000','-movflags','+faststart',target],check=True)
    check(target,(w,h),total,decode=True)
    pts=np.fromstring(sp.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','packet=pts','-of','csv=p=0',target]).decode(),sep=' ',dtype='int64')
    if not np.array_equal(np.sort(pts),np.arange(total)*1000):raise ValueError('irregular presentation timestamps')
    print(target,total,'unique 60 Hz samples checked')

if __name__=='__main__':
    cmd,v,*args=sys.argv[1:]
    if cmd=='shot':
        k,folder,out=args;s=plan.shots(v)[k]
        print_shot(s,segments(folder,s),out)
    elif cmd=='test':
        k,negative,out=args
        print_shot(plan.shots(v)[k],[negative],out,partial=True)
    elif cmd=='join':join(v,*args)
    else:raise ValueError(cmd)
