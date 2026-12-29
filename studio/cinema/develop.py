"""Process completed *shots* from verified silent release segments, in any order.

  python studio/cinema/develop.py status WORK
  FONTS=fonts python studio/cinema/develop.py print WORK [promo-b1 tour-s07 ...]
  python studio/cinema/develop.py review WORK tour  (or promo)

This command is restartable. Existing output is reused only when the exact
input files with matching checksums and recipe have been verified.
"""
import argparse
from collections import defaultdict
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import time
import batch
import plan

BASE=Path(__file__).resolve().parent
def config():
    specs={}
    for path in sorted((BASE/'dispatches').glob('*.json')):
        batch.CONFIG=json.loads(path.read_text())
        tag=batch.TAG=batch.CONFIG['tag']
        assert re.fullmatch(r'cycles-native-[-a-z0-9]+',tag)
        for part in batch.chunks():
            key=part[0]+'-'+part[1]
            name=batch.filename(part)
            if name in specs:raise ValueError(name)
            specs[name]=(key,tag,part[2],part[3])
    return specs

def remote(repo,tag):
    body=sp.check_output(['gh','api','repos/'+repo+'/releases/tags/'+tag])
    release=json.loads(body)
    items=release['assets']
    if len(items)>=30:
        body=sp.check_output(['gh','api','repos/'+repo+'/releases/'+str(release['id'])+'/assets?per_page=100','--paginate','--jq','.[]'])
        items=[json.loads(q) for q in body.splitlines() if q.strip()]
    return {x['name']:dict(url=x['browser_download_url'],size=x['size'],digest=x['digest'],
        stamp=x['created_at']) for x in items if x['state']=='uploaded' and x['size']>0}

def available(specs,repo,work,offline=False):
    found={}
    for tag in sorted(set(item[1] for item in specs.values())):
        p=work/(tag+'.json')
        expected={k for k,v in specs.items() if v[1]==tag}
        known=json.loads(p.read_text()) if p.exists() else {}
        if not offline and not expected.issubset(known):
            try:
                fresh=remote(repo,tag)
            except sp.CalledProcessError:
                print('Not accessible yet:',tag,file=sys.stderr)
            else:
                known=fresh
                p.with_suffix('.part').write_text(json.dumps(known,indent=1))
                p.with_suffix('.part').replace(p)
        for n in expected.intersection(known):
            f=known[n]
            if not f['url'].endswith('/'+tag+'/'+n):raise ValueError(n)
            if not re.fullmatch('sha256:[a-f0-9]{64}',f['digest']):raise ValueError(f)
            found[n]=f
    return found

def sha(f):
    with f.open('rb') as stream:return 'sha256:'+hashlib.file_digest(stream,'sha256').hexdigest()

def transfer(folder,name,file,repo):
    dest=folder/name
    def ok(path):
        return path.exists() and path.stat().st_size==file['size'] and sha(path)==file['digest']
    if ok(dest):return
    if not file['url'].startswith('https://github.com/'+repo+'/releases/download/'):raise RuntimeError('URL')
    temp=dest.with_suffix('.part')
    sp.run(['curl','--proto','=https','--retry','4','--retry-all-errors','--connect-timeout','18',
            '--max-time','260','-fsSL',file['url'],'-o',temp],check=True)
    if not ok(temp):
        temp.unlink(missing_ok=True)
        raise ValueError('Checksum mismatch: '+name)
    temp.replace(dest)

def recipe():
    return {f:sha(BASE/f) for f in ('finish.py','grade.cpp','titles.py','names.json','feature.py')}

def state(work,s,proof):
    done=work/'printed'/s.filename()
    stamp=work/'printed'/'proof'/(s.name+'.source')
    if stamp.exists() and done.exists():
        pair=json.loads(stamp.read_text())
        return pair['inputs']==proof and sha(done)==pair['sha']
    return False

def produce(work,s,files,proof,repo,keep):
    import finish
    src=work/'negatives'
    out=work/'printed'
    dst=out/'proof'/(s.name+'.source')
    src.mkdir(exist_ok=True)
    for n,f in files.items():transfer(src,n,f,repo)
    paths=finish.segments(src,s)
    assert {p.name for p in paths}==files.keys()
    print('Printing',s.name,len(paths),'verified negatives',flush=True)
    finish.print_shot(s,paths,out)
    dst.write_text(json.dumps(dict(inputs=proof,sha=sha(out/s.filename())),indent=1))
    if not keep:
        for p in paths:p.unlink()

def review(work,version):
    rows=[]
    for s in plan.timeline(version):
        proof=work/'printed'/'proof'/(s.name+'.json')
        if not proof.exists():continue
        data=json.loads(proof.read_text())
        assert data['native']==s.count and not data['errors']
        rows.append([s.name,s.count,data['jumps'],data['flutter']])
    for name,n,j,f in rows:
        print(name,n,'motion',j if j else '-', 'exposure',f if f else '-')
    print(len(rows),'shots,',sum(x[1] for x in rows),'frames')

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('task',choices=('status','print','review'))
    cli.add_argument('work',type=Path)
    cli.add_argument('filter',nargs='*')
    cli.add_argument('--keep',action='store_true')
    cli.add_argument('--offline',action='store_true')
    cli.add_argument('--repo',default='willycheng-dev/titanic-1912-remastered')
    args=cli.parse_args()
    work=args.work.resolve()
    work.mkdir(parents=True,exist_ok=True)
    if args.task=='review':return review(work,args.filter[0])
    if not re.fullmatch(r'[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+',args.repo):raise ValueError(args.repo)
    specs=config()
    av=available(specs,args.repo,work,args.offline)
    ready=[]
    done=[]
    progress=defaultdict(lambda:[0,0,0,0])
    digest=recipe()
    for s in plan.all_cuts():
        names=[n for n,t in specs.items() if t[0]==s.name]
        if not names:continue
        c=sum(specs[n][3]-specs[n][2]+1 for n in names)
        assert c==s.count,(s,c)
        assets={n:av[n] for n in names if n in av}
        row=progress[s.group]
        row[0]+=sum(specs[n][3]-specs[n][2]+1 for n in assets)
        row[1]+=c
        row[2]+=len(assets)
        row[3]+=len(names)
        if len(assets)==len(names):
            proof=dict(recipe=digest,assets={n:a['digest'] for n,a in assets.items()})
            if state(work,s,proof):done.append(s)
            elif not args.filter or s.name in args.filter:ready.append((s,assets,proof))
    print(datetime.now(timezone.utc).isoformat(timespec='minutes'),flush=True)
    for tag,(n,c,a,l) in progress.items():print(tag,f'{n}/{c} frames ({100*n/c:.2f}%) • {a}/{l} pieces')
    print('Verified',sum(s.count for s in done),'frames in',len(done),'shots. Ready:',*[q[0].name for q in ready],flush=True)
    if args.task=='print':
        for s,files,proof in sorted(ready,key=lambda r:r[0].count):
            produce(work,s,files,proof,args.repo,args.keep)
if __name__=='__main__':main()
