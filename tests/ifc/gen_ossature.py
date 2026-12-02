# Génère une maquette de test à ossature (poteaux, poutres, dalles, un voile) pour l'outil « Descente de charge » (IfcOpenShell, environnement jetable ; JAMAIS intégré à l'application).
# Usage : python gen_ossature.py <dossier_sortie>
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import gen_ifc as G
A = G.A

def poutre(f, body, s, nom, p1, p2, bw, hh, unite, z):
    # poutre prismatique : axe p1-p2, largeur bw, hauteur hh, dessus au niveau z
    b = A.root.create_entity(f, ifc_class='IfcBeam', name=nom)
    A.spatial.assign_container(f, products=[b], relating_structure=s)
    (x1, y1), (x2, y2) = p1, p2
    ln = math.hypot(x2 - x1, y2 - y1); ang = math.atan2(y2 - y1, x2 - x1)
    A.geometry.edit_object_placement(f, product=b, matrix=G.mat(G.L(unite, x1), G.L(unite, y1), G.L(unite, z - hh), ang))
    pts = [(0, -bw / 2), (ln, -bw / 2), (ln, bw / 2), (0, bw / 2)]
    rep = A.geometry.add_slab_representation(f, context=body, depth=G.L(unite, hh), polyline=[(G.L(unite, x), G.L(unite, y)) for x, y in pts])
    A.geometry.assign_representation(f, product=b, representation=rep)
    return b

def ossature(nom='ossature', unite='m'):
    f, prj, body, bat = G.base('IFC4', unite)
    bat.Name = 'Immeuble'
    niv = [('RDC', 0.0), ('R+1', 3.2), ('R+2', 6.4), ('Toiture', 9.6)]
    xs = [5, 10, 15]; ys = [0, 4, 8]
    for k, (nn, el) in enumerate(niv):
        s = G.niveau(f, bat, nn, el, unite)
        last = (nn == 'Toiture')
        # dalle de plancher : dessus au niveau (position « au pied du niveau »), 20 cm ; toiture : dalle de toit
        sl = G.dalle(f, body, s, 'Dalle ' + nn, [(0, 0), (15, 0), (15, 8), (0, 8)], 0.2, unite, el)
        if last:
            sl.PredefinedType = 'ROOF'
        if k > 0:
            # poutres sous la dalle : lignes y = 0, 4, 8 (de x = 0 à 15) et lignes x = 5, 10, 15 (de y = 0 à 8)
            for y in ys:
                poutre(f, body, s, 'Poutre Y%d %s' % (y, nn), (0, y), (15, y), 0.25, 0.5, unite, el)
            for x in xs:
                poutre(f, body, s, 'Poutre X%d %s' % (x, nn), (x, 0), (x, 8), 0.25, 0.5, unite, el)
        if not last:
            for x in xs:
                for y in ys:
                    G.poteau(f, body, s, 'Poteau %d-%d %s' % (x, y, nn), x, y, 0.3, 3.2 - 0.0, unite, el)
            # voile porteur au bord ouest (x = 0), toute la hauteur du niveau
            G.mur(f, body, s, 'Voile ouest ' + nn, (0, 0), (0, 8), 0.2, 3.2, unite, True, el)
        if 0 < k < 3:
            G.espace(f, body, s, 'Bureau ' + nn, [(0.2, 0.2), (7.5, 0.2), (7.5, 7.8), (0.2, 7.8)], 3.0, unite, 'Bureau', True, el)
            G.espace(f, body, s, 'Chambre ' + nn, [(7.6, 0.2), (14.8, 0.2), (14.8, 7.8), (7.6, 7.8)], 3.0, unite, 'Chambre', True, el)
    f.write(os.path.join(sys.argv[1], nom + '.ifc'))

if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    ossature()
    print('ok')
