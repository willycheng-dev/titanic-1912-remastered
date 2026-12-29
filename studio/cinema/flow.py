"""Time-continuous sources, in metres/seconds, feeding the volume renderer."""
import numpy as np

def funnel_plumes(t,stacks,throttle=1.):
    # Only the three boiler uptakes emit. Last one ventilates the turbine room.
    n=4500
    r=np.random.default_rng(1912)
    xyz=[];kernel=[]
    for idx,at in enumerate(stacks):
        if at is None:continue
        a=(t+r.random(n)*10.)%10.
        birth=t-a
        age=np.minimum(1.,a*.9)
        wind=11.3*a-5.8*age
        spread=1.2+a*.58
        lift=6.5*np.log1p(a*1.3)
        y=.85*a+1.65*np.sin(birth*.97+idx)*age
        x,z=wind,lift+1.94*age*np.sin(.82*birth-idx*2.3)
        q=np.column_stack((x,y,z))+r.normal(size=(n,3))*spread[:,None]*[.92,.68,.64]
        q[:,2]=np.maximum(-.55,q[:,2])
        xyz.append(q+at)
        kernel.append(throttle*(1.03+.61*a)*r.uniform(.45,1,n)*np.clip((10-a)/5,0,1))
    if not xyz:return [],[]
    return np.vstack(xyz),np.concatenate(kernel)

def sediment(t,bow,bed):
    """Sediment entrained in the pressure front. Outflow rolls back from the
    leading edge then settles. The bow ploughs a furrow, the stern hits a point."""
    r=np.random.default_rng(614)
    n=51000
    tau=r.random(n)**1.7
    birth=2.75+tau*(4.26 if bow else 2.1)
    a=np.maximum(0.,t-birth)
    phi=r.random(n)*np.pi*2
    if bow:
        origin=-117.-13*tau+tau*r.uniform(0.,82.,n)
        off=r.choice([-1.,1.],n)*r.uniform(5.,13.,n)
    else:
        origin=r.normal(0.,6.3,n)
        off=r.normal(0.,5.2,n)
    head=16. if bow else 27.
    speed=(.44+.53*r.random(n)+.09*r.normal(size=n))*(1.-.39*tau)
    az=phi+.24*np.sin(4.1*phi+birth)-.21*a
    swirl=r.random(n)*np.pi*2
    radius=speed*head*1.62*(1-np.exp(-1.17*a))*(1+.13*np.sin(swirl+2.4*a))
    U=radius*np.cos(az); V=radius*np.sin(az)
    lift=(1.-np.exp(-1.35*a))*head*(.73+.18*np.sin(az*4.2-birth))
    height=lift*(.36+.4*np.sin(swirl+2.4*a)+.31*r.random(n)**2)*speed-.11*a*a
    p=np.column_stack((origin+U,off+V,bed+np.maximum(0.,height)))
    s=(.37+.71*r.random(n))*(.92+.85*np.sqrt(a))*np.clip((8.-a)/3.6,0,1)*np.clip(a/.38,0,1)
    return p,s

