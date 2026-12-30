"""Mix a local recording and effects in the frame clock at 48 kHz.

Public builds accept only the repository's score. The separate local path takes
a recording that the viewer already has, and refuses to write into the repo.
No note generation, stretching, uploads, or network access.
"""
from pathlib import Path
import sys, json, subprocess as sp, argparse
import numpy as np
import plan
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
R=48000
TEMPLATE=json.loads((ROOT/'src/music-map.json').read_text())
PUBLIC=ROOT/'dist/score.m4a'
def read(src):
    data=sp.check_output(['ffmpeg','-v','error','-nostdin','-i',str(src),'-map','0:a:0','-ar',str(R),'-ac','2','-f','f32le','-'])
    return np.frombuffer(data,'<f4').reshape(-1,2)

def music(source,rows,n):
    """Sound edit list: film in, source in, length. Adjacent overlaps are
    equal-power splices. There is no change of tempo or pitch."""
    out=np.zeros((n,2),'f4')
    for j,(where,frm,duration) in enumerate(rows):
        at=round(where*R);f=round(frm*R);count=round(duration*R)
        fade=round((sum(rows[j-1][::2])-where)*R) if j else 0
        if not 0<=fade<count or at+count>n+1:raise ValueError('invalid edit boundary')
        sec=source[f:f+count].copy()
        if len(sec)<count: raise ValueError('recording ends before last cue')
        if fade>0:
            a=np.linspace(0,np.pi*.5,fade,dtype='f4')[:,None]
            out[at:at+fade]*=np.cos(a)
            sec[:fade]*=np.sin(a)
        out[at:at+len(sec)]+=sec
    fade=int(.55*R)
    out[:fade]*=np.sin(np.linspace(0,np.pi/2,fade))[:,None]
    out[-fade:]*=np.cos(np.linspace(0,np.pi/2,fade))[:,None]
    return out

def score(version,raw,n,private):
    end=n/R
    if private:
        if abs(len(raw)/R-TEMPLATE['sourceSeconds'])>.045:raise ValueError('Unexpected source length')
        rows=TEMPLATE[version]
    elif version=='tour':
        rows=[[0,0,50.5],[48.5,1.5,58.5],[105.3,57.,80.5],[184.45,168-(end-184.45),end-184.45]]
    else:
        rows=[[0,8.,39.8],[38.,95.4,34.3],[70.1,158.1,9.9]]
    return music(raw,rows,n)

def add(at, a):
    if a.ndim == 1: a = np.column_stack([a, a])
    i = int(at * R); j = max(0, -i); i = max(0, i); n = min(len(a) - j, N - i)
    if n > 0: mix[i:i + n] += a[j:j + n]
def band(n, lo, hi, tilt=0.):
    f = np.fft.rfftfreq(n, 1 / R); s = np.fft.rfft(rng.standard_normal(n)); w = 1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6) * np.maximum(f, 20) ** tilt; x = np.fft.irfft(s * w, n); return x / np.abs(x).max()
def smooth(x, a, b): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def boom(at, gain=.8, f0=78, f1=27, long=3.2):
    n = int(long * R); x = np.arange(n) / R; f = f1 + (f0 - f1) * np.exp(-x * 9); y = np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-x * 1.5); y = np.tanh(y * 1.8) + band(n, 30, 240) * np.exp(-x * 5) * .7 + band(n, 800, 5000) * np.exp(-x * 26) * .18; y[:60] *= np.linspace(0, 1, 60); add(at, y * gain)
def riser(end, long=3., gain=.3):
    n = int(long * R); u = np.arange(n) / n; f = 60 * 2 ** (u * 2.2); y = (np.sin(2 * np.pi * np.cumsum(f) / R) * .4 + band(n, 300, 6000, -.3) * u ** 1.5) * u ** 2.4; y[-400:] *= np.linspace(1, 0, 400); add(end - long, y * gain)
def bell(at, gain=.25):
    n = int(3.5 * R); x = np.arange(n) / R; y = sum(a * np.sin(2 * np.pi * f * x + p) * np.exp(-x * d) for f, a, d, p in [(523, .5, 1.1, 0), (1047, .8, 1.5, 1), (1246, .55, 2., 2), (1568, .5, 2.4, 3), (2093, .35, 3.4, 1), (2890, .2, 5., 0), (4200, .1, 9, 2)]); y[:30] *= np.linspace(0, 1, 30); add(at, y * gain)
