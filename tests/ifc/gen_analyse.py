# Génère la maquette de test de l'analyse de la maquette (IfcOpenShell, environnement jetable ; JAMAIS intégré à l'application).
# Contenu : poteaux (béton avec classe, sans matériau, rond), poutres (béton, acier), dalle de plancher, dallage, semelle isolée, semelle filante, tête de pieux avec 2 pieux, voile, mur de soutènement, cloison, éléments ambigus.
# Usage : python gen_analyse.py <dossier_sortie>
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import gen_ifc as G
A = G.A

def prisme(f, body, s, classe, nom, pts, prof, x, y, z, unite, pred=None):
    e = A.root.create_entity(f, ifc_class=classe, name=nom)
    A.spatial.assign_container(f, products=[e], relating_structure=s)
    A.geometry.edit_object_placement(f, product=e, matrix=G.mat(G.L(unite, x), G.L(unite, y), G.L(unite, z)))
    rep = A.geometry.add_slab_representation(f, context=body, depth=G.L(unite, prof), polyline=[(G.L(unite, a), G.L(unite, b)) for a, b in pts])
    A.geometry.assign_representation(f, product=e, representation=rep)
    if pred: e.PredefinedType = pred
    return e

def rect(a, b): return [(-a / 2, -b / 2), (a / 2, -b / 2), (a / 2, b / 2), (-a / 2, b / 2)]
def rond(d, n=64): return [((d / 2) * math.cos(2 * math.pi * k / n), (d / 2) * math.sin(2 * math.pi * k / n)) for k in range(n)]

def matiere(f, nom, produits):
    m = A.material.add_material(f, name=nom)
    A.material.assign_material(f, products=produits, material=m)

def pset(f, e, nom, props):
    ps = A.pset.add_pset(f, product=e, name=nom)
    A.pset.edit_pset(f, pset=ps, properties=props)

def analyse(nom='analyse_structure', unite='m'):
    f, prj, body, bat = G.base('IFC4', unite)
    bat.Name = 'Immeuble'
    sf = G.niveau(f, bat, 'Fondations', -1.0, unite)
    sr = G.niveau(f, bat, 'RDC', 0.0, unite)
    # fondations
    s1 = prisme(f, body, sf, 'IfcFooting', 'Semelle S1', rect(1.6, 1.6), 0.6, 5, 0, -1.0, unite, 'PAD_FOOTING'); matiere(f, 'Béton C25/30', [s1])
    prisme(f, body, sf, 'IfcFooting', 'Semelle S2', rect(1.4, 1.4), 0.5, 10, 0, -1.0, unite)
    f1 = prisme(f, body, sf, 'IfcFooting', 'Semelle filante F1', [(0, 0), (0.6, 0), (0.6, 8), (0, 8)], 0.5, 0, 0, -1.0, unite, 'STRIP_FOOTING')
    prisme(f, body, sf, 'IfcFooting', 'Tête T1', rect(1.8, 1.0), 0.7, 15, 0, -1.0, unite, 'PILE_CAP')
    prisme(f, body, sf, 'IfcPile', 'Pieu P1', rond(0.6), 10.0, 14.7, 0, -11.0, unite)
    prisme(f, body, sf, 'IfcPile', 'Pieu P2', rond(0.6), 10.0, 15.3, 0, -11.0, unite)
    prisme(f, body, sf, 'IfcSlab', 'Dallage D1', [(0, 10), (20, 10), (20, 20), (0, 20)], 0.15, 0, 0, -1.15, unite, 'BASESLAB')
    # poteaux
    c1 = prisme(f, body, sr, 'IfcColumn', 'Poteau C1', rect(0.3, 0.5), 3.2, 5, 0, 0.0, unite); matiere(f, 'Béton C30/37', [c1])
    pset(f, c1, 'Armatures', {'Enrobage': G.L(unite, 0.03)})
    prisme(f, body, sr, 'IfcColumn', 'Poteau C2', rect(0.4, 0.4), 3.2, 10, 0, 0.0, unite)
    c3 = prisme(f, body, sr, 'IfcColumn', 'Poteau rond C3', rond(0.4), 3.2, 15, 0, 0.0, unite); matiere(f, 'Béton C25/30', [c3])
    # poutres
    b1 = prisme(f, body, sr, 'IfcBeam', 'Poutre B1', [(0, -0.125), (8, -0.125), (8, 0.125), (0, 0.125)], 0.5, 0, 4, 2.7, unite); matiere(f, 'Béton', [b1])
    pset(f, b1, 'Caractéristiques', {'Classe béton': 'C35/45', 'Nuance acier': 'B500B'})
    pa = prisme(f, body, sr, 'IfcBeam', 'Poutre acier IPE 300', [(0, -0.075), (6, -0.075), (6, 0.075), (0, 0.075)], 0.3, 0, 6, 2.9, unite); matiere(f, 'Acier S355', [pa])
    # dalle de plancher (10 x 6)
    prisme(f, body, sr, 'IfcSlab', 'Dalle plancher RDC', [(0, 1), (10, 1), (10, 7), (0, 7)], 0.2, 0, 0, 3.0, unite, 'FLOOR')
    # murs
    v1 = G.mur(f, body, sr, 'Voile V1', (0, 0), (0, 8), 0.2, 3.2, unite, True, 0.0); matiere(f, 'Béton C25/30', [v1])
    G.mur(f, body, sr, 'Mur de soutènement M1', (20, 0), (20, 8), 0.25, 3.0, unite, True, 0.0)
    G.mur(f, body, sr, 'Cloison C1', (3, 2), (3, 6), 0.1, 2.7, unite, False, 0.0)
    m9 = A.root.create_entity(f, ifc_class='IfcWall', name='Mur M9')
    A.spatial.assign_container(f, products=[m9], relating_structure=sr)
    A.geometry.edit_object_placement(f, product=m9, matrix=G.mat(G.L(unite, 12), G.L(unite, 2), 0.0, 0.0))
    A.geometry.assign_representation(f, product=m9, representation=A.geometry.add_wall_representation(f, context=body, length=G.L(unite, 4), height=G.L(unite, 3), thickness=G.L(unite, 0.2)))
    # éléments ambigus ou sans module
    px = A.root.create_entity(f, ifc_class='IfcBuildingElementProxy', name='Poteau béton B3')
    A.spatial.assign_container(f, products=[px], relating_structure=sr)
    A.geometry.edit_object_placement(f, product=px, matrix=G.mat(G.L(unite, 18), G.L(unite, 5), 0.0))
    A.geometry.assign_representation(f, product=px, representation=A.geometry.add_slab_representation(f, context=body, depth=G.L(unite, 3.0), polyline=[(0, 0), (0.3, 0), (0.3, 0.3), (0, 0.3)]))
    st = A.root.create_entity(f, ifc_class='IfcStair', name='Escalier E1')
    A.spatial.assign_container(f, products=[st], relating_structure=sr)
    G.guids_stables(f, {})
    f.write(os.path.join(sys.argv[1], nom + '.ifc'))

if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    analyse()
    print('ok')
