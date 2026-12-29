import sys,time,glob,numpy as np,cv2
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))));import finish as X
f=sys.argv[1];film=f.split('-')[1];shot=f.split('-')[2];w,h=X.SIZE[film]
raw=[a.copy() for a in X.reader([f],w,h)][:16];t=time.time();st=[(a*65535).astype(np.uint16) for a in X.steady([f],w,h)][:16];dt=(time.time()-t)/len(st)
fl=cv2.DISOpticalFlow_create(1);gx,gy=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32))
def m(s):
    r=[]
    for a,b in zip(s[4:8],s[5:9]):
        q=cv2.resize(fl.calc(X.small(a),X.small(b),None),(w,h))*2;c=cv2.remap(b,gx+q[...,0],gy+q[...,1],1);r.append(np.abs(c.astype(float)-a).mean()/257)
    return np.mean(r)
print(shot,'flicker',round(m(raw),2),'->',round(m(st),2),'of 255;',round(dt,2),'s/frame')
L=X.look(film,shot);g=X.grade(st[8].astype(np.float32)/65535,L,X.vignette(w,h,L['edge']),np.random.default_rng(1))
cv2.imwrite(f'fin/{shot}.png',(np.clip(g,0,1)*255).astype(np.uint8))
y,x=h*4//9,w//3;cv2.imwrite(f'fin/{shot}c.png',np.vstack([np.hstack([(s[k][y:y+260,x:x+300]>>8).astype(np.uint8) for k in(7,8,9)]) for s in(raw,st)]))
