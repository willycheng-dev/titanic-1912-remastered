"""Sparse fluid samples to 3-D density, evaluated against Cycles camera depth.
For speed on CPU, an independent world-space volume renderer marches each full
resolution camera ray before the view transform. See volume.cpp.
"""
import bpy
import numpy as np
# voxel metres, kernel multiplier, extinction/m, diffuse colour, sky radiance,
# single-scattering fraction, phase anisotropy
RECIPES={
 'spray': (.142,4.1,.33,(.61,.75,.91),.043,.189,.3),
 'crown': (.086,2.58,.263,(.61,.76,.91),.054,.206,.28),
 'roil': (.147,1.49,.31,(.53,.71,.89),.021,.142,.22),
 'spume': (.194,1.24,.038,(.57,.66,.85),.027,.099,.21),
 'shards': (.077, 3.2, .36, (.58,.78,.91), .090, .22, .34),
 'mist': (.28,.91,.084,(.48,.62,.76),.028,.087,.26),
 'spindrift': (.146,.70,.108, (.61,.74,.87), .050,.15,.18),
 'fog': (.089,.67,.161,(.49,.68,.74),.093,.16,.14),
 'steam': (.50,1.2,.082,(.48,.56,.65),.026,.16,.3),
 'mud': (.317,1.09,.072,(.128,.224,.263),.039,.142,.32),
 'air': (.33,4.6,.11,(.2,.42,.57),.052,.073,.12),
 'bubbles': (.128,5.4,.24,(.46,.74,.84),.157,.11,.14),
 'froth': (.047,1.1,1.75,(.74,.81,.84),.17,.26,.25),
 'jets': (.042,6.3,.26,(.63,.79,.87), .12,.15,.18),
 'whitewater': (.081,1.,1.32,(.775,.86,.96),.83,.71,.15),
 'soot': (.53,.91,.018,(.18,.184,.189),.77,.16,.1),
 'smoke': (.73,1.,.055,(.23,.27,.32),.052,.12,.23),
}
import ctypes, hashlib, os, subprocess, tempfile
from pathlib import Path
from time import monotonic

def engine():
    src=Path(__file__).with_name('volume.cpp')
    key=hashlib.sha256(src.read_bytes()).hexdigest()[:12]
    path=Path(tempfile.gettempdir())/('titanic-fog-'+key+'.so')
    if not path.exists():
        tmp=str(path)+'.'+str(os.getpid())
        subprocess.run(['g++','-std=c++17','-O3','-ffast-math','-march=native','-fPIC','-shared','-fopenmp',str(src),'-o',tmp],check=True)
        os.replace(tmp,path)
    global glow
    lib=ctypes.CDLL(str(path))
    fx=lib.mist
    i=ctypes.c_int
    arr=np.ctypeslib.ndpointer(dtype='f4',flags='C_CONTIGUOUS')
    fx.argtypes=[i,i,arr,arr,arr,arr,arr,ctypes.c_float,i,i,i,i,arr]
    fx.restype=i
    glow=lib.oceanLight
    glow.argtypes=[i,i,arr,arr,arr,i,arr]
    glow.restype=None
    return fx

