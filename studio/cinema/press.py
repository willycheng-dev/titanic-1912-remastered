"""Partition completed exposures into balanced, resumable print jobs. No audio."""
import sys,json,subprocess as sp,os,tarfile
from pathlib import Path
import plan,conform,develop
def partition():
 b=[[] for _ in range(19)];load=[0]*len(b)
 for s in sorted(plan.all_cuts(),key=lambda s:-s.count*(1.1 if s.version=='tour' and s.night else 1)):
    i=load.index(min(load))
    b[i].append(s)
    load[i]+=s.count*(1.1 if s.version=='tour' and s.night else 1)
 return b
if __name__=='__main__':
 shots=partition()[int(sys.argv[1])]
 repo=os.environ['GITHUB_REPOSITORY']
 dest='cycles-print-1'
 work=Path('work').resolve()
 have=set(json.loads(sp.check_output(['gh','release','view',dest,'--json','assets','--jq','[.assets[].name]'])))
 for s in sorted(shots,key=lambda x:(x.version,x.count)):
    archive=Path(s.name+'.tar')
    if archive.name in have:continue
    sp.run([sys.executable,'-u',Path(__file__).with_name('develop.py'),'print',work,s.name,'--repo',repo],check=True)
    digest=conform.validated(work,s)
    assert digest
    for kind in conform.FORMATS:conform.make(work,s,kind,digest)
    items=[*work.glob('printed/'+s.name+'.*mp4'),*work.glob('printed/proof/'+s.name+'*'),*work.glob('tiers/*/'+s.name+'.*')]
    assert all(f.suffix in ('.json','.source','.mp4','.jpg') for f in items)
    with tarfile.open(archive,'w') as ar:
        for f in items:ar.add(f,arcname=f.relative_to(work))
    for k in range(3):
        if sp.call(['gh','release','upload',dest,archive])==0:break
    else:raise RuntimeError(archive)
    archive.unlink()
