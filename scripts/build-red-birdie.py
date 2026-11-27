"""Rebuild the photo-referenced task asset. Requires NumPy and Pillow only.

The two original deliveries are kept untouched at the project root. Output is
in public/assets/red-birdie. All dimensions below are estimates in metres.
"""
from pathlib import Path
import json
import math
import shutil
import copy
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'RedBirdie_Asset'
OUT = ROOT / 'public/assets/red-birdie'
SCENE_SCALE = 0.90
for folder in ['meshes', 'textures']:
    (OUT / folder).mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(202211)


class Mesh:
    def __init__(self, name):
        self.name, self.vertices, self.uv, self.faces = name, [], [], []

    def tri(self, points, uv=((0, 0), (1, 0), (0, 1))):
        index = len(self.vertices)
        self.vertices.extend(points)
        self.uv.extend(uv)
        self.faces.append((index, index + 1, index + 2))

    def add(self, other):
        index = len(self.vertices)
        self.vertices.extend(other.vertices)
        self.uv.extend(other.uv)
        self.faces.extend(tuple(index + v for v in face) for face in other.faces)

    def save(self):
        with (OUT / 'meshes' / f'{self.name}.obj').open('w') as stream:
            stream.write('# metres, Z up, front -Y; photo-referenced reconstruction\n')
            for vertex in self.vertices:
                stream.write('v %.7f %.7f %.7f\n' % tuple(vertex))
            for uv in self.uv:
                stream.write('vt %.7f %.7f\n' % tuple(uv))
            for face in self.faces:
                stream.write('f ' + ' '.join(f'{v+1}/{v+1}' for v in face) + '\n')
        return self.name


def ellipsoid(name, center, radii, lat=32, lon=64, tilt=0, lower_power=1):
    mesh = Mesh(name)
    center, radii = np.array(center), np.array(radii)
    angle = math.radians(tilt)
    rotation = np.array([[math.cos(angle), 0, math.sin(angle)], [0, 1, 0], [-math.sin(angle), 0, math.cos(angle)]])

    def point(i, j):
        theta, phi = math.pi * i / lat, 2 * math.pi * (j / lon - .5)
        radius = math.sin(theta)**(lower_power if theta>math.pi/2 else 1)
        unit = np.array([radius*math.sin(phi), -radius*math.cos(phi), math.cos(theta)])
        return center + rotation @ (radii * unit)

    for i in range(lat):
        for j in range(lon):
            ids = [(i,j), (i+1,j), (i+1,j+1), (i,j+1)]
            triangles = [(0,1,2)] if i == 0 else [(0,1,3)] if i == lat-1 else [(0,1,2),(0,2,3)]
            for face in triangles:
                coords = [ids[k] for k in face]
                mesh.tri([point(*coord) for coord in coords], [(b/lon, 1-a/lat) for a,b in coords])
    return mesh


def polygon_triangles(points):
    points = np.array(points, dtype=float)
    cross = lambda a,b: a[0]*b[1]-a[1]*b[0]
    if sum(cross(a,b) for a,b in zip(points, np.roll(points,-1,axis=0))) < 0:
        points = points[::-1]
    remaining = list(range(len(points)))
    result = []
    while len(remaining) > 3:
        for j,b in enumerate(remaining):
            a,c = remaining[j-1], remaining[(j+1)%len(remaining)]
            if cross(points[b]-points[a],points[c]-points[b]) <= 1e-12:
                continue
            def inside(p):
                return all(cross(v-u,p-u) >= -1e-12 for u,v in [(points[a],points[b]),(points[b],points[c]),(points[c],points[a])])
            if any(inside(points[k]) for k in remaining if k not in [a,b,c]):
                continue
            result.append((a,b,c))
            remaining.pop(j)
            break
        else:
            raise ValueError('Could not triangulate felt outline')
    return points, result + [tuple(remaining)]


