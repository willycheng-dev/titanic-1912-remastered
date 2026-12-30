"""Reassemble the exact two public MP4 masters from the verified video packets.
Each patch contains only the public score, MP4 headers and packet offsets.
The absolute SHA-256 of the complete master is checked before publication.
"""
import os,sys,struct,subprocess as sp,hashlib,tarfile,json
from pathlib import Path
v=sys.argv[1]
assert v in ('promo','tour')
spec=json.loads(Path(v+'.json').read_text())
def hash(data):return hashlib.sha256(data).hexdigest()
path=Path(spec['path'])
with open(v+'.mux','rb') as src,path.open('wb') as out:
 for key,archive,film,count in spec['parts']:
    z=Path(key+'.tar')
    url='https://github.com/willycheng-dev/titanic-1912-remastered/releases/download/cycles-print-1/'+z.name
    sp.run(['curl','-fsSL','--retry','5','--retry-all-errors','-o',z,url],check=True)
    assert hash(z.read_bytes())==archive,key
    with tarfile.open(z) as t:picture=t.extractfile('printed/'+key+'.mp4').read()
    assert hash(picture)==film,key
    for _ in range(count):
        gap,offset,size=struct.unpack('>III',src.read(12))
        out.write(src.read(gap));out.write(picture[offset:offset+size])
    z.unlink()
    print(key,count,flush=True)
 out.write(src.read())
with path.open('rb') as f:actual=hashlib.file_digest(f,'sha256').hexdigest()
assert actual==spec['digest'],actual
print('Verified public master',path,path.stat().st_size,actual)
