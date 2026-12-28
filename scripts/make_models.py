"""Build the two optical toys. Run with Blender 5: blender -b -t 4 -P scripts/make_models.py"""
import bpy
from math import tau, sin, cos
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/models'
OUT.mkdir(parents=True, exist_ok=True)
D = json.loads((ROOT / 'src/core/dimensions.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

def material(name, color, metal=0, rough=.46):
    m = bpy.data.materials.new(name)
    rgb = tuple((int(color[i:i+2], 16) / 255) ** 2.2 for i in (0, 2, 4))
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    return m

gold = material('Brass', 'f5b648', .68, .25)
bright = material('Polish', 'ffd777', .58, .21)
rim = material('Aged gold', 'b86d28', .48, .33)
sepia = material('Walnut', '6a3020', .13, .4)
red = material('Vermilion enamel', 'd33c25', .18, .29)
deep = material('Cherry', '8a211c', .2, .31)
ink = material('Midnight enamel', '142b3c', .13, .35)
teal = material('Lagoon', '167774', .16, .3)
cream = material('Parchment', 'ffe1a1', 0, .64)
dark = material('Slot', '381918')
disc_art = material('DiscArt', 'ffffff', 0, .71)
inside = material('DrumArt', 'ffffff', 0, .66)
outside = material('DrumCover', 'ffffff', .07, .46)

class Part:
    """Local space in units of the radius. UVs below have the origin at the top left."""
    def __init__(self, name):
        self.name = name
        self.verts, self.faces, self.mats, self.mat_ids, self.smooth, self.uv = [], [], [], [], [], []
        self.lookup = {}

    def index(self, pos):
        key = tuple(round(x, 7) for x in pos)
        if key not in self.lookup:
            self.lookup[key] = len(self.verts)
            self.verts.append(pos)
        return self.lookup[key]

    def face(self, points, mat, coords=None, smooth=False):
        if mat not in self.mats:
            self.mats.append(mat)
        ids, uv = [], []
        for i, point in enumerate(points):
            idx = self.index(point)
            if idx not in ids:
                ids.append(idx)
                uv.append(coords[i] if coords else (0., 0.))
        if len(ids) < 3:
            return
        self.faces.append(ids)
        self.uv.extend(uv)
        self.mat_ids.append(self.mats.index(mat))
        self.smooth.append(smooth)

    def turn(self, profile, mat, origin=(0,0,0), axis='z', steps=80):
        def point(radius, h, angle):
            x, y, z = origin
            if axis == 'front':
                return (x+radius*cos(angle), y-h, z+radius*sin(angle))
            return (x+radius*cos(angle), y+radius*sin(angle), z+h)
        for k in range(steps):
            a, b = tau*k/steps, tau*(k+1)/steps
            for (r,h),(u,v) in zip(profile,profile[1:]):
                self.face([point(r,h,a),point(r,h,b),point(u,v,b),point(u,v,a)],mat,smooth=True)

    def finish(self, group):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts,[],self.faces)
        for mat in self.mats:
            mesh.materials.append(mat)
        uv = mesh.uv_layers.new(name='Artwork')
        for i, (u,v) in enumerate(self.uv):
            uv.data[i].uv = (u,1-v)
        for face, idx, smooth in zip(mesh.polygons, self.mat_ids, self.smooth):
            face.material_index = idx
            face.use_smooth = smooth
        mesh.update()
        obj = bpy.data.objects.new(self.name,mesh)
        group.objects.link(obj)
        return obj

def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c

def export(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')), export_format='GLB',
        use_selection=True, export_yup=True, export_animations=False, export_cameras=False,
        export_texcoords=True, export_materials='EXPORT', export_normals=True, export_extras=True)

def plinth(p, y, floor, width):
    """A turned, lacquered foot with little gold beads and contrasting inlays."""
    def ring(profile, mat):
        p.turn([(radius*width, floor+h) for radius,h in profile], mat,(0,y,0))
    ring([(0,0),(.90,0),(.97,.007),(1,.021),(1,.028),(.98,.036),(.94,.042)],deep)
    ring([(.94,.042),(.963,.046),(.96,.054),(.945,.057),(.92,.058)],bright)
    ring([(.92,.058),(.91,.062),(.89,.088),(.86,.097),(.79,.102)],red)
    ring([(.79,.102),(.79,.108),(.77,.111),(.755,.111)],gold)
    ring([(.755,.111),(.745,.114),(.68,.116),(.56,.126),(.4,.144),(.35,.153),(.25,.16),(0,.16)],red)
    for i in range(24):
        a = tau*(i+.5)/24
        p.turn([(0,0),(.009,.002),(.009,.007),(.006,.012),(0,.014)], bright,
            (.9*width*cos(a), y+.9*width*sin(a), floor+.074), steps=8)

def make_disc_stand(c):
    p=Part('DiscStand')
    y=.128
    plinth(p, y, -1.36, .455)
    def ring(profile,mat):
        p.turn([(r,h-1.2) for r,h in profile], mat,(0,y,0))
    ring([(.125,-.005),(.134,.007),(.13,.021),(.1,.029)],gold)
    ring([(.1,.029),(.11,.042),(.102,.058),(.077,.067),(.055,.088),(.049,.11)],teal)
    ring([(.049,.11),(.063,.121),(.066,.131),(.062,.144),(.049,.149)],bright)
    ring([(.049,.149),(.047,.155),(.043,.27),(.038,.96),(.052,1.14),(.07,1.17),(.07,1.21),(.052,1.25),(0,1.266)],gold)
    p.turn([(0,-.169),(.055,-.169),(.065,-.145),(.060,-.029),(0,-.018)],rim,axis='front')
    # The rivet on the rear of the handle is stationary.
    p.turn([(0,-.221),(.032,-.22),(.060,-.211),(.071,-.191),(.067,-.176),(.054,-.167)],gold,axis='front',steps=40)
    p.turn([(0,-.227),(.026,-.224),(.031,-.218)],red,axis='front',steps=32)
    return p.finish(c)

def mirror_star(p, x, z, depth, radius, mat, rays=4, tilt=0, ratio=.36):
    """A pressed brass ornament in the local, upright plane of the frame."""
    ring = []
    for i in range(2*rays):
        t = tilt + i*tau/(2*rays)
        r = radius*(ratio if i%2 else 1)
        ring.append((x+r*sin(t), -depth, z+r*cos(t)))
    for a,b in zip(ring,ring[1:]+ring[:1]):
        p.face([(x, -depth-radius*.14, z),b,a],mat)
        p.face([a,b,(b[0],b[1]+.013,b[2]),(a[0],a[1]+.013,a[2])],rim)

def make_mirror(c):
    """Free-standing swivel mirror. The glass plane is exactly y=0 (glTF z=0).
    The frame tilts about the horizontal line joining the two trunnions.
    Dimensions are relative to the same disc radius as the rotating toy."""
    frame = Part('MirrorFrame')
    glass = Part('MirrorGlass')
    stand = Part('MirrorStand')
    silver = material('Silvered glass','b8e3ec',.8,.08)
    aperture = D['mirrorAperture']
    # Rebated wooden back, gilded moulding, cherry red and teal inlays.
    def trim(profile,mat):
        frame.turn(profile,mat,axis='front',steps=120)
    trim([(0,-.086),(1.113,-.086),(1.157,-.08),(1.19,-.058),(1.207,-.035),(1.207,.006)],sepia)
    trim([(1.207,.006),(1.212,.016),(1.21,.032),(1.197,.046),(1.182,.048)],gold)
    trim([(1.182,.048),(1.173,.055),(1.164,.049),(1.161,.041)],bright)
    trim([(1.161,.041),(1.16,.049),(1.149,.058),(1.123,.054),(1.115,.045)],red)
    trim([(1.115,.045),(1.108,.05),(1.098,.047),(1.095,.04)],gold)
    trim([(1.095,.04),(aperture+.024,.033)],teal)
    trim([(aperture+.024,.033),(aperture+.014,.037),(aperture+.004,.026),(aperture,.013)],bright)
    trim([(aperture,.013),(aperture,-.007),(aperture+.016,-.02)],rim)
    glass.turn([(aperture+.002,0),(0,0)],silver,axis='front',steps=120)
    for i in range(48):
        t = tau*i/48
        x,z = 1.138*sin(t),1.138*cos(t)
        if i%4==0:
            mirror_star(frame,x,z,.059,.027,bright,4,-t)
        else:
            frame.turn([(.010,.052),(.012,.059),(.008,.066),(0,.069)],bright,(x,0,z),'front',8)
    # A tiny double-sided brass star over a fluted sunburst at the crown.
    def boss(x,z,scale=1):
        for mat,profile in [
            (rim,[(0,-.03),(.105,-.025),(.116,.004),(.106,.065)]),
            (bright,[(.106,.065),(.099,.078),(.089,.08)]),
            (teal,[(.089,.08),(.083,.088),(0,.09)])]:
            frame.turn([(a*scale,b) for a,b in profile],mat,(x,0,z),'front',36)
        mirror_star(frame,x,z,.091,.085*scale,bright,5,ratio=.45)
    for side in [-1,1]:
        for j,(x,z,r) in enumerate([(.15,1.213,.058),(.25,1.17,.035),(.329,1.127,.019)]):
            frame.turn([(r,.008),(r,.033),(r*.8,.054),(0,.061)],gold,(x*side,0,z),'front',16)
        # Feet and side posts stand on the same plane as the disc's plinth.
        x=1.307*side
        def post(profile,mat):
            stand.turn(profile,mat,(x,0,0),steps=32)
        post([(0,-1.36),(.202,-1.36),(.223,-1.348),(.226,-1.319),(.215,-1.312)],deep)
        post([(.215,-1.312),(.219,-1.302),(.219,-1.291),(.211,-1.284)],bright)
        post([(.211,-1.284),(.207,-1.268),(.172,-1.247),(.148,-1.239)],red)
        post([(.148,-1.239),(.15,-1.226),(.114,-1.215),(.084,-1.211)],gold)
        post([(.084,-1.211),(.104,-1.196),(.098,-1.17),(.068,-1.15),(.047,-1.097),(.047,-1.074)],teal)
        post([(.047,-1.074),(.069,-1.059),(.071,-1.033),(.049,-1.02)],gold)
        post([(.049,-1.02),(.047,-.85),(.041,-.285),(.055,-.177)],red)
        post([(.055,-.177),(.07,-.163),(.071,-.147),(.053,-.137)],bright)
        post([(.053,-.137),(.048,-.117),(.064,-.081),(.071,.05),(.053,.104)],teal)
        post([(.053,.104),(.073,.114),(.07,.13),(.04,.149),(.067,.174),(.074,.202),(.052,.236),(0,.256)],gold)
        # The axle on each post is horizontal, with a red enamel finial.
        stub=Part('trunnion')
        stub.turn([(.042,1.182),(.042,1.245),(.070,1.251),(.074,1.266),(.057,1.28),(.06,1.393),(.064,1.41),(.04,1.429),(0,1.433)],gold,steps=24)
        for polygon,m in zip(stub.faces,stub.mat_ids):
            stand.face([(side*stub.verts[i][2],stub.verts[i][1],-side*stub.verts[i][0]) for i in polygon],stub.mats[m],smooth=True)
        stand.turn([(.058,.028),(.061,.066),(.045,.075),(0,.082)],gold,(x,0,0),'front',24)
        stand.turn([(.039,.074),(.035,.087),(0,.094)],red,(x,0,0),'front',24)
    boss(0,1.275)
    return [stand.finish(c),frame.finish(c),glass.finish(c)]

def make_hub(c):
    p=Part('DiscCap')
    def ring(profile,mat):
        p.turn(profile,mat,axis='front')
    ring([(0,.019),(.123,.019),(.129,.024),(.128,.031),(.116,.035)],rim)
    ring([(.116,.035),(.116,.042),(.111,.047),(.098,.048)],bright)
    ring([(.098,.048),(.095,.053),(.094,.062),(.087,.065),(.077,.066)],red)
    ring([(.077,.066),(.078,.073),(.076,.081),(.068,.092),(.05,.103),(.03,.111),(0,.114)],gold)
    ring([(0,.114),(.024,.114),(.027,.116),(.027,.124),(.024,.127),(0,.127)],bright)
    p.face([(-.019,-.1271,-.003),(.019,-.1271,-.003),(.019,-.1271,.003),(-.019,-.1271,.003)],sepia)
    return p.finish(c)

def make_disc(c, n):
    p = Part('Disc'+str(n))
    # Draw the actual open notches. All walls have thickness, including the root of each slot.
    edge = []
    for i in range(n):
        start=(i-.5)*tau/n
        half=D['discSlitAngle']/2
        edge.extend([(start-half,1-D['discSlitDepth']),(start+half,1-D['discSlitDepth'])])
        steps=round(240/n)
        edge.extend((start+half+(tau/n-half*2)*k/steps,1) for k in range(steps+1))
    def pt(a,r,y):
        return (r*sin(a),y,r*cos(a))
    for (a,r),(b,s) in zip(edge, edge[1:]+edge[:1]):
        if r==s:
            p.face([(0,-.02,0),pt(b,s,-.02),pt(a,r,-.02)],disc_art,[(.5,.5),(.5+s*sin(b)/2,.5-s*cos(b)/2),(.5+r*sin(a)/2,.5-r*cos(a)/2)])
            p.face([(0,.02,0),pt(a,r,.02),pt(b,s,.02)],ink)
        pts=lambda y,z:[pt(a,r,y),pt(b,s,y),pt(b,s,z),pt(a,r,z)]
        p.face(pts(-.02,-.012),bright if r==s==1 else rim)
        p.face(pts(-.012,.015),rim if r==s==1 else dark)
        p.face(pts(.015,.02),gold)
    # Sparse foil rings on the dark side. No drawings on this side.
    for mat,r0,r1 in [(gold,.717,.726),(rim,.689,.693),(teal,.237,.251),
                      (gold,.226,.236),(gold,.157,.166),(red,.09,.157)]:
        p.turn([(r0,-.0206),(r1,-.0206)],mat,axis='front',steps=128)
    for k in range(n):
        a=k*tau/n
        for b in [-1,1]:
            theta=a+b*(tau/n/2-.034)
            def mark(t,r):
                return (r*sin(t),.0206,r*cos(t))
            p.face([mark(theta,.815),mark(theta,.97),mark(theta+.006,.97),mark(theta+.006,.815)],gold)
        x,z=.626*sin(a),.626*cos(a)
        for j in range(8):
            def point(k):
                t=k*tau/8+a
                r=.016 if k%2 else .047
                return (x+r*sin(t),.0206,z+r*cos(t))
            p.face([(x,.0206,z),point(j),point(j+1)],gold)
    return p.finish(c)

def make_drum_stand(c):
    p=Part('DrumStand')
    plinth(p,0,-.756,.468)
    p.turn([(.135,-.601),(.14,-.59),(.132,-.579),(.115,-.575)],bright)
    p.turn([(.115,-.575),(.129,-.553),(.13,-.538),(.106,-.531),(.09,-.52),(.076,-.49),(.071,-.45),(.076,-.414),(.096,-.39),(.112,-.368),(.121,-.33),(.117,-.313),(.088,-.294)],teal)
    p.turn([(.088,-.294),(.101,-.284),(.098,-.27),(.084,-.26)],bright)
    p.turn([(.084,-.26),(.069,-.25),(.061,-.22),(.069,-.205),(.107,-.185),(.113,-.161),(.104,-.15)],red)
    p.turn([(.104,-.15),(.115,-.142),(.115,-.127),(.093,-.12),(.084,-.116),(.107,-.089),(.127,-.081),(.131,-.056)],gold)
    return p.finish(c)

def make_drum_base(c):
    p=Part('DrumBase')
    p.turn([(0,-.083),(.91,-.083),(.977,-.075),(.994,-.061)],sepia,steps=144)
    p.turn([(.994,-.061),(1.007,-.06),(1.014,-.055),(1.015,-.031),(1.012,-.026),(1,-.021)],gold,steps=144)
    p.turn([(1,-.021),(1,-.001),(.988,0)],red,steps=144)
    p.turn([(.988,0),(.97,.001),(.96,.001),(.12,.001),(.1,.001)],ink,steps=144)
    p.turn([(.1,.0011),(.105,.01),(.09,.032),(.054,.061),(0,.065)],gold)
    return p.finish(c)

def make_drum(c,n,diameter):
    p=Part('Drum'+str(n))
    # Each UV island spans one frame, upright on the inside. The outer wrap is independent.
    h=2*D['drumWall']/diameter
    a1=1-D['drumSlitBottom']/D['drumWall']
    a2=1-D['drumSlitTop']/D['drumWall']
    half=D['drumSlitWidth']/diameter
    inner=D["drumInnerRadiusRatio"]
    def pt(a,b,r):
        return (sin(a)*r,cos(a)*r,b*h)
    for i in range(n):
        start=(i-.5)*tau/n
        cnt=12
        angles=[start+k*(tau/n/2-half)/cnt for k in range(cnt+1)]
        angles += [start+tau/n/2+half+k*(tau/n/2-half)/cnt for k in range(cnt+1)]
        for j,(a,b) in enumerate(zip(angles,angles[1:])):
            u,v=a/tau+.5/n,b/tau+.5/n
            for low,high in [(0,a1),(a1,a2),(a2,1)]:
                if j==cnt and low==a1:
                    p.face([pt(a,low,inner),pt(a,low,1),pt(a,high,1),pt(a,high,inner)],rim)
                    p.face([pt(b,low,1),pt(b,low,inner),pt(b,high,inner),pt(b,high,1)],rim)
                    p.face([pt(a,low,1),pt(a,low,inner),pt(b,low,inner),pt(b,low,1)],rim)
                    p.face([pt(a,high,inner),pt(a,high,1),pt(b,high,1),pt(b,high,inner)],rim)
                    continue
                p.face([pt(a,low,inner),pt(b,low,inner),pt(b,high,inner),pt(a,high,inner)],inside,
                    [(u,1-low),(v,1-low),(v,1-high),(u,1-high)])
                p.face([pt(b,low,1),pt(a,low,1),pt(a,high,1),pt(b,high,1)],outside,
                    [(1-v,1-low),(1-u,1-low),(1-u,1-high),(1-v,1-high)])
            p.face([pt(a,1,inner),pt(b,1,inner),pt(b,1,1),pt(a,1,1)],bright)
            p.face([pt(a,0,1),pt(b,0,1),pt(b,0,inner),pt(a,0,inner)],sepia)
    p.turn([(.999,h-.014),(1.005,h-.012),(1.007,h-.003),(1,h+.003),(inner,h+.003),(.978,h-.002),(.978,h-.01),(.983,h-.014)],bright,steps=160)
    return p.finish(c)

disc = collection('01 | Phenakistoscope')
drum = collection('02 | Zoetrope')
glass = collection('03 | Standing mirror')
mirror_parts=make_mirror(glass)
export('disc-mirror',mirror_parts)
stand,cap=make_disc_stand(disc),make_hub(disc)
zoe,base=make_drum_stand(drum),make_drum_base(drum)
export('disc-stand',[stand,cap])
export('drum-stand',[zoe,base])
for count,diam in D['diameter'].items():
    disk=make_disc(disc,int(count))
    band=make_drum(drum,int(count),diam)
    export('disc-'+count,[disk])
    export('drum-'+count,[band])

bpy.ops.object.select_all(action='DESELECT')
for i,c in enumerate([disc,drum]):
    for obj in c.objects:
        obj.location.x=2.5*i-1.25
        obj.location.z=1.36 if i==0 else .756
        if obj.name[-1].isdigit() and not obj.name.endswith('12'):
            obj.hide_set(True)
            obj.hide_render=True

# An assembled arrangement in the editable scene, with the glass facing the print.
for obj in mirror_parts:
    obj.location=(-1.25,-D['mirrorGap'],1.36)
    obj.rotation_euler.z=tau/2
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/blender/guruguruscope.blend'),compress=True)