def felt(name, outline, origin=(0,0,0), basis=((1,0,0),(0,0,1)), thickness=.0018):
    points, faces = polygon_triangles(outline)
    a,b = np.array(basis[0], dtype=float), np.array(basis[1], dtype=float)
    normal = np.cross(a,b); normal /= np.linalg.norm(normal)
    def point(index, side):
        x,y = points[index]
        return np.array(origin)+a*x+b*y+normal*side*thickness/2
    bounds = np.ptp(points, axis=0)
    uv = (points-points.min(axis=0))/bounds
    mesh = Mesh(name)
    for face in faces:
        mesh.tri([point(i,1) for i in face], [uv[i] for i in face])
        mesh.tri([point(i,-1) for i in face[::-1]], [uv[i] for i in face[::-1]])
    for i in range(len(points)):
        j = (i+1)%len(points)
        mesh.tri([point(i,1),point(j,-1),point(j,1)])
        mesh.tri([point(i,1),point(i,-1),point(j,-1)])
    return mesh


def tube(name, points, radius, segments=8):
    points = np.array(points)
    mesh, rings = Mesh(name), []
    for i,p in enumerate(points):
        tangent = points[min(i+1,len(points)-1)]-points[max(0,i-1)]
        tangent /= np.linalg.norm(tangent)
        ref = np.array([0.,0.,1.]) if abs(tangent[2]) < .9 else np.array([1.,0.,0.])
        a = np.cross(tangent,ref); a /= np.linalg.norm(a)
        b = np.cross(tangent,a)
        rings.append([p+radius*(a*math.cos(j*2*math.pi/segments)+b*math.sin(j*2*math.pi/segments)) for j in range(segments)])
    for i in range(len(points)-1):
        for j in range(segments):
            k=(j+1)%segments
            mesh.tri([rings[i][j],rings[i][k],rings[i+1][k]])
            mesh.tri([rings[i][j],rings[i+1][k],rings[i+1][j]])
    for j in range(segments):
        k=(j+1)%segments
        mesh.tri([points[0],rings[0][k],rings[0][j]])
        mesh.tri([points[-1],rings[-1][j],rings[-1][k]])
    return mesh


# Preserve the actual printed carton artwork and accurate cut-out geometry.
model = ET.parse(SOURCE/'mujoco/box.xml').getroot()
asset = model.find('asset')
for mesh in asset.findall('mesh'):
    shutil.copy2(SOURCE/'meshes'/mesh.attrib['file'], OUT/'meshes'/mesh.attrib['file'])
for texture in asset.findall('texture'):
    shutil.copy2(SOURCE/'textures'/texture.attrib['file'], OUT/'textures'/texture.attrib['file'])

# Real photo logo on a separately padded belly, without projecting eyes or
# background shadows onto the entire body. The rest is clean textile shading.
photo = Image.open(ROOT/'redbird/51281795720041_.pic.jpg').convert('RGB').transpose(Image.Transpose.ROTATE_270).resize((600,800))
ph = np.asarray(photo)
height,width = 512,1024
theta = (np.arange(height)+.5)/height*math.pi
phi = ((np.arange(width)+.5)/width-.5)*2*math.pi
x = np.sin(theta[:,None])*np.sin(phi[None,:])
z = np.cos(theta[:,None])+np.zeros((height,width))
sample_x = np.clip(np.rint(313+x*110).astype(int),0,599)
sample_y = np.clip(np.rint(493-z*108).astype(int),0,799)
sample = ph[sample_y,sample_x].astype(float)
ink = np.clip((170-sample.mean(axis=2))/70,0,1)
ink *= (sample_x>238)&(sample_x<388)&(sample_y>429)&(sample_y<533)&(np.cos(phi)[None,:]>.45)
grain = rng.normal(0,1.8,(height,width,1))
belly = np.full((height,width,3),238.)+grain
belly = belly*(1-ink[:,:,None])+np.array([21,43,49])*ink[:,:,None]
Image.fromarray(np.uint8(np.clip(belly,0,255))).save(OUT/'textures/belly.png')

# Small, tileable fiber maps: color variation is separate from lighting.
for name, color in [('fabric_red',(164,7,35)),('fabric_gold',(166,117,47)),('felt_orange',(220,80,24)),('fabric_white',(238,237,233))]:
    size=512
    noise=rng.normal(0,1,(size,size))
    fibers=sum(np.roll(noise,i,axis=0) for i in range(7))/7
    values=np.array(color)+fibers[:,:,None]*11+noise[:,:,None]*1.6
    Image.fromarray(np.uint8(np.clip(values,0,255))).save(OUT/'textures'/f'{name}.png')
    bump=np.uint8(np.clip(128+fibers*45+noise*9,0,255))
    Image.fromarray(bump).save(OUT/'textures'/f'{name}_bump.png')

