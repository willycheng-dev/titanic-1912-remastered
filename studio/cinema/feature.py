"""Project selected native exposures onto the separate, 168-second web film.

Original edit 0..1396 (24 fps) remains unchanged. In the new section the
collision and flooding are printed at 0.8x, returning to normal speed at
the propeller reveal. From that point on, the feature and tour share the
same seconds to go. In particular the local music cue for the first break
falls at 216.78 s on *both* clocks. No blended, duplicated or invented frames.
"""
from bisect import bisect_left
import json,os,subprocess as sp,sys
from pathlib import Path
import plan

HERE=Path(__file__).resolve().parent
SITE_FIRST=1397
SITE_N=4032-SITE_FIRST
NATIVE_NIGHT=5880
# 2:1 cadence to frame 2830, then the standard alternating 2/3 cadence.
# Exactly one native frame is sampled per web frame.
def negative(i):
    return max(2*i, NATIVE_NIGHT-((SITE_N-i)*5+1)//2)
selected=[negative(i) for i in range(SITE_N)]
assert len(set(selected))==SITE_N and selected[0]==0 and selected[-1]==5877
def shot_head(s):
    return s.first-(12229-NATIVE_NIGHT)
def site_index(s):
    if not s.night or s.version!='tour':return set()
    first=shot_head(s)
    return {j-first for j in selected if first<=j<first+s.count}

# Both the view button and the free camera's return operation keep their
# 44 existing IDs. A few extra cameras illustrate one chapter in the film.
def boundaries():
    shots=plan.shots('tour')
    marks=[(1,0),(3,0),(5,0),(9,0),(14,0),(17,0),(18,0),(20,0),(22,0),
           (23,0),(23,132),(24,0),(25,0),(25,91),(26,0)]
    return [SITE_FIRST+bisect_left(selected,shot_head(shots[f'n{k:02d}'])+offset)
            for k,offset in marks]+[4032]

def chapters(site):
    times=boundaries()
    starts=[round(st/24,8) for st in times]
    starts[0]=58.22 # Preserve 00:58.22 links. First frame actually starts at 1397/24.
    path=site/'src/picture.json'
    cuts=json.loads(path.read_text())
    assert [c[0] for c in cuts[-15:]]==list(range(29,44))
    for j,cut in enumerate(cuts[-15:]):cut[1:3]=starts[j:j+2]
    assert cuts[-10][1]==128.
    path.write_text(json.dumps(cuts,ensure_ascii=False,indent=1)+'\n')
    print('24 fps chapters',*zip(range(29,44),times,starts))

def excerpt(d,target):
    from finish import check
    lines=['ffconcat version 1.0']
    for s in plan.timeline('tour'):
        if not s.night:continue
        clip=d/(s.name+'.excerpt.mp4')
        n=len(site_index(s))
        check(clip,(1920,816),n,24)
        lines.extend([f"file '{clip.name}'",f'duration {n/24:.12f}'])
    concat=d/'feature.ffconcat'
    concat.write_text('\n'.join(lines)+'\n')
    sp.run(['ffmpeg','-v','error','-nostdin','-xerror','-y','-f','concat','-safe','0',
            '-i',concat,'-map','0:v','-c','copy','-an','-video_track_timescale','24000','-movie_timescale','24000',target],check=True)
    check(target,(1920,816),SITE_N,24,True)
    pts=sorted(int(x) for x in sp.check_output(['ffprobe','-v','error','-select_streams','v:0',
         '-show_entries','packet=pts','-of','csv=p=0',target]).splitlines())
    assert pts==[i*1000 for i in range(SITE_N)]
    print(target,SITE_N,'exposures')

if __name__=='__main__':
    args=list(map(Path,sys.argv[2:]))
    if sys.argv[1]=='chapters':chapters(*args)
    elif sys.argv[1]=='excerpt':excerpt(*args)
    elif sys.argv[1]=='splice':
        d,dst=args
        movie=d/'excerpt.mp4'
        excerpt(d,movie)
        sp.run([sys.executable,'scripts/reshoot.py',movie,'--first',str(SITE_FIRST),'--count',str(SITE_N),
            '--source','dist','--out',dst],check=True)
    else:raise ValueError(sys.argv)
