"""Photo-referenced carton panels and articulated cord handles (metres)."""
import math
from pathlib import Path
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageFilter

W, D, H, T = .220, .190, .320, .0012
NOTCH = .018
CORD_LINKS = 10


def fmt(values):
    return ' '.join(f'{float(v):.9g}' for v in values)


def rotation_quaternion(matrix):
    # Rotation matrices here are orthonormal rest frames, in scalar-first order.
    m = matrix
    if np.trace(m) > 0:
        s = math.sqrt(np.trace(m)+1)*2
        return np.array([s/4,(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s])
    i = int(np.argmax(np.diag(m)))
    j,k = (i+1)%3,(i+2)%3
    s = math.sqrt(1+m[i,i]-m[j,j]-m[k,k])*2
    q = np.zeros(4)
    q[i+1] = s/4
    q[0] = (m[k,j]-m[j,k])/s
    q[j+1] = (m[j,i]+m[i,j])/s
    q[k+1] = (m[k,i]+m[i,k])/s
    return q


def clean_paper_textures(out):
    rng = np.random.default_rng(6401)
    size = 512
    noise = rng.normal(0,1,(size,size))
    grain = (noise+np.roll(noise,1,axis=0)+np.roll(noise,2,axis=0))/3
    paper = np.array([145.,13.,43.])+grain[:,:,None]*1.8
    Image.fromarray(np.uint8(np.clip(128+grain*10,0,255))).save(out/'textures/paper_bump.png')
    Image.fromarray(np.uint8(np.clip(paper,0,255))).save(out/'textures/box_top.png')
    # Remove the photographed cut-out/flap from the rear albedo: those are now
    # geometry. Keep the real rear print below it, with a soft paper-color join.
    rear = np.array(Image.open(out/'textures/box_back.png').convert('RGB')).astype(float)
    blur = np.array(Image.fromarray(np.uint8(rear)).filter(ImageFilter.GaussianBlur(22))).astype(float)
    base = np.median(rear[280:380,80:220],axis=(0,1))
    gray=rear.mean(axis=2); low=blur.mean(axis=2)
    ink=np.clip((gray-low-4)/30,0,1)
    ink[:380]=0
    clean=np.array(Image.fromarray(np.uint8(np.clip(paper,0,255))).resize((rear.shape[1],rear.shape[0]))).astype(float)
    clean[int(len(clean)*.92):]=[161,101,18]
    rear=clean*(1-ink[:,:,None])+np.array([219,207,204])*ink[:,:,None]
    # The rear reference is steeply foreshortened. Reuse the identical real
    # university mark from the sharper front photograph, without inventing type.
    front=np.asarray(Image.open(out/'textures/box_front.png').convert('RGB')).astype(float)
    logo=front[800:928,295:480]
    mask=np.clip((np.minimum(logo[:,:,1],logo[:,:,2])-.4*logo[:,:,0]-15)/85,0,1)
    mask=np.asarray(Image.fromarray(np.uint8(mask*255)).resize((280,194),Image.Resampling.LANCZOS))/255
    rear[395:670]=clean[395:670]
    patch=rear[430:624,244:524]
    rear[430:624,244:524]=patch*(1-mask[:,:,None])+np.array([220,213,209])*mask[:,:,None]
    Image.fromarray(np.uint8(np.clip(rear,0,255))).save(out/'textures/box_back.png')
    # Flaps and tongue use unprinted coated board, rather than repeating a
    # photograph of the lid's finger notch on every folding surface.
    Image.fromarray(np.uint8(np.clip(paper,0,255))).save(out/'textures/box_board.png')
    core = np.array([193.,183.,173.])+grain[:,:,None]*2.1
    Image.fromarray(np.uint8(np.clip(core,0,255))).save(out/'textures/paper_edge.png')
    inner = np.array([199.,192.,190.])+grain[:,:,None]*1.8
    Image.fromarray(np.uint8(np.clip(inner,0,255))).save(out/'textures/paper_inner.png')


def build_carton(asset, source, out, Mesh, triangulate, tube, ellipsoid):
    """Return a carton subtree, cord endpoint constraints, and build metadata."""
    clean_paper_textures(out)
    for name in ['box_board','paper_edge']:
        ET.SubElement(asset,'texture',name='t_'+name,type='2d',file=name+'.png')
        ET.SubElement(asset,'material',name='m_'+name,texture='t_'+name,rgba='1 1 1 1')
    ET.SubElement(asset,'material',name='m_crease',rgba='.085 .004 .012 1')
    for old in list(asset.findall('mesh')):
        asset.remove(old)

    box=ET.Element('body',name='box',pos='0 0 0')
    ET.SubElement(box,'freejoint',name='box_free')
    ET.SubElement(box,'inertial',pos='0 0 .137',mass='.080',diaginertia='.00092 .00102 .00057')
    equality=ET.Element('equality')

    def register(mesh):
        mesh.save()
        ET.SubElement(asset,'mesh',name=mesh.name,file=mesh.name+'.obj')
        return mesh.name

    def visual(body, name, material, mesh=None):
        ET.SubElement(body,'geom',name='v_'+name,type='mesh',mesh=mesh or name,
                      material='m_'+material,contype='0',conaffinity='0',group='2')

    def collide(body,name,kind='box',**kwargs):
        ET.SubElement(body,'geom',name='c_'+name,type=kind,group='3',rgba='0 0 0 0',
                      friction='.72 .006 .0008',condim='4',solref='.008 1',
                      solimp='.95 .99 .0006',margin='.00006',**kwargs)

    def slab(name, outline, origin, a, b, thickness, bounds, sides=True):
        points,faces=triangulate(outline)
        origin,a,b=map(lambda x:np.array(x,float),(origin,a,b))
        normal=np.cross(a,b); normal/=np.linalg.norm(normal)
        xmin,ymin,xmax,ymax=bounds
        uv=lambda i:((points[i,0]-xmin)/(xmax-xmin),(points[i,1]-ymin)/(ymax-ymin))
        point=lambda i,s:origin+a*points[i,0]+b*points[i,1]+normal*s*thickness/2
        mesh=Mesh(name)
        for face in faces:
            mesh.tri([point(i,1) for i in face],[uv(i) for i in face])
            mesh.tri([point(i,-1) for i in face[::-1]],[uv(i) for i in face[::-1]])
        for i in range(len(points) if sides else 0):
            j=(i+1)%len(points)
            mesh.tri([point(i,-1),point(j,-1),point(j,1)])
            mesh.tri([point(i,-1),point(j,1),point(i,1)])
        return mesh,points,normal

    def panels(body,name,outlines,origin,a,b,material,bounds,thickness=T,inside='paper_inner',edge_outlines=None):
        outside_mesh,inside_mesh,edges=Mesh(name),Mesh(name+'_inside'),Mesh(name+'_edge')
        origin,a,b=map(lambda x:np.array(x,float),(origin,a,b))
        edge_loops=[]
        for outline in outlines:
            # Panel pieces tile around the cord holes. Their internal sidewalls
            # would overlap and cast dotted seams across a continuous sheet.
            # Only the true boundary loops below receive cut-edge geometry.
            skin,points,normal=slab(name,outline,origin,a,b,thickness,bounds,sides=False)
            outside_mesh.add(skin)
            inner,_,_=slab(name,outline,origin-normal*(thickness/2+.00008),a,b,.00004,bounds,sides=False)
            inside_mesh.add(inner)
            edge_loops.append(points)
        if edge_outlines is not None:
            edge_loops=[np.asarray(points) for points in edge_outlines]
        for points in edge_loops:
            for i,p in enumerate(points):
                q=points[(i+1)%len(points)]
                start,end=origin+a*p[0]+b*p[1],origin+a*q[0]+b*q[1]
                tangent=end-start; tangent/=np.linalg.norm(tangent)
                side=np.cross(tangent,normal)*.000025
                corner=[start-side-normal*thickness/2,start+side-normal*thickness/2,
                        start+side+normal*thickness/2,start-side+normal*thickness/2]
                other=[v+(end-start) for v in corner]
                for j in range(4):
                    k=(j+1)%4
                    edges.tri([corner[j],corner[k],other[k]])
                    edges.tri([corner[j],other[k],other[j]])
                edges.tri([corner[2],corner[1],corner[0]])
                edges.tri([corner[3],corner[2],corner[0]])
                edges.tri([other[0],other[1],other[2]])
                edges.tri([other[0],other[2],other[3]])
        for mesh,mat in [(outside_mesh,material),(inside_mesh,inside),(edges,'paper_edge')]:
            register(mesh); visual(body,mesh.name,mat)
        return outside_mesh

    rect=lambda x0,y0,x1,y1:[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]

    # Preserve the photographed front cut-out and artwork; thin both skins to
    # the same stock as the newly rebuilt carton, keeping its outer face fixed.
    for name,material in [('front','box_front'),('front_inside','paper_inner')]:
        lines=(source/'meshes'/f'{name}.obj').read_text().splitlines()
        result=[]
        for line in lines:
            if line.startswith('v '):
                vertex=[float(v) for v in line.split()[1:4]]
                vertex[1]=-D/2+(vertex[1]+D/2)*T/.0025
                line='v '+fmt(vertex)
            result.append(line)
        (out/'meshes'/f'{name}.obj').write_text('\n'.join(result)+'\n')
        ET.SubElement(asset,'mesh',name=name,file=name+'.obj')
        visual(box,name,material)

    rear_outline=[(-W/2,0),(W/2,0),(W/2,H),(.036,H),(.036,H-NOTCH),
                  (-.036,H-NOTCH),(-.036,H),(-W/2,H)]
    panels(box,'back',[rear_outline],[0,D/2-T/2,0],[-1,0,0],[0,0,1],
           'box_back',(-W/2,0,W/2,H))
    collide(box,'back_wall',pos=fmt([0,D/2-T/2,(H-NOTCH)/2]),size=fmt([W/2,T/2,(H-NOTCH)/2]))
    for sign in [-1,1]:
        collide(box,'back_upper_'+('l' if sign<0 else 'r'),pos=fmt([sign*(W/2+.036)/2,D/2-T/2,H-NOTCH/2]),
                size=fmt([(W/2-.036)/2,T/2,NOTCH/2]))

    # The turned-out white paper lip visible in both the open and closed
    # reference photos belongs to the rear wall, independently of the lid.
    lip=[(-.035,0),(.035,0),(.035,.014),(.031,.018),(-.031,.018),(-.035,.014)]
    angle=math.radians(55)
    panels(box,'rear_lip',[lip],[0,D/2-T/2,H-NOTCH],[1,0,0],[0,math.sin(angle),-math.cos(angle)],
           'paper_inner',(-.035,0,.035,.018),inside='box_board')

    # Side panels are divided around two real circular cord perforations.
    r,zc=.00245,.262
    lo,hi=-D/2+T,D/2-T
    side_pieces=[rect(lo,0,hi,zc-r),rect(lo,zc+r,hi,H),
                 rect(lo,zc-r,-.05-r,zc+r),rect(-.05+r,zc-r,.05-r,zc+r),rect(.05+r,zc-r,hi,zc+r)]
    for center in [-.05,.05]:
        for quadrant in range(4):
            start=quadrant*math.pi/2
            arc=[(center+r*math.cos(t),zc+r*math.sin(t)) for t in np.linspace(start,start+math.pi/2,9)]
            corner=(center+r*(1 if quadrant in [0,3] else -1),zc+r*(1 if quadrant in [0,1] else -1))
            side_pieces.append([corner]+arc)
    for sign,label in [(-1,'left'),(1,'right')]:
        # Use -Y as the horizontal axis on the left so its outer normal is -X.
        outlines=side_pieces if sign>0 else [[(-u,z) for u,z in p] for p in side_pieces]
        panels(box,label,outlines,[sign*(W/2-T/2),0,0],[0,sign,0],[0,0,1],
               'box_side',(lo,0,hi,H),edge_outlines=[rect(lo,0,hi,H)]+[
                   [(center+r*math.cos(t),zc+r*math.sin(t)) for t in np.linspace(0,2*math.pi,33)[:-1]]
                   for center in [-.05,.05]])
        # Three rectangular wall bands preserve both physical cord openings.
        collide(box,label+'_lower',pos=fmt([sign*(W/2-T/2),0,(zc-r)/2]),size=fmt([T/2,(D-2*T)/2,(zc-r)/2]))
        collide(box,label+'_upper',pos=fmt([sign*(W/2-T/2),0,(H+zc+r)/2]),size=fmt([T/2,(D-2*T)/2,(H-zc-r)/2]))
        for i,(a,b) in enumerate([(lo,-.05-r),(-.05+r,.05-r),(.05+r,hi)]):
            collide(box,label+'_bridge_'+str(i),pos=fmt([sign*(W/2-T/2),(a+b)/2,zc]),size=fmt([T/2,(b-a)/2,r]))
    panels(box,'bottom',[rect(-W/2+T,-D/2+T,W/2-T,D/2-T)],
           [0,0,T/2],[1,0,0],[0,-1,0],'box_board',(-W/2,-D/2,W/2,D/2))
    collide(box,'bottom',pos=fmt([0,0,T/2]),size=fmt([W/2-T,D/2-T,T/2]))
    collide(box,'front_wall',pos=fmt([0,-D/2+T/2,H/2]),size=fmt([W/2,T/2,H/2]))

    # Lid with a true semicircular finger cut-out, ivory cut edge and score line.
    radius=.0115
    arc=[(radius*math.cos(t),D+radius*math.sin(t)) for t in np.linspace(0,-math.pi,25)]
    lid_outline=[(-W/2,0),(W/2,0),(W/2,D)]+arc+[(-W/2,D)]
    lid=ET.SubElement(box,'body',name='lid',pos=fmt([0,-D/2,H+T/2+.0008]))
    ET.SubElement(lid,'inertial',pos=fmt([0,D/2,0]),mass='.012',diaginertia='.0000362 .0000485 .0000845')
    ET.SubElement(lid,'joint',name='lid_hinge',type='hinge',axis='1 0 0',range='0 125',damping='.008',frictionloss='.0007',armature='.000002')
    panels(lid,'lid',[lid_outline],[0,0,0],[1,0,0],[0,1,0],'box_top',(-W/2,0,W/2,D))
    collide(lid,'lid_main',pos=fmt([0,(D-radius)/2,0]),size=fmt([W/2,(D-radius)/2,T/2]))
    for sign in [-1,1]:
        collide(lid,'lid_side_'+str(sign),pos=fmt([sign*(W/2+radius)/2,D-radius/2,0]),
                size=fmt([(W/2-radius)/2,radius/2,T/2]))
    for i in range(12):
        x0,x1=np.linspace(-radius,radius,13)[i:i+2]
        y0=D-math.sqrt(max(0,radius*radius-x0*x0)); y1=D-math.sqrt(max(0,radius*radius-x1*x1))
        outline=[(x0,D-radius),(x1,D-radius),(x1,y1),(x0,y0)]
        # At the very center a triangular/zero-height endpoint is sufficient.
        outline=[v for j,v in enumerate(outline) if j==0 or np.linalg.norm(np.array(v)-outline[j-1])>1e-10]
        if len(outline)>2 and np.linalg.norm(np.array(outline[-1])-outline[0])<1e-10: outline.pop()
        if len(outline)<3: continue
        mesh,_,_=slab('lid_contact_'+str(i),outline,[0,0,0],[1,0,0],[0,1,0],T,(-W/2,0,W/2,D))
        register(mesh); collide(lid,'lid_arc_'+str(i),'mesh',mesh=mesh.name)
    crease=tube('lid_score',[(-.105,.0015,T/2+.00003),(.105,.0015,T/2+.00003)],.00013,6)
    register(crease); visual(lid,crease.name,'crease')

    # Independently folding tongue lies INSIDE the rear wall when seated.
    tab=ET.SubElement(lid,'body',name='tuck_tab',pos=fmt([0,D-T-.0005,-.0003]))
    ET.SubElement(tab,'inertial',pos='0 0 -.012',mass='.0016',diaginertia='.00000010 .00000058 .00000048')
    ET.SubElement(tab,'joint',name='tab_hinge',type='hinge',axis='1 0 0',range='-95 100',damping='.00008',frictionloss='.000005',armature='.0000001')
    tongue=[(-.032,0),(.032,0),(.032,.021),(.027,.026),(-.027,.026),(-.032,.021)]
    contact=panels(tab,'tuck_tab',[tongue],[0,0,0],[1,0,0],[0,0,-1],
                   'box_board',(-.032,0,.032,.026),thickness=.00085)
    collide(tab,'lid_tab','mesh',mesh=contact.name)
    score=tube('tab_score',[(-.030,0,-.001),(.030,0,-.001)],.00010,6)
    register(score); visual(tab,score.name,'crease')

    fw,fd=.067,D/2-T-.004
    for sign,label,axis in [(-1,'left','0 -1 0'),(1,'right','0 1 0')]:
        flap=ET.SubElement(box,'body',name='flap_'+label,pos=fmt([sign*(W/2-T/2),0,H-T/2-.0004]))
        ET.SubElement(flap,'inertial',pos=fmt([-sign*fw/2,0,0]),mass='.0045',diaginertia='.000013 .0000018 .0000148')
        ET.SubElement(flap,'joint',name='flap_'+('l' if sign<0 else 'r')+'_hinge',type='hinge',axis=axis,range='0 110',damping='.005',frictionloss='.0004',armature='.000001')
        poly=[(0,-fd),(fw-.006,-fd+.010),(fw,-fd+.016),(fw,fd-.016),(fw-.006,fd-.010),(0,fd)]
        poly=[(-sign*x,y) for x,y in poly]
        mesh=panels(flap,'flap_'+label,[poly],[0,0,0],[1,0,0],[0,1,0],
                    'box_board',(-fw,-fd,fw,fd))
        collide(flap,'flap_'+label,'mesh',mesh=mesh.name)

    # Red paper reinforcement rings, actual cord-through-wall stems and knots.
    fittings=Mesh('cord_fittings'); knots=Mesh('cord_knots')
    for sign in [-1,1]:
        for yy in [-.05,.05]:
            for face in [-1,1]:
                xx=sign*(W/2-T/2+face*T/2+face*.00008)
                ring=[(xx,yy+.0032*math.cos(t),zc+.0032*math.sin(t)) for t in np.linspace(0,2*math.pi,33)]
                fittings.add(tube('rim',ring,.00034,6))
            stem=[(sign*x,yy,zc) for x in np.linspace(.1068,.1125,12)]
            knots.add(tube('stem',stem,.0016,8))
            for loop in [0,1]:
                path=[(sign*(.1064+.0010*math.sin(2*t)),yy+.0022*math.cos(t),zc+.0022*math.sin(t)+loop*.0011) for t in np.linspace(0,2*math.pi,41)]
                knots.add(tube('knot',path,.00070,6))
            collide(box,'knot_'+str(sign)+'_'+str(yy),'sphere',pos=fmt([sign*.1064,yy,zc]),size='.0027')
    register(fittings); visual(box,fittings.name,'box_board')
    register(knots); visual(box,knots.name,'rope')

    # Equal-arclength samples and parallel-transport frames avoid the old flat
    # X/Z spiral. Each handle is a two-ended, articulated 10-link cord loop.
    t=np.linspace(0,math.pi,1501)
    curve=np.stack([.1125+.018*np.sin(t),.05*np.cos(t),zc-.061*np.sin(t)],axis=1)
    distance=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(curve,axis=0),axis=1))])
    samples=np.array([np.interp(np.linspace(0,distance[-1],CORD_LINKS+1),distance,curve[:,axis]) for axis in range(3)]).T
    rope_lengths=[]
    for sign,label in [(-1,'l'),(1,'r')]:
        points=samples.copy(); points[:,0]*=sign
        previous_body,previous_rotation,previous_point=box,np.eye(3),np.zeros(3)
        normal=None; arc_length=0
        for i,(start,end) in enumerate(zip(points,points[1:])):
            vector=end-start; length=np.linalg.norm(vector); tangent=vector/length
            if normal is None:
                normal=np.cross(tangent,[1.,0,0]); normal/=np.linalg.norm(normal)
            else:
                normal=normal-tangent*np.dot(normal,tangent); normal/=np.linalg.norm(normal)
            binormal=np.cross(tangent,normal)
            rotation=np.stack([normal,binormal,tangent],axis=1)
            relative_position=previous_rotation.T@(start-previous_point)
            relative_rotation=previous_rotation.T@rotation
            body=ET.SubElement(previous_body,'body',name=f'rope_{label}_{i:02}',pos=fmt(relative_position),quat=fmt(rotation_quaternion(relative_rotation)))
            mass=.003/CORD_LINKS
            inertia_xy=mass*(3*.0017**2+length**2)/12
            ET.SubElement(body,'inertial',pos=fmt([0,0,length/2]),mass=str(mass),diaginertia=fmt([inertia_xy,inertia_xy,mass*.0017**2/2]))
            ET.SubElement(body,'joint',name=f'rope_{label}_{i:02}_bend',type='ball',damping='.000008',stiffness='.000008',armature='.00000005',limited='true',range='0 100')
            rope=Mesh(f'rope_{label}_{i:02}')
            z=np.linspace(-.0003,length+.0003,34)
            for strand in range(3):
                phase=2*math.pi*(arc_length+z)/.005+strand*2*math.pi/3
                strand_points=np.stack([.00095*np.cos(phase),.00095*np.sin(phase),z],axis=1)
                rope.add(tube('strand',strand_points,.00072,7))
                # Fine yarn ridges make the plait legible in a close view.
                for yarn in range(2):
                    fine=phase*3+yarn*math.pi
                    yarn_points=strand_points+np.stack([.00058*np.cos(fine),.00058*np.sin(fine),np.zeros_like(z)],axis=1)
                    rope.add(tube('yarn',yarn_points,.00013,4))
            register(rope); visual(body,rope.name,'rope')
            collide(body,f'rope_{label}_{i:02}','capsule',pos=fmt([0,0,length/2]),size=fmt([.00165,length/2]))
            if i==CORD_LINKS//2:
                ET.SubElement(body,'site',name=f'rope_{label}_grasp',pos=fmt([0,0,length/2]),size='.001',rgba='0 0 0 0')
            if i==CORD_LINKS-1:
                ET.SubElement(body,'site',name=f'rope_{label}_end',pos=fmt([0,0,length]),size='.001',rgba='0 0 0 0')
            previous_body,previous_rotation,previous_point=body,rotation,start
            arc_length+=length
        ET.SubElement(box,'site',name=f'rope_{label}_anchor',pos=fmt(points[-1]),size='.001',rgba='0 0 0 0')
        ET.SubElement(equality,'connect',name=f'rope_{label}_tie',site1=f'rope_{label}_end',site2=f'rope_{label}_anchor',solref='.004 1',solimp='.999 .9999 .0001')
        rope_lengths.append(arc_length)

    return box,equality,{'stockThickness':T,'cordLinksPerHandle':CORD_LINKS,
                         'cordLengths':rope_lengths,'tongueLength':.026,
                         'rearCutoutWidth':.072,'rearCutoutDepth':NOTCH,
                         'thumbNotchRadius':radius}
