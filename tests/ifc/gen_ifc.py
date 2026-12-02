# Génère les IFC de test (IfcOpenShell, environnement jetable ; JAMAIS intégré à l'application).
# Usage : python gen_ifc.py <dossier_sortie>
import sys, os, math
import ifcopenshell, ifcopenshell.api.root, ifcopenshell.api.unit, ifcopenshell.api.context, ifcopenshell.api.project
import ifcopenshell.api.aggregate, ifcopenshell.api.spatial, ifcopenshell.api.geometry, ifcopenshell.api.feature
import ifcopenshell.api.pset, ifcopenshell.api.material, ifcopenshell.api.classification, ifcopenshell.api.type
import numpy as np
import uuid, ifcopenshell.guid
import ifcopenshell.api.owner, ifcopenshell.api.owner.settings
A = ifcopenshell.api

def mat(x=0., y=0., z=0., ang=0.):
    c, s = math.cos(ang), math.sin(ang)
    return np.array([[c, -s, 0, x], [s, c, 0, y], [0, 0, 1, z], [0, 0, 0, 1.]])

def base(schema, unite):
    f = ifcopenshell.file(schema=schema)
    if schema == 'IFC2X3':
        pers = f.create_entity('IfcPerson', FamilyName='Test'); org = f.create_entity('IfcOrganization', Name='Test')
        user = f.create_entity('IfcPersonAndOrganization', ThePerson=pers, TheOrganization=org)
        appli = f.create_entity('IfcApplication', ApplicationDeveloper=org, Version='1', ApplicationFullName='Gen', ApplicationIdentifier='G')
        ifcopenshell.api.owner.settings.get_user = lambda ff: user
        ifcopenshell.api.owner.settings.get_application = lambda ff: appli
    prj = A.root.create_entity(f, ifc_class='IfcProject', name='Projet test ' + schema)
    A.unit.assign_unit(f, length={'is_metric': True, 'raw': 'MILLIMETERS' if unite == 'mm' else 'METERS'})
    ctx = A.context.add_context(f, context_type='Model')
    body = A.context.add_context(f, context_type='Model', context_identifier='Body', target_view='MODEL_VIEW', parent=ctx)
    site = A.root.create_entity(f, ifc_class='IfcSite', name='Site')
    bat = A.root.create_entity(f, ifc_class='IfcBuilding', name='Maison')
    A.aggregate.assign_object(f, products=[site], relating_object=prj)
    A.aggregate.assign_object(f, products=[bat], relating_object=site)
    return f, prj, body, bat

def L(unite, m):  # SI (mètres) : l'API convertit vers l'unité du fichier
    return m

def LF(unite, m):  # valeur brute dans l'unité du fichier (attributs, quantités)
    return m * (1000. if unite == 'mm' else 1.)

def niveau(f, bat, nom, elev, unite):
    s = A.root.create_entity(f, ifc_class='IfcBuildingStorey', name=nom)
    s.Elevation = LF(unite, elev)
    A.aggregate.assign_object(f, products=[s], relating_object=bat)
    A.geometry.edit_object_placement(f, product=s, matrix=mat(0, 0, L(unite, elev)))
    return s

def espace(f, body, s, nom, pts, h, unite, longname=None, qto=True, z=0.):
    sp = A.root.create_entity(f, ifc_class='IfcSpace', name=nom)
    if longname: sp.LongName = longname
    A.aggregate.assign_object(f, products=[sp], relating_object=s)
    A.geometry.edit_object_placement(f, product=sp, matrix=mat(0, 0, L(unite, z)))
    rep = A.geometry.add_slab_representation(f, context=body, depth=L(unite, h), polyline=[(L(unite, x), L(unite, y)) for x, y in pts])
    A.geometry.assign_representation(f, product=sp, representation=rep)
    if qto:
        a = 0.
        for i in range(len(pts)):
            x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % len(pts)]; a += x1 * y2 - x2 * y1
        a = abs(a) / 2
        q = A.pset.add_qto(f, product=sp, name='Qto_SpaceBaseQuantities')
        A.pset.edit_qto(f, qto=q, properties={'Height': float(LF(unite, h)), 'NetFloorArea': float(a), 'GrossFloorArea': float(a * 1.05)})
    return sp

