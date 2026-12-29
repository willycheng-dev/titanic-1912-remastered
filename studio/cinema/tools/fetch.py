import json,sys,urllib.request as u,os,concurrent.futures as c
tag,out=sys.argv[1:3];os.makedirs(out,exist_ok=True)
def j(x):return json.loads(u.urlopen('https://api.github.com/repos/willycheng-dev/titanic-1912-remastered/'+x,timeout=60).read())
a=[]
for r in('render-work','render-work-2'):
    try:rel=j('releases/tags/'+r)['id']
    except Exception:continue
    for p in range(1,11):
        q=j(f'releases/{rel}/assets?per_page=100&page={p}');a+=q
        if len(q)<100:break
a=[x for x in a if x['name'].startswith(tag+'-')and x['state']=='uploaded']
def g(x):
    f=out+'/'+x['name']
    if os.path.exists(f) and os.path.getsize(f)==x['size']:return 0
    open(f+'.part','wb').write(u.urlopen(x['browser_download_url'],timeout=300).read());os.replace(f+'.part',f);return 1
print(len(a),'pieces, new',sum(c.ThreadPoolExecutor(6).map(g,a)),round(sum(x['size'] for x in a)/1e6),'MB')