class Inrush:
    """Closed, rippling sheets through the failed lap joints. Core velocity
    follows Torricelli discharge with a contracted jet and ballistic fall."""
    def __init__(self,R):
        self.R=R
        self.src=[(-68.24,-4.5,.69),(-61.0,-3.,.64),(-61.4,-4.5,1.26),
                  (-60.4,-6.,1.41),(-57.4,-4.5,1.25),(-56.0,-6.,1.3),(-54.,-4.5,.77)]
        self.L,self.K=189,72
        self.v=np.linspace(0.,1.,self.L)[:,None]
        self.a=np.arange(self.K)[None,:]*(2*np.pi/self.K)
        self.water=R.M('Flood • aerated core',Roughness=.095,IOR=1.333,Transmission_Weight=.54,Coat_Weight=.62,Coat_Roughness=.042)
        s=self.water
        # Curling bands break up the fall without folding entire strips into
        # opaque flat sheets. Reflected firelight stays visible between them.
        h=s.noise(3.8,5,(2.7,.81,3.6),rough=.58)
        k=s.noise(11.2,4,(3.3,.88,4.4),rough=.64)
        s.set('Base_Color',s.ramp(h,(.2,(.009,.029,.039)),(.46,(.037,.091,.12)),(.61,(.24,.36,.43)),(.77,(.51,.63,.69))))
        s.set('Emission_Color',s.ramp(k,(.35,(.004,.009,.014)),(.51,(.022,.061,.072)),(.64,(.51,.65,.70))))
        s.set('Emission_Strength',.44)
        s.set('Normal',s.bump(k,.018,.68,s.bump(h,.043,.72)))
        s.set('Alpha',s.ramp(h,(.28,.08),(.5,.7),(.59,1.)))
        from aerosol import Cloud
        self.froth=Cloud('froth')
        self.objects=[]
        k=np.arange(self.K*self.L,dtype='i4').reshape(self.L,self.K)
        f=np.stack([k[:-1],np.roll(k[:-1],-1,1),np.roll(k[1:],-1,1),k[1:]],axis=-1)
        for j in range(len(self.src)):
            me=R.bpy.data.meshes.new('Sheet')
            me.from_pydata([(0,0,0)]*k.size,[],f.reshape(-1,4).tolist()+[k[0,::-1].tolist(),k[-1].tolist()])
            me.materials.append(s.m)
            me.shade_smooth()
            o=R.bpy.data.objects.new('Pressure-driven water',me)
            R.sc.collection.objects.link(o)
            self.objects.append(o)
    def update(self,t,level,breadth,wound):
        spray=[];radii=[]
        for j,(o,(x0,z0,width)) in enumerate(zip(self.objects,self.src)):
            start=(x0+76)/13.6*1.25
            o.hide_render=t<=start
            if o.hide_render:continue
            # The outlet contracts. A velocity profile across it creates
            # streamlets that fan into an aerated curtain, ending in the bilge.
            fall=(.29+np.sqrt(.29**2+19.62*max(.0,z0-level)))/9.81
            T=min(t-start,fall+.09)
            speed=.92*np.sqrt(2*9.81*(-z0))
            def jet(age,az,outer=0.):
                phase=24.*(t-age)+j*1.43
                e=np.clip((t-start)*8.,.006,1.)
                fade=(.25+.75*np.clip((T-age)*7.,0.,1.)) if T<fall else 1.
                fan=.48+.16*age+.16*np.sin(phase*1.3)*np.minimum(1.,age*6.)
                ca,sa=np.cos(az),np.sin(az)
                x=x0+width*ca*fan*fade+age*(.24*np.cos(phase)+.19*np.sin(az*5.+phase*.47))
                y0=breadth(x,np.full_like(x,z0))
                off=wound(np.full_like(x,x0),np.full_like(x,z0),5.6+1.2*(t-age))[0]
                flow=(1.-np.exp(-age*.77))/.77
                y=y0-off+.052-speed*flow*(1.+.12*np.sin(az*3.+phase*.26)+.08*np.cos(az*6.))
                crest=e*(.074+.22*age+.055*np.sin(phase))*fade
                wiggle=.022*np.cos(az*7.+phase)+.022*np.sin(az*11.+phase*1.61)
                z=z0+.29*age-4.905*age**2+sa*crest+wiggle+.18*age*np.sin(phase+3.*az)
                growth=np.minimum(1.,age*2.)
                # Capillary roughness advects with the water, not with the lens.
                vorticity=np.sin(37.*age+7.*az+.36*phase)+.61*np.sin(79.*age+11.*az+.17*phase)
                z+=growth*(.102*vorticity+.033*np.cos(117*age+az*19.-.41*phase))
                x+=growth*(.09*np.sin(59.*age+6.*az-.3*phase)+.028*np.cos(135.*age+15.*az+phase))
                y+=growth*.084*vorticity
                return x,y,z
            x,y,z=jet(self.v*T,self.a)
            z=np.maximum(level-.022,z)
            o.data.vertices.foreach_set('co',np.stack([x,y,z],-1).astype('f4').ravel())
            o.data.update()
            r=np.random.default_rng(154+j)
            n=31600
            age=(t+r.random(n)*1.3)%1.3
            live=age<T+.075
            age=age[live]
            az=r.uniform(0.,np.pi*2,n)[live]
            x,y,z=jet(age,az)
            # Eddies shed at the edges are pulled away by the fast water.
            q=r.normal(size=(3,n))[:,live]*(age**1.4*.455+.025)
            x+=q[0];y+=q[1]*1.45;z+=q[2]
            end=z<level+.1
            z[end]=level+np.abs(q[2,end])*.83
            xyz=np.column_stack((x,y,z))
            # Dense shearing layer just outside the refracting surface.
            skin=np.stack(jet(self.v*T,self.a),axis=-1).reshape(-1,3)
            skin[:,2]=np.maximum(level+.02,skin[:,2])
            spray.append(skin+r.normal(0,.028,skin.shape))
            radii.append(r.uniform(.039,.082,len(skin)))
            spray.append(xyz)
            radii.append((.027+.073*np.sqrt(age))*r.uniform(.52,1.17,n)[live])
        if spray:self.froth.put(np.vstack(spray),np.concatenate(radii))
        else:self.froth.data=None