def groan(at, long=3., gain=.3, base=62):
    n = int(long * R); x = np.arange(n) / R; w = np.cumsum(rng.standard_normal(n // 2400 + 3)); w = np.interp(np.arange(n), np.arange(len(w)) * 2400, w) * .05; f = base * 2 ** (w - .35 * x / long); p = 2 * np.pi * np.cumsum(f) / R; y = np.sin(p + 2.8 * np.sin(p * 1.414 + .7)) + .6 * np.sin(p * 2.76 + 1.7 * np.sin(p * .503)) + band(n, 180, 900) * .4; add(at, y * np.sin(np.pi * x / long) ** .8 * gain * .5)
def crack(at, gain=.6):
    n = int(1.6 * R); x = np.arange(n) / R; y = band(n, 60, 7000, -.45) * np.exp(-x * 6); 
    for k in range(9): j = int(rng.uniform(0, .7) * R); y[j:] += band(n - j, 200, 6000, -.3) * np.exp(-x[:n - j] * 30) * rng.uniform(.3, .8)
    add(at, y * gain)
def bed(a, b, lo, hi, gain, swell=.13, tilt=-.5, edge=1.2):
    n = int((b - a) * R); x = np.arange(n) / R; e = smooth(x, 0, edge) * smooth((b - a) - x, 0, edge); L, Q = band(n, lo, hi, tilt), band(n, lo, hi, tilt); m = .65 + .35 * np.sin(2 * np.pi * swell * x + rng.uniform(0, 6)); add(a, np.column_stack([L, Q]) * (e * m * gain)[:, None])

def effects(version,n):
    global N, mix, rng
    N=n
    mix=np.zeros((N,2),'f4')
    rng=np.random.default_rng(1912)
    t=plan.cues(version)
    cuts=plan.shots(version)
    first=cuts['s05' if version=='tour' else 'b0'].start
    dusk=cuts['s27' if version=='tour' else 'c0'].start
    night=cuts['n01'].start
    # Environments are stereo, with short transitions when going below decks.
    bed(0,first+.34,93,3850,.046,.12,-.56,.6)
    bed(first,dusk,74,760,.014,.16,-.41,1.6)
    bed(dusk,t['impact']+1.4,110,4500,.048,.105,-.46,.66)
    for d in (-1.94,-1.45,-.93):bell(t['impact']+d,.036)
    boom(t['impact'],.154,94,28,2.42)
    crack(t['impact']+.12,.095)
    groan(t['impact']+.22,3.1,.089,66)
    bed(t['impact']+.1,t['rivet']+.04,240,5200,.064,.24,-.45,.55)
    for s in (0,.21,.73):crack(t['rivet']+s,.034)
    bed(t['breach']-.2,cuts['n07'].end+.25,190,4100,.096,.18,-.32,.29)
    boom(t['breach'],.064,79,31,1.1)
    groan(cuts['n09'].start,2.6,.048,50)
    bed(cuts['n09'].start,t['plunge'],33,1920,.043,.14,-.4,.9)
    boom(t['stack'],.117,76,24,2.25)
    groan(t['blackout']-2.2,3.42,.116,52)
    crack(t['break']-.28,.135)
    boom(t['break'],.195,88,26,3.0)
    groan(t['break'],2.8,.142,63)
    crack(t['keel']-.14,.177)
    boom(t['keel'],.17,73,22,2.8)
    boom(t['splash'],.128,71,26,3.1)
    bed(t['splash']-.2,t['splash']+2.38,90,3600,.119,.33,-.39,.22)
    bed(t['plunge']-.66,n/R,35,392,.047,.19,-.36,.69)
    boom(t['plunge'],.061,68,28,1.4)
    groan(t['pressure']-.52,1.48,.082,56)
    boom(t['pressure'],.113,66,26,1.9)
    boom(t['land'],.132,69,25,2.3)
    boom(t['last'],.106,53,23,2.6)
    # No hard cut to silence; leave room for the closing notes.
    tail=round(.95*R)
    mix[-tail:]*=np.cos(np.linspace(0,np.pi/2,tail))[:,None]
    return mix

def render(version,out,local=None,fx_only=False):
    private=local is not None
    if private and (Path(out).resolve().is_relative_to(ROOT) or Path(local).resolve().is_relative_to(ROOT)):
        raise ValueError('The local recording and its result must be outside the repository')
    src=Path(local or PUBLIC)
    if not src.is_file(): raise FileNotFoundError(src)
    n=sum(c.count for c in plan.timeline(version))*800
    music_bus=score(version,read(src),n,private)
    fx=effects(version,n)
    # Preserve the recording's original transients. The reference integrated
    # levels were measured on both two-channel recordings.
    rms=lambda a:float(10*np.log10(np.mean(np.square(a),dtype=np.float64)+1e-12))
    fx*=min(1.,10**((rms(music_bus)-rms(fx)-13)/20))
    # A selected recording can decay to room tone before the last impact.
    # Ride only the foley bus under that tail, both offline and for the
    # effects-only playlist. The public score retains its independent mix.
    if private or fx_only:
        seconds_left=np.arange(6*R,0,-1,dtype=np.float32)/R
        gain_db=np.interp(seconds_left,[0,.8,1.6,2.3,3.6,4.5,5.2,6],
                          [-54,-45,-37,-31,-24,-16,-6,0])
        fx[-len(seconds_left):]*=np.power(10.,gain_db/20)[:,None]
    m=fx if fx_only else music_bus+fx
    print('samples',n,'length',n/R,'music rms',round(rms(music_bus),2),'fx rms',round(rms(fx),2),
          'private' if private else 'original score',flush=True)
    opts=['-c:a','pcm_s24le'] if str(out).endswith('.wav') else ['-c:a','aac','-b:a','288k','-movie_timescale','48000','-movflags','+faststart']
    # Float bus, look-ahead limiter with latency compensation, no pumping AGC.
    sp.run(['ffmpeg','-nostdin','-y','-v','error','-f','f32le','-ar',str(R),'-ac','2','-i','-',
            '-af',f'volume=-0.65dB,alimiter=limit=0.84:attack=6:release=154:level=false:latency=true,apad,atrim=end_sample={n}',
            *opts,str(out)],input=m.astype('<f4',copy=False).tobytes(),check=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('version',choices=plan.SIZE)
    parser.add_argument('out',type=Path)
    src=parser.add_mutually_exclusive_group()
    src.add_argument('--local',type=Path)
    src.add_argument('--fx-only',action='store_true')
    args=parser.parse_args()
    render(args.version,args.out,args.local,args.fx_only)
