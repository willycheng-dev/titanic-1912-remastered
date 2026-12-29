"""Art-directed large-strain deformations of the two *existing* wreck meshes.

These are rest-space fields, not a finite-element reconstruction. Each pressure
pulse buckles a bay, opens tears in the plating and drags the corresponding decks,
frames and ports with it. Evaluating from rest lets any shot resume at any frame.
"""
import numpy as np

POPS=((1.6,50,0),(3.1,88,6),(4.6,66,-5),(6.2,100,3),(7.6,44,4))
def ease(x):
    y=np.clip(x,0.,1.)
    return y*y*(3.-2.*y)

def fore(p,t):
    """A plastic hinge travels aft from the buried foot of the stem."""
    amount=ease((t-2.76)/1.55)
    x,y,z=p.T
    side=ease((-x-88)/23)
    lever=np.minimum(x+103,0.)
    wave=ease((-x-92)/19)*np.exp(-((x+105)/9.)**2)
    a=amount*side*(.29+.034*np.sin((x+109)*.63)*wave)
    ca,sa=np.cos(a),np.sin(a)
    # Lift both the keel and the frames above it about a transverse axis.
    local=z+7.8
    lift=-lever*sa+local*(ca-1)
    floor=ease((3.-z)/12.)
    fold=np.cos((x+107)*1.45+.38*y)*wave*amount
    return np.column_stack((x+lever*(ca-1)+local*sa+.21*fold,
                            y*(1-.08*wave*amount)+.25*fold,
                            z+lift+.72*floor*fold))

def aft(p,t,landing=False,part=0.):
    x,y,z=p.T
    a=np.zeros_like(x)
    for b,c,dy in POPS:
        f=ease((t-b+.13)/.84) if not landing else 1.
        if f>0:
            q=np.clip(1-np.abs(x-c)/24,0,1)
            a+=f*(q*q*(3-2*q))*(.96+dy*y*.0017)
    # Keep the aft counter readable. Compress the machinery space inboard and
    # push the decks down onto the tank top, with creases around the frames.
    shock=ease((t-2.67)/1.13) if landing else 0.
    a=np.minimum(1.,a*.97+.32*shock*ease((94-x)/46))
    hull=ease((20-z)/13.)*ease((z+13.)/7.)
    deck=ease((z+10.)/27.)
    pucker=np.sin(1.05*x+.22*z+.61*np.sin(y*.72))+.45*np.sin(x*2.07-z*.73)
    ripple=np.cos(.73*x+.33*y-.82*z)
    crushed_y=y*(1.-a*(.24+.27*hull)) + a*(.69*pucker*hull+.39*deck*ripple)
    crushed_z=-9.7+(z+9.7)*(1.-a*(.16+.32*deck))+a*(.64*ripple+.32*pucker)
    collapsed_x=x+a*(.78*pucker-.23*ripple+.8*np.sin(.5*y))
    # Opposite lips go in different directions. Disconnected shell triangles
    # expose actual openings through which the inner framing can be seen.
    torn=a*part
    crushed_z+=torn*1.25
    crushed_y+=torn*(.9+.35*pucker)
    collapsed_x+=torn*.48
    if landing:
        reach=ease((89-x)/57.)
        collapsed_x+=shock*reach*(9.+1.4*pucker)
        crushed_y+=shock*reach*(.25*y+1.1*ripple)
        crushed_z+=shock*reach*(1.2*pucker-1.5)
    return np.column_stack((collapsed_x,crushed_y,crushed_z))

def tear(mesh,offset):
    """Disconnect a ragged strip of shell faces while preserving loop UVs."""
    import bmesh
    bm=bmesh.new()
    bm.from_mesh(mesh)
    for f in bm.faces:
        c=f.calc_center_median()
        x,y,z=c[0]+offset[0],c[1],c[2]+offset[2]
        f.tag=bool(abs(y)>6 and 34<x<112 and z>-.55+1.95*np.sin(.48*x)+1.22*np.cos(.33*x+.29*y))
    edges=[e for e in bm.edges if len(e.link_faces)==2 and e.link_faces[0].tag!=e.link_faces[1].tag]
    if edges:bmesh.ops.split_edges(bm,edges=edges)
    bm.verts.index_update()
    lip=np.zeros(len(bm.verts),'f4')
    for v in bm.verts:
        x,z=v.co[0]+offset[0],v.co[2]+offset[2]
        if v.link_faces and 34<x<112 and abs(v.co[1])>5:
            lip[v.index]=(1. if v.link_faces[0].tag else -1.)*max(0.,1.-abs(z)/7.)
    bm.to_mesh(mesh)
    bm.free()
    print('structure: split',len(edges),'edges, displaced lips',np.count_nonzero(lip),flush=True)
    return lip

class Structure:
    def __init__(self,mode,bodies,offset):
        self.mode=mode
        self.layers=[]
        self.offset=np.asarray(offset,dtype='f4')
        if mode not in ('implode','bowland','sternland'):return
        bow=mode=='bowland'
        for obj in bodies[0 if bow else 1]:
            if obj.type=='CURVE':
                # Detached stays disappear with their respective missing masts.
                obj['missing_stays']=1
                continue
            if obj.type!='MESH' or obj.name.startswith('whole'):continue
            me=obj.data
            lip=tear(me,self.offset) if obj.name=='stern hull' else None
            pts=np.empty((len(me.vertices),3),'f4')
            me.vertices.foreach_get('co',pts.ravel())
            xyz=pts+self.offset
            keep=(xyz[:,0]<-86.) if bow else (xyz[:,0]<127.)
            if not np.any(keep):continue
            if 'hull' in obj.name:
                me.normals_split_custom_set_from_vertices([(0.,0.,0.)]*len(me.vertices))
            self.layers.append((me,pts,xyz[keep],keep,lip[keep] if lip is not None else 0.))
        self.epoch=None
    def update(self,t):
        if not self.layers:return
        when=max(2.70,min(4.40,t)) if self.mode=='bowland' else max(2.64,min(t,3.94)) if self.mode=='sternland' else max(1.4,min(8.51,t))
        if self.epoch==when:return
        self.epoch=when
        for me,pts,p,keep,lip in self.layers:
            new=fore(p,t) if self.mode=='bowland' else aft(p,t,self.mode=='sternland',lip)
            pts[keep]=new-self.offset
            me.vertices.foreach_set('co',pts.ravel())
            me.update()
