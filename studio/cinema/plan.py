"""Frame-accurate edit decision list shared by Cycles, post, audio and the site.

Examples: python studio/cinema/plan.py show
          python studio/cinema/plan.py cues src/tour.json
One picture = 800 audio samples. Neither vertical frames nor missing images
are inferred from another camera's footage.
"""
from dataclasses import dataclass
from pathlib import Path
import sys, json
import film, sink

FPS=60
SIZE={'tour':(2560,1440),'promo':(1440,2560)}
# Corresponding live vantage points. Every night cut remains selectable in the
# full film, even where several angles illustrate one live stage.
GROUPS=(1,3,5,9,14,17,18,19,20,21,22,23,24,25,26)
LABELS=[
 ('冰海之夜','Night on the Atlantic'),('船橋瞭望','On the bridge'),
 ('右舷撞擊','Starboard impact'),('冰與鋼','Ice and steel'),
 ('水線下的裂縫','Seams giving way'),('前井甲板','Forward well deck'),
 ('六號鍋爐房','Boiler room No. 6'),('受損的船殼','The damaged hull'),
 ('船艏下沉','Down by the bow'),('水密艙壁','Watertight bulkheads'),
 ('船艏沒入海中','The forecastle floods'),('海水湧上船橋','Over the bridge'),
 ('煙囪傾倒','The first funnel falls'),('螺旋槳出水','Propellers clear the sea'),
 ('傾斜的甲板','The sloping deck'),('熄燈之前','The last lights'),
 ('甲板斷裂','The deck parts'),('裂至龍骨','Fracture to the keel'),
 ('船尾落回海面','The stern falls back'),('斷口進水','Flooding at the break'),
 ('船尾直立','The final rise'),('沒入海中','Below the surface'),
 ('船艏俯衝','Bow in free fall'),('船尾內爆','The stern implodes'),
 ('龍骨觸底','Bow impact'),('北大西洋海床','On the seabed')]
@dataclass(frozen=True)
class Cut:
    version:str
    key:str
    world:int
    first:int
    count:int
    night:int=0
    @property
    def start(self):return self.first/FPS
    @property
    def end(self):return (self.first+self.count)/FPS
    @property
    def name(self):return f'{self.version}-{self.key}'
    @property
    def group(self):
        return 'night' if self.night else ('sun' if self.world in film.OUT else 'rooms')
    def filename(self,part=''):return f'{self.name}{part}.mp4'

def timeline(version):
    assert version in SIZE
    cursor=0
    for shot in film.shots(version):
        if shot[1]>28:continue
        n=film.frames(shot)
        yield Cut(version,shot[0],shot[1],cursor,n)
        cursor+=n
    for shot in sink.list_shots(version):
        n=sink.frames(shot)
        ident=int(shot[0])
        scene=29+max(j for j,x in enumerate(GROUPS) if ident>=x)
        yield Cut(version,'n'+shot[0],scene,cursor,n,ident)
        cursor+=n
    assert cursor=={'tour':12229,'promo':4800}[version],cursor

def all_cuts():return [s for version in SIZE for s in timeline(version)]
def shots(version):return {s.key:s for s in timeline(version)}
def markers():
    return [[s.world,round(s.start,6),*([s.key,*LABELS[s.night-1]] if s.night else [])] for s in timeline('tour')]

def cues(version):
    cuts=shots(version)
    def point(shot,physical):
        s=next(q for q in sink.list_shots(version) if q[0]==shot)
        c=cuts['n'+shot]
        a,b=s[3]
        return (c.first+round((c.count-1)*max(0,min(1,(physical-a)/(b-a)))))/FPS
    return {'impact':point('03',0.),'rivet':point('05',3.1),'breach':point('07',.93),
            'stack':point('13',55.5),'blackout':point('16',62.18),'break':point('17',62.8),
            'keel':point('18',64.6),'splash':point('19',66.69),'plunge':point('22',90.9),
            'pressure':point('24',4.6),'land':point('25',3.15),'last':point('26',2.87)}

if __name__=='__main__':
    if len(sys.argv)==1 or sys.argv[1]=='show':
        for version in SIZE:
            c=list(timeline(version))
            print(version,len(c),sum(s.count for s in c),c[-1].end,cues(version))
    elif sys.argv[1]=='cues':
        Path(sys.argv[2]).write_text(json.dumps(markers(),ensure_ascii=False,indent=1)+'\n')
    elif sys.argv[1]=='keys':
        print(' '.join(s.name for s in all_cuts()))