parts=[]
def add(mesh, material):
    mesh.save()
    parts.append((mesh.name,material))

add(ellipsoid('body',(0,-.002,.115),(.084,.060,.101),48,96,lower_power=.55),'fabric_red')
add(ellipsoid('belly',(0,-.048,.094),(.058,.021,.054),40,80),'belly')
wings=Mesh('wings')
wing_specs=[]
for sign in [-1,1]:
    for xx,zz,radii,tilt in [(.077,.139,(.023,.025,.025),-16),(.084,.113,(.021,.024,.024),3),(.078,.089,(.022,.024,.025),19)]:
        center=(sign*xx,-.005,zz+.010)
        wings.add(ellipsoid('lobe',center,radii,22,40,tilt*sign))
        wing_specs.append((center,radii))
add(wings,'fabric_red')
feet=Mesh('feet')
seams=Mesh('toe_seams')
for sign in [-1,1]:
    feet.add(ellipsoid('foot',(sign*.046,-.034,.018),(.029,.029,.018),24,48))
    for dx in [-.013,0,.013]:
        feet.add(ellipsoid('toe',(sign*.046+dx,-.048,.019),(.0115,.020,.016),18,32))
    for dx in [-.0065,.0065]:
        pts=[(sign*.046+dx,-.067+q*.012,.020+math.sin(q*math.pi/2)*.012) for q in np.linspace(0,1,12)]
        seams.add(tube('stitch',pts,.00032,6))
add(feet,'fabric_gold')
add(seams,'toe_thread')
add(ellipsoid('beak',(0,-.062,.162),(.0085,.007,.0065),24,40),'fabric_red')
for label,radii,y,material in [('eye_white',(.0155,.0045,.019),-.049,'fabric_white'),('eye_blue',(.0132,.0038,.0169),-.052,'eye_blue'),('eye_black',(.0107,.0033,.014),-.0546,'eye_black')]:
    eyes=Mesh(label)
    for sign in [-1,1]:
        eyes.add(ellipsoid('eye',(sign*.026,y,.175),radii,28,48,sign*18))
    add(eyes,material)
glints=Mesh('eye_stitches')
for sign in [-1,1]:
    glints.add(ellipsoid('stitch',(sign*.034,-.0581,.180),(.0042,.0008,.0013),12,24,sign*20))
add(glints,'fabric_white')
crest_pixels=[(223,94),(243,111),(257,137),(265,167),(270,208),(277,229),(299,195),(300,230),(320,200),(324,233),(346,201),(349,224),(341,251),(321,258),(277,254),(258,244),(249,217),(247,166),(239,129)]
outline=[((x-300)*.00043,.208+(250-z)*.00043) for x,z in crest_pixels]
add(felt('crest',outline,origin=(0,-.004,0)),'felt_orange')
tail=[(-.023,0),(-.037,.019),(-.033,.030),(-.021,.023),(-.026,.048),(-.006,.030),(.008,.061),(.011,.035),(.039,.065),(.031,.036),(.043,.042),(.028,.015),(.013,0)]
add(felt('tail',tail,origin=(0,.038,.047),basis=((1,0,0),(0,.92,-.3919))),'felt_orange')
back_pts=[(0,.058*math.sin(q)-.002,.119+.094*math.cos(q)) for q in np.linspace(.12,math.pi-.15,55)]
add(tube('back_seam',back_pts,.00022,6),'red_thread')

# Short individual pile fibers soften silhouettes; no collision or extra bodies.
fur=Mesh('fur')
for center,radii,count in [((0,-.002,.115),(.084,.060,.101),6500)]+[(c,r,450) for c,r in wing_specs]:
    for _ in range(count):
        direction=rng.normal(size=3); direction/=np.linalg.norm(direction)
        if count==6500 and direction[2]<0:
            radius=np.linalg.norm(direction[:2])
            direction[:2]*=radius**(-.45)
        point=np.array(center)+np.array(radii)*direction
        if direction[1]<-.25 and abs(point[0])<.067:
            if (point[0]/.063)**2+((point[2]-.094)/.059)**2<1.08 or point[2]>.152:
                continue
        normal=direction/np.array(radii); normal/=np.linalg.norm(normal)
        tangent=np.cross(normal,[0,0,1.])
        if np.linalg.norm(tangent)<.01: tangent=np.cross(normal,[1.,0,0])
        tangent/=np.linalg.norm(tangent)
        length=rng.uniform(.0006,.00125)
        tip=point+normal*length+np.array([0,0,-length*.3])
        width=.00007
        fur.tri([point-tangent*width,point+tangent*width,tip], [(0,0),(1,0),(.5,1)])
