"""Letterpress-style type composed on live pictures, never a freeze frame."""
import functools, json, os
from pathlib import Path
import cv2, numpy as np
from PIL import Image,ImageFont,ImageDraw
import plan

HOME=Path(__file__).resolve().parent
NAMES=json.loads((HOME/'names.json').read_text())
NIGHT=[
 ('23:40','14 APRIL 1912'),('船橋','BRIDGE'),('右舷船艏','STARBOARD BOW'),
 ('冰與鋼','ICE AND STEEL'),('水線之下','BELOW THE WATERLINE'),('前井甲板','FORWARD WELL DECK'),
 ('六號鍋爐房','BOILER ROOM No. 6'),('前六個艙室進水','SIX COMPARTMENTS FLOODED'),
 ('午夜','15 APRIL 1912'),('海水漫過水密艙壁','OVERTOPPING THE BULKHEADS'),
 ('01:30','15 APRIL 1912'),('02:15','15 APRIL 1912'),('第一煙囪倒下','THE FIRST FUNNEL FALLS'),
 ('螺旋槳離開海面','PROPELLERS CLEAR OF THE SEA'),('船尾','THE AFTER DECK'),
 ('02:17','15 APRIL 1912'),('甲板斷開','BETWEEN FUNNELS III AND IV'),('裂至龍骨','THE KEEL PARTS'),
 ('船尾落回海面','THE STERN FALLS BACK'),('海水湧入斷口','THE OPEN STERN'),
 ('最後的仰角','THE FINAL RISE'),('02:20','15 APRIL 1912'),
 ('船艏俯衝','THE BOW DESCENDS'),('船尾內爆','THE STERN IMPLODES'),
 ('海面下 3,800 公尺','THE ABYSSAL PLAIN'),('北大西洋海床','NORTH ATLANTIC')]
PROMO={
 'a0': ('TITANIC','一 九 一 二'),
 'b1': ('頭等大樓梯','GRAND STAIRCASE'),
 'c0': ('最後的日落','14 APRIL 1912'),
 'n01':('23:40','NORTH ATLANTIC'),
 'n16':('02:17','15 APRIL 1912'),
 'n22':('02:20','15 APRIL 1912'),
 'n25':('海面下 3,800 公尺','NORTH ATLANTIC')
}
WHITE=(255,250,237,255)
GOLD=(236,203,150,255)

@functools.lru_cache(maxsize=48)
def font(face,size,weight):
    root=Path(os.environ.get('FONTS',HOME/'fonts'))
    f=ImageFont.truetype(str(root/(face+'.ttf')),size)
    f.set_variation_by_axes([weight])
    return f

def letters(draw,x,y,text,face,px,weight,spacing,colour,center=False):
    f=font(face,px,weight)
    widths=[f.getlength(c) for c in text]
    width=sum(widths)+spacing*(len(text)-1)
    if center:x-=width*.5
    assert x>0 and x+width<draw._image.width,(text,x,width)
    for c,w in zip(text,widths):
        draw.text((round(x),y),c,font=f,fill=colour,anchor='ls',stroke_width=0)
        x+=w+spacing

def opacity(x):
    u=max(0,min(x,1))
    return u*u*(3.-2.*u)

class Title:
    def __init__(self,shot):
        self.shot=shot
        self.on=False
        tall=shot.version=='promo'
        if tall and shot.key not in PROMO:return
        if not tall and shot.night in (2,4,6,12,13,15,18,20,21):return
        self.on=True
        title=shot.key in ('s00','a0')
        if tall:zh,en=PROMO[shot.key]
        elif title:zh,en='TITANIC','一 九 一 二    ·    北 大 西 洋'
        elif shot.night:zh,en=NIGHT[shot.night-1]
        else:zh,en=NAMES[shot.world]
        w,h=plan.SIZE[shot.version]
        width=w if tall or title else 1160
        height=402 if title else 282
        x=0
        y=(round(h*.715)-height//2) if tall else (h-height-58)
        if tall and title:y=round(h*.68)-height//2
        if title and not tall:
            width=1260
            y=h-height-94
        self.rect=np.s_[y:y+height,x:x+width]
        img=Image.new('RGBA',(width,height))
        d=ImageDraw.Draw(img)
        if title:
            cx=w//2 if tall else 540
            letters(d,cx,213,'TITANIC','cinzel',141 if tall else 130,500,23 if tall else 28,WHITE,True)
            d.line((cx-126,249,cx-18,249),GOLD,2)
            d.line((cx+18,249,cx+126,249),GOLD,2)
            d.polygon(((cx,243),(cx+6,249),(cx,255),(cx-6,249)),GOLD)
            letters(d,cx,313,en,'tc',40 if tall else 31,600,6,GOLD,True)
        elif tall:
            cx=w//2
            letters(d,cx,146,zh,'tc' if ':' not in zh else 'cinzel',72 if ':' not in zh else 100,580,7,WHITE,True)
            letters(d,cx,215,en,'cinzel',34,600,6,GOLD,True)
        else:
            d.line((116,116,116,217),GOLD,3)
            letters(d,148,169,zh,'tc' if ':' not in zh else 'cinzel',50 if ':' not in zh else 64,540,6,WHITE)
            letters(d,148,217,en.upper(),'cinzel',22,600,4,GOLD)
        rgba=np.asarray(img)
        alpha=rgba[:,:,3].astype('f4')/255
        shadow=cv2.GaussianBlur(alpha,(0,0),3.3)*1.4
        mask=cv2.resize(alpha,(width//4,height//4),interpolation=cv2.INTER_AREA)
        shadow+=cv2.resize(cv2.GaussianBlur(mask,(0,0),8)*2.1,(width,height),interpolation=cv2.INTER_CUBIC)
        self.opacity=np.clip(alpha+(1.-alpha)*np.clip(shadow,.0,.77),0,1)[:,:,None]
        self.colour=rgba[:,:,2::-1].astype('f4')*(257.*alpha[:,:,None])
        self.start=.47 if title else (.14 if tall else .20)
        self.end=min(shot.count/60.-.065,4.5 if title else 3.4)
        self.in_time=.65 if title else .245
        self.out_time=.39 if title else .238
    def apply(self,pic,frame):
        if not self.on:return
        t=frame/60
        q=opacity((t-self.start)/self.in_time)*opacity((self.end-t)/self.out_time)
        if q<=0:return
        patch=pic[self.rect]
        patch[:]=np.clip(patch*(1.-self.opacity*q)+self.colour*q,0,65535).astype('u2')
