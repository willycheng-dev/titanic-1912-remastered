import subprocess,sys,numpy as np
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))));import film as F
v,film,w,h=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
b=subprocess.check_output(['ffmpeg','-v','error','-i',v,'-vf',f'scale={w}:{h},format=gray','-f','rawvideo','-']);a=np.frombuffer(b,np.uint8).reshape(-1,h,w).astype(np.int16)
d=np.abs(np.diff(a,axis=0)).mean((1,2));cuts=set();t=0
for s in F.shots(film):cuts.add(t);t+=F.frames(s)
cuts.add(t)
import statistics
for i in range(3,len(d)-3):
    m=np.median(np.r_[d[i-3:i],d[i+1:i+4]])
    if (d[i]>2.2*m+.5) and i+1 not in cuts:print('jump',i+1,round((i+1)/60,2),round(d[i],2),round(m,2))
    if d[i]<.25*m and m>.4:print('stall',i+1,round(d[i],3),round(m,2))
print(len(a),'frames,',len(cuts),'cuts')