add(fur,'fabric_red')

# Braided, hanging rope handles replace the smooth plastic-looking tubes.
for side,sign in [('left',-1),('right',1)]:
    rope=Mesh(f'rope_{side}')
    t=np.linspace(0,math.pi,80)
    center=np.array([(sign*(.112+.018*math.sin(q)),.050*math.cos(q),.262-.061*math.sin(q)) for q in t])
    for strand in range(3):
        phase=t*34+strand*2*math.pi/3
        pts=center+np.stack([np.cos(phase)*.0009,np.zeros_like(t),np.sin(phase)*.0009],axis=1)
        rope.add(tube('strand',pts,.0009,6))
    rope.save()

# Compile a clean asset-only MJCF: two separate free roots, articulated carton.
result=ET.Element('mujoco',model='photo_referenced_red_birdie')
ET.SubElement(result,'compiler',angle='degree',meshdir='meshes',texturedir='textures',inertiafromgeom='false')
result.append(asset)
for name, material in parts:
    ET.SubElement(asset,'mesh',name=name,file=name+'.obj')
for name in ['fabric_red','fabric_gold','felt_orange','fabric_white','belly']:
    ET.SubElement(asset,'texture',name='t_'+name,type='2d',file=name+'.png')
    ET.SubElement(asset,'material',name='m_'+name,texture='t_'+name,rgba='1 1 1 1',specular='.05',shininess='.1')
for name,color in [('eye_blue','.008 .35 .70 1'),('eye_black','.001 .002 .003 1'),('toe_thread','.20 .10 .025 1'),('red_thread','.19 .002 .015 1'),('window','1 1 1 .10')]:
    ET.SubElement(asset,'material',name='m_'+name,rgba=color)
world=ET.SubElement(result,'worldbody')
box=model.find('worldbody/body')
box.set('name','box'); box.set('pos','0 0 0')
box.find('freejoint').set('name','box_free')
for body in box.findall('body'):
    body.set('name',{'flap_l':'flap_left','flap_r':'flap_right'}.get(body.get('name'),body.get('name')))
    joint=body.find('joint')
    joint.set('damping','.012'); joint.set('frictionloss','.0015')
for geom in box.iter('geom'):
    if geom.get('group')=='3':
        geom.set('solref','.008 1'); geom.set('margin','.0001')
# A thin clear PET sheet is part of the carton, not a third task object.
ET.SubElement(box,'geom',name='v_window',type='box',pos='0 -.0944 .205',size='.074 .00005 .082',material='m_window',contype='0',conaffinity='0',group='2')
world.append(box)
plush=ET.SubElement(world,'body',name='plush',pos='0 -.013 .0033')
ET.SubElement(plush,'freejoint',name='plush_free')
ET.SubElement(plush,'inertial',pos='0 -.004 .11',mass='.17',diaginertia='.00085 .00096 .00065')
for name,material in parts:
    ET.SubElement(plush,'geom',name='v_'+name,type='mesh',mesh=name,material='m_'+material,contype='0',conaffinity='0',group='2')
for name,pos,size in [('core','0 -.002 .119','.080 .055 .091'),('wing_left','-.081 -.005 .124','.021 .022 .047'),('wing_right','.081 -.005 .124','.021 .022 .047'),('foot_left','-.046 -.040 .018','.028 .027 .018'),('foot_right','.046 -.040 .018','.028 .027 .018')]:
    ET.SubElement(plush,'geom',name='c_'+name,type='ellipsoid',pos=pos,size=size,group='3',rgba='0 0 0 0',friction='.9 .02 .002',condim='4',solref='.008 1',solimp='.95 .99 .001',margin='.0001')
