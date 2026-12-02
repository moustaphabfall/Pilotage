# Génère un IFC4 synthétique volumineux (texte STEP direct, sans IfcOpenShell) pour le test de performance.
# Usage : python gen_big.py <fichier_sortie> [taille_cible_Mo]
import sys, math, random
cible = float(sys.argv[2]) if len(sys.argv) > 2 else 50.0
out = open(sys.argv[1], 'w', encoding='utf-8', newline='\n')
n = [0]
G = [0]
def gid():
    G[0] += 1
    s = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'
    v = G[0] * 2654435761 + 12345
    r = ''
    for _ in range(22):
        r += s[v % 64]; v //= 64
        if v == 0: v = G[0] * 97 + 7
    return r
def e(txt):
    n[0] += 1
    out.write('#%d=%s;\n' % (n[0], txt))
    return n[0]
out.write("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME('gros.ifc','2026-12-02T00:00:00',(''),(''),'perf generator','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n")
org = e("IFCORGANIZATION($,'Perf',$,$,$)")
unit_l = e("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)")
unit_a = e("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)")
unit_v = e("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)")
ua = e("IFCUNITASSIGNMENT((#%d,#%d,#%d))" % (unit_l, unit_a, unit_v))
o = e("IFCCARTESIANPOINT((0.,0.,0.))")
a3 = e("IFCAXIS2PLACEMENT3D(#%d,$,$)" % o)
dz = e("IFCDIRECTION((0.,0.,1.))")
dx = e("IFCDIRECTION((1.,0.,0.))")
ctx = e("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#%d,$)" % a3)
body = e("IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,#%d,$,.MODEL_VIEW.,$)" % ctx)
prj = e("IFCPROJECT('%s',$,'Projet volumineux',$,$,$,$,(#%d),#%d)" % (gid(), ctx, ua))
pl0 = e("IFCLOCALPLACEMENT($,#%d)" % a3)
site = e("IFCSITE('%s',$,'Site',$,$,#%d,$,$,.ELEMENT.,$,$,$,$,$)" % (gid(), pl0))
bat = e("IFCBUILDING('%s',$,'Bâtiment perf',$,$,#%d,$,$,.ELEMENT.,$,$,$)" % (gid(), pl0))
e("IFCRELAGGREGATES('%s',$,$,$,#%d,(#%d))" % (gid(), prj, site))
e("IFCRELAGGREGATES('%s',$,$,$,#%d,(#%d))" % (gid(), site, bat))
NIV = 12
niv = []
for k in range(NIV):
    p = e("IFCCARTESIANPOINT((0.,0.,%d.))" % (k * 3000))
    a = e("IFCAXIS2PLACEMENT3D(#%d,$,$)" % p)
    pl = e("IFCLOCALPLACEMENT(#%d,#%d)" % (pl0, a))
    s = e("IFCBUILDINGSTOREY('%s',$,'Niveau %d',$,$,#%d,$,$,.ELEMENT.,%d.)" % (gid(), k, pl, k * 3000))
    niv.append((s, pl))
e("IFCRELAGGREGATES('%s',$,$,$,#%d,(%s))" % (gid(), bat, ','.join('#%d' % s for s, _ in niv)))
random.seed(7)
conteneurs = {s: [] for s, _ in niv}
espaces = {s: [] for s, _ in niv}
mat = e("IFCMATERIAL('Béton',$,$)")
mats = []
size = lambda: out.tell() / 1e6
k_el = 0
def pset_qto(obj, nom_pset, h, L, W):
    props = []
    for pn, pv in (('IsExternal', '.F.'), ('LoadBearing', '.T.'), ('FireRating', "IFCLABEL('EI60')"), ('Reference', "IFCIDENTIFIER('Type %d')" % (k_el % 40)), ('AcousticRating', "IFCLABEL('Rw 50')"), ('ThermalTransmittance', 'IFCTHERMALTRANSMITTANCEMEASURE(0.35)')):
        if pv.startswith('.'):
            val = 'IFCBOOLEAN(%s)' % pv
        else:
            val = pv
        props.append(e("IFCPROPERTYSINGLEVALUE('%s',$,%s,$)" % (pn, val)))
    ps = e("IFCPROPERTYSET('%s',$,'%s',$,(%s))" % (gid(), nom_pset, ','.join('#%d' % p for p in props)))
    e("IFCRELDEFINESBYPROPERTIES('%s',$,$,$,(#%d),#%d)" % (gid(), obj, ps))
    q = [e("IFCQUANTITYLENGTH('Length',$,$,%f,$)" % L), e("IFCQUANTITYLENGTH('Height',$,$,%f,$)" % h), e("IFCQUANTITYAREA('NetSideArea',$,$,%f,$)" % (L * h / 1e6)), e("IFCQUANTITYVOLUME('NetVolume',$,$,%f,$)" % (L * h * W / 1e9))]
    qs = e("IFCELEMENTQUANTITY('%s',$,'Qto_WallBaseQuantities',$,$,(%s))" % (gid(), ','.join('#%d' % x for x in q)))
    e("IFCRELDEFINESBYPROPERTIES('%s',$,$,$,(#%d),#%d)" % (gid(), obj, qs))