def bow_wake(t,offset):
    """A travelling crest from the measured waterline, curling and falling aft."""
    r=np.random.default_rng(45)
    n=55000
    a=(r.random(n)*1.35+t)%1.35
    station=r.random(n)**1.83*32.
    side=r.choice([-1.,1.],n)
    speed=np.exp(-station/18.)
    pulse=(.76+.17*np.cos(t*2.9-station*.67)+.18*np.sin(t*1.73+station*.63))
    x=station+a*(6.+4.2*r.random(n))-.19
    travel=np.interp(x,[0,3,8,13,18,23,28,33,38,43,48],[0,.75,2.08,3.33,4.63,5.83,7.04,8.19,9.32,10.4,11.34])
    y=side*(travel+.27+a*(1.42+1.8*r.random(n))*speed+r.normal(0,.16,n))
    dart=r.random(n)**.66
    z=.13+r.normal(0,.14,n)+a*(1.92+speed*4.6*dart)*pulse-4.905*a**2
    xyz=np.column_stack((x,y,z))-offset
    size=(.026+.13*r.random(n))*(.52+.48*speed)*np.clip((z+.13)/.21,0,1)
    return xyz,size

def collapse(t,center,power,stern):
    """Foam sheet and entrained air advected around the rim of the sinking
    hull. The last air pocket closes inwards, then rings travel outwards.
    Sources are deterministic functions of birth time, not per-frame RNGs.
    """
    r=np.random.default_rng(5147)
    n=112000
    life=2.28
    a=(t+r.random(n)*life)%life
    born=t-a
    q=r.random(n)*np.pi*2
    ripple=(1.+.102*np.cos(q*4.0+born*.92)+.067*np.sin(q*9.-born*1.55)
             +.054*np.cos(q*17.-born*2.1)+.02*np.sin(q*39.+born*3.38))
    spot=.5+.5*np.sin(q*4+1.5*born+.72*np.cos(q*9.-born*.6))
    # The remnant transom narrows progressively as it disappears.
    f=np.clip((born-89.4)/3.5,0.,1.) if stern else np.zeros(n)
    close=f*f*(3.-2.*f)
    mask=r.random(n)
    radius=(.955-.79*close)*ripple
    out=1.-np.exp(-a*1.46)
    radius+=out*(.29+.53*mask-.66*close)
    roll=r.uniform(0,np.pi*2,n)+a*4.1
    radius+=(.093+.21*out)*np.sin(roll)+r.normal(0.,.09,n)
    radius+=.43*mask**3*out*(1.+.4*np.cos(q*6.3+born))
    theta=q+out*(.113+.17*close+.068*np.sin(3.6*q+born))
    size=np.interp(t,[72.,80.,86.,89.,93.],[16.8,14.9,13.,11.7,11.]) if stern else 14.2
    x=center+(size if stern else 7.8)*radius*np.cos(theta)
    y=radius*size*np.sin(theta)
    g=r.normal(0,1,n)
    # Collapse causes an oblique, aerated jet as the two sides meet.
    v=power*(1.05+3.75*spot+2.5*mask+g*.81)+close*(1.-mask)*2.
    z=.075+.27*np.sin(roll)*out + a*v*np.exp(-.43*a)-4.905*a*a
    sheet=z<.12
    z[sheet]=.112+.12*np.sin(roll[sheet])+.09*np.abs(g[sheet])
    z+=.085*g
    S=(.136+.185*r.random(n)+.054*out)*np.minimum(1.,a/.13)*np.minimum(1.,(life-a)/.59)
    S*=np.where(sheet,.81,1.03)*(.39+.69*spot+.22*np.sin(roll-q))
    # Leave channels of clear water for the reflection of the list.
    S*=np.maximum(.35, .91+.37*np.cos(q*8.3+born+2.57*radius))
    points=np.column_stack([x,y,z])
    # A separate, wide, continuous mist field sheds from high pressure crests.
    q=np.s_[::4]
    p=points[q].copy()
    p+=r.normal(size=p.shape)*[.58,.58,.28]
    p[:,2]+=(.17+spot[q])*power*out[q]*(2.25+.38*np.sin(roll[q]))
    sizes=(S[q]+.108)*np.minimum(1.,(life-a[q])/.52)*np.minimum(1.,a[q]/.22)*2.53
    return (points,S),(p,sizes)

