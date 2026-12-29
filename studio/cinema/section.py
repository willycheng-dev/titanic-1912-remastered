"""Longitudinal cutaway: visible double bottom, stokeholds, engines and flood.

A scale diagram. Inflow and overtopping are compressed to the edit's clock,
not an estimate of the real time the ship would take to founder. For each
compartment the free surface is solved against the CURRENT trim. The inlet
rate is prescribed only in the first six, then conservative weir fluxes
are the only way for the water to get aft.
"""
import math
import numpy as np

def advance(bulk,tops,trim,substeps=12):
    width=np.diff(bulk)
    centers=(np.asarray(bulk[1:])+bulk[:-1])*.5
    floor=np.maximum(-9.86, -9.86+np.maximum(0.,-centers-116.)*.54)
    height=tops-floor
    levels=np.zeros((60*48+1,len(width)))
    inflow=np.zeros_like(levels)
    # Time-compressed breaches, including No. 6 boiler room.
    begin=np.asarray([5.,6.,7.4,9.,11.1,16.1])
    input_rate=width[:6]*height[:6]/np.asarray([16.,17.,17.5,18.,19.,21.6])
    volume=np.zeros(len(width))
    rate=60*substeps
    for tick in range(1,(len(levels)-1)*substeps+1):
        i=(tick-1)//substeps+1
        t=tick/rate
        slope=math.tan(math.radians(trim(t)))
        volume[:6]+=np.clip((t-begin)/1.9,0,1)*input_rate/rate
        # At the aft bulkhead the surface lies below its mid-cell level.
        equiv=volume/width
        # Above the tank top the available cross-section narrows to tall
        # trunks and stair wells. The surplus volume drives a pressure head.
        L=equiv+floor+np.maximum(0.,equiv-height)*2.45
        head=np.maximum(0.,L[:-1]-tops[:-1]-.5*width[:-1]*slope)
        back=np.maximum(0.,L[1:]-tops[:-1]+.5*width[1:]*slope)
        flux=np.minimum(volume[:-1]*.28,np.maximum(0.,head**1.5-back**1.5)*133./rate)
        inflow[i,1:]+=flux*60
        volume[:-1]-=flux
        volume[1:]+=flux
        levels[i]=volume/width
        assert np.min(volume)>=0.
    return levels,floor,inflow

def structure(module,parent,bulk,flat):
    import bpy
    # Consolidate all section framing into one indexed mesh.
    mats=[flat('Inside walls',(.026,.044,.072),.26),
          flat('Plate edges',(.29,.34,.36),.38),
          flat('Boiler shell',(.077,.066,.047),.26),
          flat('Hot grates',(.88,.24,.036),1.05),
          flat('Rim of a hatch',(.63,.351,.167),.39),
          flat('Promenade lights',(.95,.66,.3),1.31),
          flat('Double bottom',(.11,.143,.167),.32)]
    nodes=[];faces=[];groups=[]
    def hull(p,m):
        f=len(nodes);nodes.extend(p)
        faces.append(tuple(range(f,len(nodes))));groups.append(m)
    def panel(a,b,c,d,y,m):
        hull(((a,y,c),(b,y,c),(b,y,d),(a,y,d)),m)
    def bar(x,z,x1,z1,y,w,m):
        l=math.hypot(x1-x,z1-z)
        dx=w*(z-z1)/l;dz=w*(x1-x)/l
        hull(((x-dx,y,z-dz),(x1-dx,y,z1-dz),(x1+dx,y,z1+dz),(x+dx,y,z+dz)),m)
    def port(x,z,r,y,m):
        hull([(x+math.cos(i*math.tau/28)*r,y,z+math.sin(i*math.tau/28)*r) for i in range(28)],m)
    for i,(a,b) in enumerate(zip(bulk,bulk[1:])):
        left=a+.47;right=b-.47
        w=right-left
        for k in np.arange(left+.53,right,1.57):
            floor=max(-9.64,-9.64+max(0,-k-116)*.64)
            panel(k-.044,k+.045,floor,10.49,.83,6)
            if k< -120 or k>119:continue
            panel(k-.47,k+.47,8.,9.27,.72,0)
            panel(k-.44,k+.021,8.75,8.9,.71,5)
            panel(k-.29,k+.29,5.45,6.52,.71,6)
            bar(k-.62,4.85,k+.38,7.37,.77,.049,1)
            panel(k-.034,k+.04,-10.03,-8.43,.41,1)
        if not i or i>=15:continue
        floor=-9.84+max(0.,-left-117)*.5
        panel(left,right,-9.68,-8.64,.46,0)
        panel(left,right,-8.65,-8.5,.31,1)
        if 4<=i<=9:
            # Pairs of boiler faces, furnaces and flues.
            radius=min(w/5.,2.48)
            for u in (.264,.734):
                x=left+w*u
                panel(x-.63,x+.62,-3.,3.05,.61,6)
                panel(x-.08,x+.08,-1.2,4.21,.57,1)
                port(x,-5.4,radius,.54,4)
                port(x,-5.4,radius-.15,.48,2)
                port(x,-4.49,.46,.45,1)
                port(x,-4.49,.32,.41,0)
                for j in (-1,0,1):
                    port(x+j*1.15,-6.,.5,.4,1)
                    port(x+j*1.15,-6.,.361,.36,3)
            panel(left,right,2.2,2.37,.17,4)
            for j in range(4):
                panel(left+w*.5-.8+j*.47,left+w*.5-.58+j*.47,-7.47,2.2,.03,6)
        elif 10<=i<=11:
            for j in range(3):
                x=left+w*(j+.5)/3
                panel(x-1.74,x+1.74,.34,3.32,.68,1)
                panel(x-1.64,x+1.65,.57,2.84,.66,6)
                bar(x,-.2,x+math.sin(j*3.6)*2,-5.95,.39,.22,4)
                bar(x-1.12,.45,x-1.62,-7.36,.61,.146,1)
                bar(x+1.12,.45,x+1.62,-7.36,.61,.146,1)
                port(x,-6.7,.97,.28,1);port(x,-6.7,.68,.21,2)
        else:
            for z in (-5.7,-3.,-.31,2.35):
                if z<floor:continue
                panel(left,right,z,z+.11,.18,1)
                for j in np.arange(left+.4,right-1.6,2.91):
                    panel(j,j+1.51,z+.26,z+1.16,.47,2)
                    bar(j,z+.26,j+1.51,z+1.16,.38,.036,4)
                    panel(j-.15,j+.1,z+1.9,z+2.17,.09,5)
    mesh=bpy.data.meshes.new('Cutaway framing')
    mesh.from_pydata(nodes,[],faces)
    for mat in mats:mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',np.asarray(groups,dtype='i4'))
    mesh.update()
    obj=bpy.data.objects.new('Below the tank top',mesh)
    module.sc.collection.objects.link(obj)
    obj.parent=parent

