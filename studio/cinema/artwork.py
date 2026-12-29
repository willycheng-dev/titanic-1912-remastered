"""Produce the browser plates from verified cuts and two native Cycles portraits.

python studio/cinema/artwork.py PRINTED dist --covers COVERS
COVERS contains wide.png (2560x1440) and tall.png (1440x2560), see cover.py.
"""
import argparse
from bisect import bisect_left
from io import BytesIO
from pathlib import Path
import hashlib
import subprocess as sp
import cv2
import numpy as np
from PIL import Image, ImageOps, ImageFilter
import feature
import finish
import plan

def grade(f):
    plate=cv2.imread(str(f),cv2.IMREAD_UNCHANGED)
    if plate is None or plate.dtype!=np.uint16:raise RuntimeError(f)
    pic=np.ascontiguousarray(plate[:,:,:3])
    h,w=pic.shape[:2]
    if (w|h)&3:pic=cv2.copyMakeBorder(pic,0,-h%4,0,-w%4,cv2.BORDER_REFLECT_101)
    light,grey=finish.optics(pic)
    item=pic,grey,light
    printer=finish.Printer(plan.shots('tour')['s27'])
    shot=printer.print(item,item,item,0)
    return Image.fromarray(cv2.cvtColor(np.uint8(shot[:h,:w]>>8),cv2.COLOR_BGR2RGB))

def jpeg(im,folder,name,size,q=87,centering=(.5,.5),lift=1.):
    if im.width<size[0] or im.height<size[1]:raise ValueError(('Source too small',name,im.size))
    plate=ImageOps.fit(im.convert('RGB'),size,Image.Resampling.LANCZOS,centering=centering)
    if lift!=1.:
        curve=[round(255*(i/255)**(1/lift)) for i in range(256)]
        plate=plate.point(curve*3)
    if size[0]<=1200:
        plate=plate.filter(ImageFilter.UnsharpMask(radius=.75,percent=40,threshold=3))
    path=folder/name
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_suffix('.tmp')
    plate.save(temp,'JPEG',quality=q,progressive=True,optimize=True,subsampling=0 if q>=90 else 2)
    temp.replace(path)
    print(name,size,path.stat().st_size,flush=True)

def covers(src,folder):
    wide=grade(src/'wide.png')
    tall=grade(src/'tall.png')
    jpeg(wide,folder,'cover.jpg',(2560,1440),88)
    jpeg(tall,folder,'vertical.jpg',(1440,2560),88)
    # The wait-for-play poster occupies the full screen: keep the subject
    # centred even when the home-page text is no longer visible.
    jpeg(tall,folder,'films/promo.jpg',(1080,1920),90)

def nearby(root,key):
    return Image.open(root/'proof'/('tour-'+key+'-still.jpg'))

def plates(src,folder):
    # Unlettered prints retain the physical frame's own ship, water and light.
    jpeg(nearby(src,'s27'),folder,'films/tour.jpg',(1920,1080),90)
    jpeg(nearby(src,'s28'),folder,'films/share.jpg',(1200,630),92)
    for s in plan.timeline('tour'):
        im=nearby(src,s.key)
        if s.night:
            jpeg(im,folder,'films/'+s.key+'.jpg',(720,405),87,lift=1.15)
        else:
            jpeg(im,folder,'stills/%02d.jpg'%s.world,(960,540),87)
    # The 168s cut splits two cameras into two chapters each. Extract the
    # actual matching 24 Hz pictures, never the same image for both buttons.
    ranges=feature.boundaries()
    views=((1,.53),(3,.54),(5,.47),(9,.54),(14,.48),(17,.61),(18,.68),
           (21,.75),(22,.5),(23,.23),(23,.74),(24,.64),(25,.20),(25,.59),(26,.63))
    for j,(shot,r) in enumerate(views):
        s=plan.shots('tour')['n%02d'%shot]
        sel=sorted(feature.site_index(s))
        index=round((len(sel)-1)*r)
        clock=feature.SITE_FIRST+bisect_left(feature.selected,feature.shot_head(s)+sel[index])
        if not ranges[j]<=clock<ranges[j+1]:raise ValueError((s,j,index,clock))
        clip=src/(s.name+'.excerpt.mp4')
        frame=sp.check_output(['ffmpeg','-nostdin','-v','error','-threads','2','-i',clip,
            '-vf',r'select=eq(n\,%d)'%index+',scale=in_color_matrix=bt709:in_range=tv:out_range=full,format=rgb24',
            '-frames:v','1','-f','image2pipe','-vcodec','png','-'])
        jpeg(Image.open(BytesIO(frame)),folder,'stills/%02d.jpg'%(29+j),(960,408),87,lift=1.15)
    assert len({hashlib.sha256((folder/('stills/%02d.jpg'%i)).read_bytes()).digest() for i in range(44)})==44

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('prints',type=Path)
    cli.add_argument('out',type=Path)
    cli.add_argument('--covers',type=Path)
    cli.add_argument('--covers-only',action='store_true')
    args=cli.parse_args()
    if args.covers:covers(args.covers,args.out)
    if not args.covers_only:plates(args.prints,args.out)
