# Fetches the CC0 surface scans and sky from Poly Haven: python get.py <work folder>
import json,urllib.request as u,concurrent.futures as c,sys,os
H={'User-Agent':'curl/8'}
def get(url): return u.urlopen(u.Request(url,headers=H),timeout=60).read()
def one(a):
    n,maps,res=a
    try:
        f=json.loads(get('https://api.polyhaven.com/files/'+n)); out=[]
        for m in maps:
            if m=='hdri': url=f['hdri'][res]['hdr']['url']
            else: url=f[m][res]['jpg']['url']
            p=f'{n}_{m}_{res}.'+url.rsplit('.',1)[1]
            if not os.path.exists(p): open(p,'wb').write(get(url))
            out.append(p)
        return out
    except Exception as e: return n,repr(e)
os.makedirs(sys.argv[1]+'/tex',exist_ok=True); os.chdir(sys.argv[1]+'/tex')
jobs=[['oak_veneer_01',['Diffuse','Rough'],'4k'],['kloofendal_overcast_puresky',['hdri'],'1k']]
for r in c.ThreadPoolExecutor(6).map(one,jobs): print(r)