class Cutaway:
    def __init__(self,room,bulk,tops,parent,flat,trim):
        import bpy
        self.trim=trim
        self.bulk=bulk
        self.tops=tops
        self.levels,self.floor,self.inflow=advance(bulk,np.asarray(tops),trim)
        structure(room,parent,bulk,flat)
        self.geom=bpy.data.meshes.new('Compartments')
        self.pool=bpy.data.objects.new('Progressive flooding',self.geom)
        room.sc.collection.objects.link(self.pool)
        self.pool.parent=parent
        for mat in (flat('Dark brine',(.021,.093,.19),.51,.84),
                    flat('Blue water',(.026,.19,.34),.62,.73),
                    flat('Water: near surface',(.042,.304,.439),.72,.78),
                    flat('Foam crest',(.307,.687,.711),1.13),
                    flat('Spillway',(.079,.427,.55),.79)):
            self.geom.materials.append(mat)
    def update(self,s):
        a=math.radians(self.trim(s));slope=math.tan(a)
        u=min(len(self.levels)-1.0001,max(0,s*60))
        j=int(u)
        h=(1-u+j)*self.levels[j]+(u-j)*self.levels[j+1]
        verts=[];faces=[];mats=[]
        def quad(x0,x1,z00,z01,z10,z11,y,m):
            n=len(verts)
            verts.extend([(x0,y,z00),(x1,y,z10),(x1,y,z11),(x0,y,z01)])
            faces.append((n,n+1,n+2,n+3));mats.append(m)
        def floor(x):return -9.84+max(0,-x-116.)*.59
        # A sloping ship still has a horizontal free surface. Integrating the
        # triangular dry wedge avoids a flashing line at first contact.
        def height(i,x):
            center=(self.bulk[i]+self.bulk[i+1])*.5
            level=h[i]+self.floor[i]-(x-center)*slope
            wave=.084*math.sin(1.7*x+4.7*s)+.051*math.sin(3.41*x-6.34*s)+.025*math.sin(x*8.7+1.83*s)
            return min(level,self.tops[i]+.48)+wave*min(1,h[i]*2)
        for i,level in enumerate(h):
            if level<=.009:continue
            x0,x1=self.bulk[i]+.317,self.bulk[i+1]-.317
            x=x0
            for q in range(1,119):
                X=x0+(x1-x0)*q/118
                start=floor(x);end=floor(X)
                top=max(start,height(i,x));far=max(end,height(i,X))
                if max(top-start,far-end)>.005:
                    for k,(v,w) in enumerate(((0,.33),(.33,.84),(.84,1))):
                        quad(x,X,start+(top-start)*v,start+(top-start)*w,
                             end+(far-end)*v,end+(far-end)*w,-.83,k)
                    quad(x,X,top,top+.117,far,far+.117,-.86,3)
                x=X
            if i>=len(h)-1:continue
            lip=self.bulk[i+1]
            active=min(1,self.inflow[j,i+1]*.02)
            if active<.002:continue
            z=self.tops[i]+.69*active
            end=max(height(i+1,lip+1.71),floor(lip+1.71))
            if z-end<.3:continue
            # Falling sheets separate into filaments on the far side.
            for k in range(8):
                vel=1.77+.226*k+.33*math.sin(4.04*s+k*.63)
                last=None
                for step in range(19):
                    v=step/18;age=math.sqrt((z-end)*v/4.905)
                    w=(.2+.43*v)*active
                    X=lip-.7+vel*age*min(1.,3.*active)
                    Z=z-(z-end)*v+.57*math.sin(math.pi*(.31+v*1.5))
                    if last:
                        x,y,W=last
                        n=len(verts)
                        verts.extend([(x-W,-1.09-k*.01,y),(X-w,-1.09-k*.01,Z),(X+w,-1.09-k*.01,Z),(x+W,-1.09-k*.01,y)])
                        faces.append((n,n+1,n+2,n+3));mats.append(4 if k%3 else 3)
                    last=(X,Z,w)
        self.geom.clear_geometry()
        self.geom.from_pydata(verts,[],faces)
        self.geom.polygons.foreach_set('material_index',np.asarray(mats,dtype='i4'))
        self.geom.update()