class Cloud:
    def __init__(self,name):
        self.name=name
        self.voxel,self.scale,*settings=RECIPES[name]
        k,col,sky,scatter,phase=settings
        self.coeff=np.asarray([k,*col,sky,scatter,phase,0.,
            {'mud':3.35,'soot':2.32,'smoke':2.15,'mist':2.22,'roil':1.44,'spume':2.39,'fog':1.7,'jets':.48,'crown':1.39,'spray':.91}.get(name,1.1)],'f4')
        self.data=None
        fields.append(self)
    def put(self,p,r):
        self.data=None
        p=np.asarray(p,dtype='f4')
        if not len(p):return
        r=np.asarray(r,dtype='f4')*self.scale
        live=(np.max(np.abs(p+900),axis=1)>.05)&(r>self.voxel*.22)
        if self.name in ('spray','shards','crown'):live &= (p[:,2]>-.12)
        if not live.any():return
        xyz=p[live]
        radius=np.minimum(r[live],self.voxel*14)
        self.data=np.ascontiguousarray(np.column_stack((xyz,radius)),dtype='f4')
    def march(self,cam,z,rgb):
        P=self.data[:,:3]
        h,w=rgb.shape[:2]
        lo=(P-self.data[:,3:]).min(0)
        hi=(P+self.data[:,3:]).max(0)
        d=self.voxel
        # Quantised changes only for extraordinarily broad clouds (a 3,800 m
        # seabed impact). Small particle births never recenter an active field.
        while True:
            origin=(np.floor(lo/d)-6)*d
            dim=np.ceil((hi-origin)/d).astype(int)+8
            if np.prod(dim)<34000000:break
            d*=1.25
        self.coeff[7]=clock
        if render_grid(w,h,rgb,z,cam,np.ascontiguousarray(origin,'f4'),self.coeff,d,*dim,len(P),self.data):
            raise RuntimeError('Invalid volume bounds')

clock=0.
fields=[]
render_grid=None

def column(lamp,along,radius,length,strength):
    from mathutils import Vector
    direction=lamp.rotation_quaternion @ Vector((0,0,-1))
    pivot=lamp.location+direction*along
    return (*pivot,*direction,1./(2*radius**2),1./(2*length**2),strength)

def trace(sc,filename,lights=None):
    """Render the 60 Hz Cycles negative with Z, integrate the media, apply AgX once."""
    global render_grid
    active=[f for f in fields if f.data is not None]
    fmt=sc.render.image_settings
    if not active and not lights:
        sc.render.filepath=filename
        bpy.ops.render.render(write_still=True)
        return
    import OpenEXR
    if render_grid is None:render_grid=engine()
    sc.view_layers[0].use_pass_z=True
    fmt.media_type='MULTI_LAYER_IMAGE'
    fmt.file_format='OPEN_EXR_MULTILAYER'
    fmt.color_depth='32'
    fmt.exr_codec='NONE'
    sc.render.filepath=filename[:-4]+'.exr'
    bpy.ops.render.render(write_still=True)
    start=monotonic()
    with OpenEXR.File(sc.render.filepath,separate_channels=True) as f:
        cc={k:v.pixels for i in range(len(f.parts)) for k,v in f.channels(i).items()}
        layer=sc.view_layers[0].name
        rgb=np.stack([cc[layer+'.Combined.'+c] for c in 'RGBA'],axis=-1)
        depth=cc[layer+'.Depth.Z'].copy()
        del cc
    # A depth pass is a single centre sample. Reject isolated wire / sea-snow
    # hits in mixed edge pixels, where the multi-sample colour is mostly sky.
    v=depth[1:-1,1:-1]
    fill=np.minimum(np.maximum(depth[:-2,1:-1],depth[2:,1:-1]),np.maximum(depth[1:-1,:-2],depth[1:-1,2:]))
    np.copyto(v,fill,where=fill>v*1.35+3.)
    os.unlink(sc.render.filepath)
    h,w=depth.shape
    m=np.asarray(sc.camera.matrix_world,dtype='f4')
    cam=np.ascontiguousarray(np.r_[m[:3,3],-m[:3,2],m[:3,0],m[:3,1],9/sc.camera.data.lens],dtype='f4')
    if lights:
        glow(w,h,rgb,depth,cam,len(lights),np.ascontiguousarray(lights,dtype='f4'))
    for f in sorted(active,key=lambda f: -np.linalg.norm(f.data[:,:3].mean(0)-cam[:3])):
        f.march(cam,depth,rgb)
    fmt.media_type='IMAGE'
    fmt.file_format='PNG'
    fmt.color_depth='16'
    fmt.compression=5
    frame=bpy.data.images.new('Composite',width=w,height=h,float_buffer=True,alpha=True)
    frame.pixels.foreach_set(np.ascontiguousarray(rgb[::-1]).ravel())
    frame.save_render(filename,scene=sc)
    bpy.data.images.remove(frame)
    print('SPH volume',','.join(f.name for f in active),round(monotonic()-start,2),'seconds',flush=True)