def mur(f, body, s, nom, p1, p2, ep, h, unite, ext=False, z=0., ml=None):
    w = A.root.create_entity(f, ifc_class='IfcWall', name=nom)
    A.spatial.assign_container(f, products=[w], relating_structure=s)
    (x1, y1), (x2, y2) = p1, p2
    ln = math.hypot(x2 - x1, y2 - y1); ang = math.atan2(y2 - y1, x2 - x1)
    A.geometry.edit_object_placement(f, product=w, matrix=mat(L(unite, x1), L(unite, y1), L(unite, z), ang))
    rep = A.geometry.add_wall_representation(f, context=body, length=L(unite, ln), height=L(unite, h), thickness=L(unite, ep))
    A.geometry.assign_representation(f, product=w, representation=rep)
    ps = A.pset.add_pset(f, product=w, name='Pset_WallCommon'); A.pset.edit_pset(f, pset=ps, properties={'IsExternal': ext, 'FireRating': 'EI60' if ext else 'EI30', 'LoadBearing': ext})
    q = A.pset.add_qto(f, product=w, name='Qto_WallBaseQuantities')
    k = 1e-3 if unite == 'mm' else 1
    A.pset.edit_qto(f, qto=q, properties={'Length': float(LF(unite, ln)), 'Width': float(LF(unite, ep)), 'Height': float(LF(unite, h)), 'NetSideArea': float(ln * h), 'NetVolume': float(ln * h * ep)})
    if ml is not None:
        A.material.assign_material(f, products=[w], material=ml)
    return w

def ouverture(f, body, w, s, classe, nom, cx, cy, ang, larg, haut, sill, ep, unite, z=0.):
    # ouverture (IfcOpeningElement) + remplissage (porte/fenêtre) dans le mur w
    op = A.root.create_entity(f, ifc_class='IfcOpeningElement', name='Ouverture ' + nom)
    A.geometry.edit_object_placement(f, product=op, matrix=mat(L(unite, cx), L(unite, cy), L(unite, z + sill), ang))
    rep = A.geometry.add_wall_representation(f, context=body, length=L(unite, larg), height=L(unite, haut), thickness=L(unite, ep * 1.2))
    A.geometry.assign_representation(f, product=op, representation=rep)
    A.feature.add_feature(f, feature=op, element=w)
    d = A.root.create_entity(f, ifc_class=classe, name=nom)
    A.spatial.assign_container(f, products=[d], relating_structure=s)
    A.geometry.edit_object_placement(f, product=d, matrix=mat(L(unite, cx), L(unite, cy), L(unite, z + sill), ang))
    d.OverallWidth = LF(unite, larg); d.OverallHeight = LF(unite, haut)
    rep2 = A.geometry.add_wall_representation(f, context=body, length=L(unite, larg), height=L(unite, haut), thickness=L(unite, 0.05))
    A.geometry.assign_representation(f, product=d, representation=rep2)
    A.feature.add_filling(f, opening=op, element=d)
    return d

def dalle(f, body, s, nom, pts, ep, unite, z=0.):
    sl = A.root.create_entity(f, ifc_class='IfcSlab', name=nom)
    A.spatial.assign_container(f, products=[sl], relating_structure=s)
    A.geometry.edit_object_placement(f, product=sl, matrix=mat(0, 0, L(unite, z - ep)))
    rep = A.geometry.add_slab_representation(f, context=body, depth=L(unite, ep), polyline=[(L(unite, x), L(unite, y)) for x, y in pts])
    A.geometry.assign_representation(f, product=sl, representation=rep)
    return sl

def poteau(f, body, s, nom, cx, cy, cote, h, unite, z=0.):
    c = A.root.create_entity(f, ifc_class='IfcColumn', name=nom)
    A.spatial.assign_container(f, products=[c], relating_structure=s)
    A.geometry.edit_object_placement(f, product=c, matrix=mat(L(unite, cx - cote / 2), L(unite, cy - cote / 2), L(unite, z)))
    rep = A.geometry.add_slab_representation(f, context=body, depth=L(unite, h), polyline=[(0, 0), (L(unite, cote), 0), (L(unite, cote), L(unite, cote)), (0, L(unite, cote))])
    A.geometry.assign_representation(f, product=c, representation=rep)
    return c

def guids_stables(f, renomme):
    # identifiants déterministes (classe + nom d'origine) : deux versions d'un même modèle gardent les mêmes GUID
    ns = uuid.UUID('12345678-1234-5678-1234-567812345678')
    for e in f.by_type('IfcRoot'):
        nom = (getattr(e, 'Name', None) or '')
        nom = renomme.get(nom, nom)
        e.GlobalId = ifcopenshell.guid.compress(uuid.uuid5(ns, e.is_a() + '|' + nom).hex)