# The compressed underside provides a broad support patch rather than letting
# a rigid approximation of the soft toy balance on its two forward toes.
ET.SubElement(plush,'geom',name='c_soft_base',type='box',pos='0 0 .014',size='.048 .034 .014',group='3',rgba='0 0 0 0',friction='.9 .02 .002',condim='4',solref='.008 1',solimp='.95 .99 .001',margin='.0001')
actuators=ET.SubElement(result,'actuator')
for name,joint,limit in [('lid_servo','lid_hinge','2.18166'),('left_flap_servo','flap_l_hinge','1.91986'),('right_flap_servo','flap_r_hinge','1.91986')]:
    ET.SubElement(actuators,'position',name=name,joint=joint,kp='.35',kv='.035',ctrlrange='0 '+limit,forcerange='-.15 .15')

# Scale in model coordinates, leaving the table and world placement untouched.
# Meshes, colliders, hinges, contact margins and COMs must all agree. Preserve
# density (mass s^3, inertia s^5) and scale hinge torques/gains by s^4.
def scaled(value, factor):
    return ' '.join(f'{float(v)*factor:.10g}' for v in value.split())

for element in result.iter():
    if element.tag == 'mesh':
        element.set('scale', scaled(element.get('scale', '1 1 1'), SCENE_SCALE))
    if element.tag in ['body', 'geom', 'joint', 'site', 'inertial']:
        for attribute in ['pos', 'fromto']:
            if attribute in element.attrib:
                element.set(attribute, scaled(element.get(attribute), SCENE_SCALE))
    if element.tag == 'geom':
        for attribute in ['size', 'margin', 'gap']:
            if attribute in element.attrib:
                element.set(attribute, scaled(element.get(attribute), SCENE_SCALE))
        if 'friction' in element.attrib:
            values=element.get('friction').split()
            element.set('friction', values[0]+' '+scaled(' '.join(values[1:]),SCENE_SCALE))
        if 'solimp' in element.attrib:
            values=element.get('solimp').split()
            values[2]=scaled(values[2],SCENE_SCALE)
            element.set('solimp',' '.join(values))
    if element.tag == 'inertial':
        element.set('mass', scaled(element.get('mass'), SCENE_SCALE**3))
        for attribute in ['diaginertia','fullinertia']:
            if attribute in element.attrib:
                element.set(attribute, scaled(element.get(attribute),SCENE_SCALE**5))
    if element.tag == 'joint':
        for attribute in ['damping','frictionloss','armature']:
            if attribute in element.attrib:
                element.set(attribute, scaled(element.get(attribute),SCENE_SCALE**(5 if attribute=='armature' else 4)))
    if element.tag == 'position':
        for attribute in ['kp','kv','forcerange']:
            if attribute in element.attrib:
                element.set(attribute, scaled(element.get(attribute),SCENE_SCALE**4))
ET.indent(result,space='  ')
ET.ElementTree(result).write(OUT/'task.xml',encoding='utf-8',xml_declaration=True)
# Separate submodels avoid importing carton actuators into the plush attachment.
for selected in ['box', 'plush']:
    submodel=copy.deepcopy(result)
    for body in list(submodel.find('worldbody')):
        if body.get('name') != selected: submodel.find('worldbody').remove(body)
    if selected == 'plush': submodel.remove(submodel.find('actuator'))
    ET.ElementTree(submodel).write(OUT/f'{selected}.xml',encoding='utf-8',xml_declaration=True)
(OUT/'metadata.json').write_text(json.dumps({'units':'metres','estimatedDimensions':True,'nominalBoxDimensions':[.22,.19,.32],'sceneScale':SCENE_SCALE,'boxDimensions':[round(v*SCENE_SCALE,6) for v in [.22,.19,.32]],'twoFreeBodies':['package_box','toy_plush'],'initialState':'closed box, plush inside','sources':['User-supplied redbird photographs','User-supplied RedBirdie_Asset carton artwork and cut-out mesh'],'reconstruction':'Rounded body and padded belly; separate 3D eye rings; feather lobes; toe seams; two-sided felt crest/tail; short pile fibers; braided handles. Carton lid, tuck tab, rear wall and folding-flap topology are inherited from the supplied prototype; the closure is not a reconstructed mechanical latch.'},indent=2)+'\n')
print(f'Built {len(parts)} plush meshes and articulated carton in {OUT}')