class Stokehold:
    """Boiler face, flanges, ash doors, steam lines and a moving bilge."""
    def __init__(self,R,water):
        iron=R.M('Blued boiler steel',Metallic=.83,Coat_Weight=.22,Coat_Roughness=.18)
        grain=iron.noise(3.75,5,(1,1,.63),.75)
        iron.set('Base_Color',iron.ramp(grain,(.12,(.028,.027,.021)),(.55,(.13,.112,.089)),(.87,(.29,.29,.25))))
        iron.set('Roughness',iron.ramp(grain,(.28,(.24,)*3),(.67,(.52,)*3)))
        iron.set('Normal',iron.bump(iron.noise(57.,4),.0014,.42))
        brass=R.M('Aged brass',Base_Color=(.57,.305,.104),Roughness=.29,Metallic=.93,Coat_Weight=.25)
        black=R.M('Ash',Base_Color=(.014,.012,.009),Roughness=.61,Metallic=.53)
        enamel=R.M('Pressure dial',Base_Color=(.51,.395,.216),Roughness=.3,Coat_Weight=.7)
        fire=R.M('Furnace seam',Base_Color=(.11,.022,.002),Emission_Color=(1.,.094,.006),Emission_Strength=2.9)
        groups={m:([],[]) for m in (iron,brass,black,enamel,fire)}
        def lathe(mat,center,profile,k=64,ax=0):
            V,F=groups[mat]
            first=len(V)
            top=first+len(profile)*k
            theta=np.arange(k)*2*np.pi/k
            c=np.cos(theta);s=np.sin(theta)
            for i,(x,rad) in enumerate(profile):
                xyz=np.roll(np.stack([np.full(k,x),rad*c,rad*s],axis=1),ax,axis=1)+center
                V.extend(xyz.tolist())
                a=first+i*k
                b=a+k if a+k<top else first
                F.extend((a+j,a+(j+1)%k,b+(j+1)%k,b+j) for j in range(k))
        def ring(mat,center,radius,minor,ax=0,k=64):
            theta=np.linspace(0,2*np.pi,13)[:-1]
            lathe(mat,center,list(zip(minor*np.sin(theta),radius+minor*np.cos(theta))),k,ax)
        def rod(mat,center,r,d,ax=0,k=24):
            lathe(mat,center,[(-d/2,.0002),(-d/2,r*.88),(-.44*d,r),(.45*d,r),(d/2,r*.9),(d/2,.0002)],k,ax)
        def bolts(mat,x,y,z,r,count,rad):
            for j in range(count):
                a=2*np.pi*j/count
                rod(mat,(x,y+r*np.cos(a),z+r*np.sin(a)),rad,rad*1.5,0,10)
        for x,start in [(-58.92,-1.),(-67.39,1.)]:
            def offset(d):return x+start*d
            center=(x,6.8,-5.9)
            rod(iron,center,2.36,.11,k=128)
            ring(iron,(offset(.06),6.8,-5.9),2.31,.078,k=128)
            bolts(iron,offset(.068),6.8,-5.9,2.16,78,.033)
            for y,z in [(5.74,-6.65),(6.8,-6.87),(7.86,-6.65)]:
                rod(black,(offset(.137),y,z),.536,.23,k=80)
                ring(iron,(offset(.277),y,z),.474,.063,k=72)
                ring(fire,(offset(.281),y,z),.379,.011,k=72)
                rod(iron,(offset(.25),y,z),.36,.17,k=72)
                bolts(brass,offset(.29),y,z,.475,12,.018)
                for j in range(5):rod(black,(offset(.338),y,z+(j-2)*.072),.022,.42,1)
                rod(brass,(offset(.385),y+.28,z),.021,.34,2)
            for y in [5.61,7.99]:
                rod(iron,(offset(.22),y,-5.18),.49,.32)
                ring(brass,(offset(.39),y,-5.18),.418,.035)
                bolts(black,offset(.392),y,-5.18,.32,15,.031)
                rod(black,(offset(.411),y,-5.18),.122,.1)
                rod(iron,(offset(.52),y,-5.18),.042,.69,1)
                rod(iron,(offset(.52),y,-5.18),.042,.69,2)
                ring(brass,(offset(.52),y,-5.18),.346,.033)
            rod(brass,(offset(.29),6.8,-4.51),.175,.28)
            rod(enamel,(offset(.44),6.8,-4.51),.141,.032)
            ring(brass,(offset(.46),6.8,-4.51),.149,.019)
            rod(black,(offset(.46),6.8,-4.46),.009,.122,2,12)
            rod(brass,(offset(.29),6.8,-5.14),.035,1.1,2)
            for a in (-1.,1.):
                rod(iron,(offset(.16),6.8+a*1.36,-4.16),.09,.70,2)
                ring(brass,(offset(.16),6.8+a*1.36,-4.35),.10,.023,2)
        for y,z,r in [(11.15,-2.49,.115),(11.49,-2.71,.067),(11.78,-2.31,.092)]:
            rod(iron,(-60,y,z),r,29.5,0,32)
            for x in np.arange(-72,-49,3.64):
                rod(iron,(x,y,z),r*1.67,.094,0,32)
                ring(brass,(x-.052,y,z),r*1.29,.012,0,32)
        for x in [-68.8,-66.9,-65.1,-63.28,-61.4,-59.63,-57.8,-56.0]:
            rod(iron,(x,11.93,-6.76),.063,4.25,2)
            for z in (-5.31,-7.45):rod(brass,(x,11.93,z),.093,.068,2)
        for m,(V,F) in groups.items():
            me=R.bpy.data.meshes.new('Boiler fittings')
            me.from_pydata(V,[],F)
            me.shade_smooth()
            me.materials.append(m.m)
            obj=R.bpy.data.objects.new('Boiler fittings',me)
            R.sc.collection.objects.link(obj)
        # A small gridded free surface with outward travelling gravity waves.
        x,y=np.meshgrid(np.linspace(-75.5,-44.5,326),np.linspace(-2.,14.,198))
        coords=np.stack([x,y,np.full_like(x,-9.)],axis=-1).astype('f4')
        self.coords=coords
        k=np.arange(x.size).reshape(x.shape)
        F=np.stack([k[:-1,:-1],k[:-1,1:],k[1:,1:],k[1:,:-1]],axis=-1)
        me=R.bpy.data.meshes.new('Flood surface')
        me.from_pydata(coords.reshape(-1,3).tolist(),[],F.reshape(-1,4).tolist())
        me.materials.append(water)
        me.shade_smooth()
        obj=R.bpy.data.objects.new('Rising bilge',me)
        R.sc.collection.objects.link(obj)
        self.water=me
    def update(self,t,level):
        x,y=self.coords[:,:,0],self.coords[:,:,1]
        z=np.full_like(x,level)
        for j,(cx,cy) in enumerate([(-68.,7.71),(-61.,6.1),(-57.8,6.2),(-55.5,6.8)]):
            age=t-(cx+76)/13.6*1.25-.58
            if age<0.:continue
            radius=np.hypot(x-cx,(y-cy)*1.28)
            wet=np.clip(5.*(age-radius/4.4),0.,1.)
            z+=wet*.159*np.exp(-radius*.38)*(np.sin(radius*7.1-age*11.+j)+.47*np.sin(radius*11.74-age*13.2+j))
        self.coords[:,:,2]=z
        self.water.vertices.foreach_set('co',self.coords.ravel())
        self.water.update()