def maison(schema, unite, avec_espaces=True, nom='maison', variante=1):
    f, prj, body, bat = base(schema, unite)
    ml = A.material.add_material_set(f, name='Mur 30 béton+isolant', set_type='IfcMaterialLayerSet')
    for n, e in (('Béton', 0.2), ('Isolant', 0.1)):
        m = A.material.add_material(f, name=n); A.material.add_layer(f, layer_set=ml, material=m).LayerThickness = LF(unite, e)
    cl = A.classification.add_classification(f, classification='Uniclass 2015')
    niv = [('RDC', 0.0, 2.7), ('R+1', 3.0, 2.7)]
    res = []
    for k, (nn, el, h) in enumerate(niv):
        s = niveau(f, bat, nn, el, unite)
        # murs extérieurs : rectangle 10 x 8 (axe), épaisseur 0,3
        ms = [mur(f, body, s, f'Mur sud {nn}', (0, 0), (10, 0), 0.3, h, unite, True, el, ml),
              mur(f, body, s, f'Mur est {nn}', (10, 0), (10, 8), 0.3, h, unite, True, el, ml),
              mur(f, body, s, f'Mur nord {nn}', (10, 8), (0, 8), 0.3, h, unite, True, el, ml),
              mur(f, body, s, f'Mur ouest {nn}', (0, 8), (0, 0), 0.3, h, unite, True, el, ml)]
        if variante == 1:
            cloison = mur(f, body, s, f'Cloison {nn}', (6, 0), (6, 8), 0.2, h, unite, False, el)
        else:
            cloison = mur(f, body, s, f'Cloison {nn}', (6, 0), (6, 8), 0.2, h, unite, False, el) if k == 1 else mur(f, body, s, f'Mur ajouté {nn}', (3, 0), (3, 8), 0.2, h, unite, False, el)
        A.classification.add_reference(f, products=[ms[0]], identification='EF_25_10', name='Murs extérieurs', classification=cl)
        ouverture(f, body, ms[0], s, 'IfcWindow', f'Fenêtre sud {nn}', 3.4, 0.0, 0.0, 1.2, 1.2, 0.9, 0.3, unite, el)
        if variante == 1 or k == 1:
            ouverture(f, body, cloison, s, 'IfcDoor', f'Porte {nn}', 6.0, 3.0, math.pi / 2, 0.9, 2.1, 0.0, 0.2, unite, el)
        dalle(f, body, s, f'Dalle {nn}', [(-0.15, -0.15), (10.15, -0.15), (10.15, 8.15), (-0.15, 8.15)], 0.2, unite, el)
        poteau(f, body, s, f'Poteau {nn}', 3.0, 4.0, 0.3, h, unite, el)
        if avec_espaces:
            if k == 0:
                espace(f, body, s, 'Salon' if variante == 1 else 'Séjour', [(0.15, 0.15), (5.9, 0.15), (5.9, 7.85), (0.15, 7.85)], h, unite, 'Salon séjour', True, el)
                espace(f, body, s, 'Cuisine', [(6.1, 0.15), (9.85, 0.15), (9.85, 7.85), (6.1, 7.85)] if variante == 1 else [(6.1, 0.15), (9.85, 0.15), (9.85, 5.85), (6.1, 5.85)], h, unite, 'Cuisine', True, el)
            else:
                # chambre en L (test d'emprise non rectangulaire)
                espace(f, body, s, 'Chambre 1', [(0.15, 0.15), (5.9, 0.15), (5.9, 4.0), (3.0, 4.0), (3.0, 7.85), (0.15, 7.85)], h, unite, 'Chambre parents', True, el)
                espace(f, body, s, 'Chambre 2', [(6.1, 0.15), (9.85, 0.15), (9.85, 7.85), (6.1, 7.85)], h, unite, 'Chambre enfant', True, el)
    guids_stables(f, {'Séjour': 'Salon'})
    f.write(os.path.join(sys.argv[1], nom + '.ifc'))

def mini_sans_geometrie(schema, nom):
    f, prj, body, bat = base(schema, 'm')
    for i, (nn, el) in enumerate((('N0', 0.), ('N1', 3.))):
        s = niveau(f, bat, nn, el, 'm')
        p = A.root.create_entity(f, ifc_class='IfcBuildingElementProxy', name='Salle %d' % i)
        A.spatial.assign_container(f, products=[p], relating_structure=s)
    f.write(os.path.join(sys.argv[1], nom + '.ifc'))

if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    maison('IFC4', 'mm', True, 'maison_ifc4_mm')
    maison('IFC2X3', 'm', True, 'maison_ifc2x3_m')
    maison('IFC4X3', 'm', True, 'maison_ifc4x3_m')
    maison('IFC4', 'mm', True, 'maison_ifc4_mm_v2', 2)
    maison('IFC4', 'mm', False, 'maison_sans_espaces')
    mini_sans_geometrie('IFC4', 'structure_seule')
    print('ok')
