"""Evidence for the closure review; compares preserved deliveries to runtime assets."""
from pathlib import Path
import hashlib
import json
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'RedBirdie_Asset'
CURRENT = ROOT / 'public/assets/red-birdie'
PARTS = [mesh.get('name') for mesh in ET.parse(SOURCE/'mujoco/box.xml').getroot().findall('asset/mesh')]


def mesh_info(path):
    content = path.read_bytes()
    lines = content.decode().splitlines()
    vertices = [[float(x) for x in line.split()[1:4]] for line in lines if line.startswith('v ')]
    return {
        'sha256': hashlib.sha256(content).hexdigest(),
        'triangles': sum(line.startswith('f ') for line in lines),
        'uniqueAxisCoordinateCounts':[len({v[i] for v in vertices}) for i in range(3)],
        'rawBoundsM': [[min(v[i] for v in vertices) for i in range(3)],
                       [max(v[i] for v in vertices) for i in range(3)]],
    }


comparisons=[]
for name in PARTS:
    old = mesh_info(SOURCE/'meshes'/f'{name}.obj')
    new = mesh_info(CURRENT/'meshes'/f'{name}.obj')
    comparisons.append({'part':name,'sameRawMesh':old['sha256']==new['sha256'],
                        'original':old,'current':new})

old = ET.parse(SOURCE/'mujoco/box.xml').getroot()
new = ET.parse(CURRENT/'box.xml').getroot()
box = new.find('worldbody/body')
lid = next(body for body in box.findall('body') if body.get('name')=='lid')
tab = next(g for g in lid.findall('geom') if g.get('name')=='c_lid_tab')
rear = next(g for g in box.findall('geom') if g.get('name')=='c_back_wall')
vec = lambda element,attribute: [float(x) for x in element.get(attribute).split()]
tab_near = vec(lid,'pos')[1] + vec(tab,'pos')[1] - vec(tab,'size')[1]
rear_far = vec(rear,'pos')[1] + vec(rear,'size')[1]
metadata = json.loads((CURRENT/'metadata.json').read_text())
report = {
    'reviewedBaselineCommit':'858667019230e908b465effcad0c8e484404f0bf',
    'scale':metadata['sceneScale'],
    'comparisons':comparisons,
    'closure':{
        'referencePhotos':['51261795720039_.pic.jpg','51271795720040_.pic.jpg'],
        'referenceFeatures':['semicircular thumb notch at the lid edge',
                             'central cut-out at the upper rear wall',
                             'folded paper tongue and visible inner paper edge'],
        'lidAndRearAreUncutCuboids':all(mesh_info(CURRENT/'meshes'/f'{name}.obj')['uniqueAxisCoordinateCounts']==[2,2,2] for name in ['lid','back']),
        'tabIsFixedToLid':True,
        'separateTabJoint':False,
        'receivingSlotGeometry':False,
        'closedTabToRearWallClearanceM':round(tab_near-rear_far,9),
        'originalClosedClearanceM':0.00125,
        'originalPositionActuators':len(old.findall('actuator/*')),
        'currentPositionActuators':len(new.findall('actuator/*')),
        'topTextureDirectionCorrectedThisRevision':True,
        'textureDoesNotReplaceCutGeometry':True,
        'rearPhotoContainsBakedFoldAndCutoutAppearance':True,
        'assessment':'Presentation opening is servo-driven. No reconstructed paper interlock, release threshold or insertion task is implemented.',
    },
    'assessment':{
        'clearImprovements':['web texture/UV support','multi-angle eye and belly geometry',
                             'braided visual handles','stable separate task objects and tested reset'],
        'inheritedCapabilities':['the supplied scene.xml already had separate box and plush free bodies',
                                 'the prototype already had lid and two flap hinges'],
        'notEstablished':['overall photographic superiority','closure reconstruction',
                          'robotic latch unlocking or insertion performance'],
        'visualTradeoff':'Original front photo texture retains more photographed pile/embroidery detail; the new geometric eyes and cloth remain stylized. Preview lighting differs, so no numerical image-fidelity score is assigned.',
    },
}
output = ROOT/'docs/red-birdie-closure-audit.json'
output.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'evidence':str(output),'sameMeshes':[row['part'] for row in comparisons if row['sameRawMesh']],
                  'closedClearanceM':report['closure']['closedTabToRearWallClearanceM'],
                  'sceneScale':metadata['sceneScale']},indent=2))