def mur(s, spl, x, y, ang, L, W, h):
    global k_el
    k_el += 1
    p = e("IFCCARTESIANPOINT((%f,%f,0.))" % (x, y))
    d = e("IFCDIRECTION((%f,%f,0.))" % (math.cos(ang), math.sin(ang)))
    a = e("IFCAXIS2PLACEMENT3D(#%d,#%d,#%d)" % (p, dz, d))
    pl = e("IFCLOCALPLACEMENT(#%d,#%d)" % (spl, a))
    pp = e("IFCCARTESIANPOINT((%f,%f))" % (L / 2, W / 2))
    ap = e("IFCAXIS2PLACEMENT2D(#%d,$)" % pp)
    prof = e("IFCRECTANGLEPROFILEDEF(.AREA.,$,#%d,%f,%f)" % (ap, L, W))
    sol = e("IFCEXTRUDEDAREASOLID(#%d,#%d,#%d,%f)" % (prof, a3, dz, h))
    rep = e("IFCSHAPEREPRESENTATION(#%d,'Body','SweptSolid',(#%d))" % (body, sol))
    pds = e("IFCPRODUCTDEFINITIONSHAPE($,$,(#%d))" % rep)
    w = e("IFCWALL('%s',$,'Mur %d',$,'Mur de type %d',#%d,#%d,$,.STANDARD.)" % (gid(), k_el, k_el % 40, pl, pds))
    pset_qto(w, 'Pset_WallCommon', h, L, W)
    mats.append(w)
    conteneurs[s].append(w)
    return w
def espace(s, spl, x, y, L, W, h, nom):
    global k_el
    k_el += 1
    p = e("IFCCARTESIANPOINT((%f,%f,0.))" % (x, y))
    a = e("IFCAXIS2PLACEMENT3D(#%d,$,$)" % p)
    pl = e("IFCLOCALPLACEMENT(#%d,#%d)" % (spl, a))
    pp = e("IFCCARTESIANPOINT((%f,%f))" % (L / 2, W / 2))
    ap = e("IFCAXIS2PLACEMENT2D(#%d,$)" % pp)
    prof = e("IFCRECTANGLEPROFILEDEF(.AREA.,$,#%d,%f,%f)" % (ap, L, W))
    sol = e("IFCEXTRUDEDAREASOLID(#%d,#%d,#%d,%f)" % (prof, a3, dz, h))
    rep = e("IFCSHAPEREPRESENTATION(#%d,'Body','SweptSolid',(#%d))" % (body, sol))
    pds = e("IFCPRODUCTDEFINITIONSHAPE($,$,(#%d))" % rep)
    sp = e("IFCSPACE('%s',$,'%s',$,$,#%d,#%d,$,.ELEMENT.,.INTERNAL.,$)" % (gid(), nom, pl, pds))
    q = [e("IFCQUANTITYAREA('NetFloorArea',$,$,%f,$)" % (L * W / 1e6)), e("IFCQUANTITYLENGTH('Height',$,$,%f,$)" % h)]
    qs = e("IFCELEMENTQUANTITY('%s',$,'Qto_SpaceBaseQuantities',$,$,(%s))" % (gid(), ','.join('#%d' % x for x in q)))
    e("IFCRELDEFINESBYPROPERTIES('%s',$,$,$,(#%d),#%d)" % (gid(), sp, qs))
    espaces[s].append(sp)
etage = 0
cell = 5000.0
while size() < cible:
    for (s, spl) in niv:
        # une trame de 8 x 6 cellules : murs de chaque cellule + une pièce
        base = etage * 0
        for i in range(8):
            for j in range(6):
                x, y = i * cell, j * cell
                mur(s, spl, x, y, 0.0, cell, 200.0, 2800.0)
                mur(s, spl, x, y, math.pi / 2, cell, 200.0, 2800.0)
                if etage == 0:
                    pass
                espace(s, spl, x + 100, y + 100, cell - 200, cell - 200, 2700.0, 'Pièce %d-%d' % (i, j))
        if size() >= cible:
            break
    etage += 1
    # décalage vertical des étages supplémentaires : chaque tour ajoute des murs aux mêmes niveaux, décalés en plan
    if etage > 400:
        break
    for (s, spl) in niv:
        pass
    cell = 5000.0 + etage * 7.0
for s, spl in niv:
    if conteneurs[s]:
        e("IFCRELCONTAINEDINSPATIALSTRUCTURE('%s',$,$,$,(%s),#%d)" % (gid(), ','.join('#%d' % w for w in conteneurs[s]), s))
    if espaces[s]:
        e("IFCRELAGGREGATES('%s',$,$,$,#%d,(%s))" % (gid(), s, ','.join('#%d' % w for w in espaces[s])))
out.write("ENDSEC;\nEND-ISO-10303-21;\n")
out.close()
print('lignes', n[0], 'elements', k_el)