def displacement(elapsed,center,sign,seed,stern=False):
    """Impact along a moving line of contact. Near the surface the spray forms
    two thin ballistic crowns; turbulent air carries a lower-optical-depth veil.
    At the stern, the pressure peak travels down the plating as the half falls.
    """
    r=np.random.default_rng(seed)
    n=198000 if stern else 128000
    channel=r.choice([-1.,1.],n)
    along=r.random(n)
    if stern:
        x=25.+90.*along
        y=channel*(13.9+1.4*np.sin(4.*along))
        delay=(1.-along)*.66+.62*r.random(n)**1.45
        dx,dy=.2*np.sin(6.8*along),channel
        coeff=.73
    else:
        x=center[0]+channel*2.91
        y=sign*(14.+25.*along)
        delay=(1.-along)*.18+.37*r.random(n)**1.52
        dx,dy=channel,.32*sign
        coeff=.68
    a=np.maximum(0.,elapsed-delay)
    # Coherent crown ridges are quite narrow at the base. Small transverse
    # waves entrain air and break up the sheet progressively with height.
    freq=87. if stern else 47.
    phase=along*freq+2.3*channel
    noise=(.41*np.sin(phase)+.24*np.sin(phase*2.19+1.43)+.21*np.cos(phase*3.9)+.14*np.sin(phase*8.3))
    arc=r.random(n)
    speed=(11.+8.4*noise+4.74*arc+2.5*np.cos(3.9*phase+elapsed*.2))*(1.-.35*delay)
    spray=r.random(n)**2
    lift=((9.1 if stern else 8.6)+10.*arc+9.18*noise+2.8*r.normal(size=n)*spray)
    lift*=(.78+.73*(1.-delay/(1.35 if stern else .6)))*(1. if stern else .735)
    drift=np.expm1(-coeff*a)/(-coeff)
    band=drift*speed+.3
    divergence=.34+spray*(.47+1.35*a)
    X=x+band*dx+r.normal(size=n)*divergence
    Y=y+band*dy+r.normal(size=n)*divergence
    Z=.14+lift*drift-4.905*a*a+r.normal(size=n)*divergence*.65
    Z+=np.sin(phase*7.-2.*a)*np.minimum(1.,a)*.48
    # A pressure ring continues laterally even as the airborne sheet falls.
    base=r.random(n)<.28
    Z[base]=.29+.25*np.sin(phase[base]*3.+a[base]*5.)+.53*np.abs(r.normal(size=base.sum()))
    Z=np.where((Z<-.24)&(a>1.),.015,Z)
    volume=(.039+.059*r.random(n))*(.95-.55*spray)*np.clip(a*16.,0,1)*np.clip((3.1-a)*.69,0,1)
    xyz=np.column_stack((X,Y,Z))
    m=np.s_[::3]
    P=xyz[m]+r.normal(size=xyz[m].shape)*(.26+.47*a[m,None])
    P[:,2]=np.maximum(.02,P[:,2]*.7+.73*a[m])
    S=volume[m]*(8.3+3.*np.minimum(a[m],1.5))*(.92 if stern else .46)
    if not stern:
        # Close splash as wet ribbons with fine, windblown tips.
        volume*=.62
        P[:,2]*=.76
    return (xyz,volume),(P,S)
