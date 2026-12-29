# Génère tests/fixtures/planning-essai.pdf : planning d'essai qui reproduit les difficultés constatées sur le PDF de la mosquée
# (texte posé lettre par lettre, signes + dans les liens, noms longs qui passent à la ligne dans des colonnes étroites,
#  tableau de 10 colonnes sur 2 pages sans en-tête répété, diagramme de Gantt dessiné sans texte en page 3).
# Lancer : python3 tests/fixtures/generer-planning-essai.py
import datetime, json, os
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
from reportlab.pdfbase.pdfmetrics import stringWidth

ICI = os.path.dirname(os.path.abspath(__file__))
D0 = datetime.date(2027, 3, 1)
ENTS = ['Entreprise Générale Sahel Construction SARL', 'Bureau de contrôle Véritas Sénégal', 'Électricité Diop & Fils SUARL', 'Menuiserie Aluminium Thiès']
taches = []
def ajoute(code, titre, ent, duree, ant):
    taches.append(dict(code=code, titre=titre, titulaire=ent, duree=duree, ant=ant))
# 36 tâches L01..L36, 5 jalons J1..J5, 1 réception REC = 42 lignes
lib = ['Installation de chantier', 'Implantation et piquetage', 'Terrassements généraux', 'Fondations superficielles', 'Dallage RDC',
       'Poteaux RDC', 'Murs en agglos RDC', 'Plancher haut RDC', 'Poteaux étage', 'Murs étage', 'Toiture-terrasse', 'Coupole principale',
       'Minaret – fût', 'Minaret – lanterne', 'Étanchéité', 'Enduits extérieurs', 'Enduits intérieurs', 'Électricité – gaines',
       'Électricité – appareillage', 'Plomberie – réseaux', 'Plomberie – appareils', 'Menuiseries aluminium', 'Menuiseries bois',
       'Carrelage salle de prière', 'Faïence ablutions', 'Faux plafonds', 'Peinture intérieure', 'Peinture extérieure',
       'Climatisation', 'Sonorisation', 'Éclairage extérieur', 'VRD et assainissement', 'Aménagements extérieurs',
       'Nettoyage de fin de chantier', 'Essais et réglages', 'Levée des réserves']
for i, t in enumerate(lib, 1):
    code = 'L%02d' % i
    ent = ENTS[2] if 'Électricité' in t or 'Éclairage' in t or 'Sonor' in t else ENTS[3] if 'Menuiser' in t else ENTS[0]
    dur = [5, 3, 12, 15, 8, 10, 14, 12, 10, 14, 12, 20, 18, 9, 7, 15, 15, 10, 8, 12, 6, 10, 8, 14, 7, 9, 12, 10, 8, 5, 6, 20, 15, 3, 5, 10][i - 1]
    ant = [] if i == 1 else [('L%02d' % (i - 1), 'SS', 3)] if i == 3 else [('L%02d' % (i - 1), 'FS', 0)]
    ajoute(code, t, ent, dur, ant)
# quelques liens supplémentaires
taches[17]['ant'] = [('L07', 'SS', 5)]
taches[19]['ant'] = [('L07', 'FS', -2)]
jalons = [('J1', 'Jalon contractuel 1 : fin des fondations', 'L04'), ('J2', 'Jalon contractuel 2 : hors d’eau', 'L11'),
          ('J3', 'Jalon contractuel 3 : minaret terminé', 'L14'), ('J4', 'Jalon contractuel 4 : second œuvre terminé', 'L28'),
          ('J5', 'Jalon contractuel 5 : fin des travaux', 'L36')]
# calcul au plus tôt (fin = début + durée − 1, jours calendaires ; jalon : fin = début), dans l'ordre des dépendances
par = {}
def calc(t):
    deb = D0
    for (a, typ, dec) in t['ant']:
        p = par[a]
        if typ == 'SS': d = p['deb'] + datetime.timedelta(days=dec)
        else: d = (p['fin'] + datetime.timedelta(days=1 if p['duree'] else 0)) + datetime.timedelta(days=dec)
        deb = max(deb, d)
    t['deb'] = deb; t['fin'] = deb + datetime.timedelta(days=max(t['duree'] - 1, 0)); par[t['code']] = t
rec = dict(code='REC', titre='Réception des travaux', titulaire='Maître d’ouvrage', duree=0, ant=[('L35', 'FS', 0)])
taches[35]['ant'] = [('REC', 'FS', 52)]   # levée des réserves : 52 jours après la réception
js = [dict(code=c, titre=ti, titulaire='Maître d’ouvrage', duree=0, ant=[(a, 'FS', 0)]) for (c, ti, a) in jalons]
for t in taches[:35]: calc(t)
calc(rec); calc(taches[35])
for j in js: calc(j)
taches = taches + js + [rec]
for t in taches:
    t['marge'] = 4 if t['code'] in ('L18', 'L19', 'L20', 'L21', 'L30') else 0
    t['dtard'] = t['deb'] + datetime.timedelta(days=t['marge']); t['ftard'] = t['fin'] + datetime.timedelta(days=t['marge'])
assert len(taches) == 42

def lien(a):
    code, typ, dec = a
    s = code if (typ == 'FS' and dec == 0) else code + ' ' + typ + ('%+d' % dec)
    return s
def fmt(d): return d.strftime('%d/%m/%Y')

W, H = landscape(A4)
c = canvas.Canvas(os.path.join(ICI, 'planning-essai.pdf'), pagesize=(W, H))
def lettre_a_lettre(x, y, txt, font='Helvetica', size=8):
    # chaque caractère est posé séparément (reproduit le texte « éclaté » de certains logiciels de planning)
    # avec un petit écart variable entre les lettres (comme les logiciels qui placent chaque glyphe), source des mots « éclatés »
    c.setFont(font, size)
    for k, ch in enumerate(txt):
        c.drawString(x, y, ch); x += stringWidth(ch, font, size) + (0.08 + 0.3 * ((k * 7) % 5) / 4) * size / 8
COLS = [('Code', 36), ('Tâche', 150), ('Titulaire', 120), ('Durée (j)', 40), ('Début tôt', 58), ('Fin tôt', 58), ('Début tard', 58), ('Fin tard', 58), ('Marge (j)', 40), ('Antécédents', 120)]
def coupe(txt, larg, font='Helvetica', size=8):
    mots, lignes, cur = txt.split(' '), [], ''
    for m in mots:
        t = (cur + ' ' + m).strip()
        if stringWidth(t, font, size) * 1.12 > larg - 4 and cur: lignes.append(cur); cur = m
        else: cur = t
    lignes.append(cur); return lignes
def entete(y):
    x = 30
    for (n, w) in COLS:
        lettre_a_lettre(x + 2, y, n, 'Helvetica-Bold', 8); x += w
    c.line(30, y - 4, x, y - 4)
def ligne(y, t):
    vals = [t['code'], t['titre'], t['titulaire'], str(t['duree']), fmt(t['deb']), fmt(t['fin']), fmt(t['dtard']), fmt(t['ftard']), str(t['marge']), ' ; '.join(lien(a) for a in t['ant'])]
    x, h = 30, 1
    for (v, (n, w)) in zip(vals, COLS):
        ls = coupe(v, w)
        for k, l in enumerate(ls): lettre_a_lettre(x + 2, y - 9 * k, l)
        h = max(h, len(ls)); x += w
    return y - 9 * h - 3
# page 1
lettre_a_lettre(30, H - 40, 'Planning contractuel', 'Helvetica-Bold', 18)
lettre_a_lettre(30, H - 60, 'Mosquée Serigne Abdou Khadre Kébé – Touba', 'Helvetica', 12)
lettre_a_lettre(30, H - 76, 'Montant du marché : 3 330 M FCFA HT – délai 9 mois – échelle 1/3000', 'Helvetica', 10)
y = H - 100; entete(y); y -= 16
for t in taches[:20]: y = ligne(y, t)
c.showPage()
# page 2 (suite du tableau, sans en-tête répété)
y = H - 40
for t in taches[20:]: y = ligne(y, t)
c.showPage()
# page 3 : diagramme de Gantt dessiné (barres), sans texte sauf le titre
lettre_a_lettre(30, H - 40, 'Diagramme', 'Helvetica-Bold', 14)
fin = max(t['ftard'] for t in taches); total = (fin - D0).days + 1; pas = (W - 80) / total
for i, t in enumerate(taches):
    yb = H - 70 - i * 11
    c.setFillColorRGB(0.95, 0.66, 0) if t['marge'] == 0 else c.setFillColorRGB(0.4, 0.6, 0.9)
    if t['duree']: c.rect(40 + (t['deb'] - D0).days * pas, yb, max(t['duree'] * pas, 1), 7, stroke=0, fill=1)
    else: c.circle(40 + (t['deb'] - D0).days * pas, yb + 3.5, 3, stroke=0, fill=1)
c.showPage(); c.save()
json.dump([dict(code=t['code'], titre=t['titre'], titulaire=t['titulaire'], duree=t['duree'], debut_tot=t['deb'].isoformat(), fin_tot=t['fin'].isoformat(), debut_tard=t['dtard'].isoformat(), fin_tard=t['ftard'].isoformat(), marge=t['marge'], antecedents=[dict(tache=a, type=b, decalage=d) for (a, b, d) in t['ant']]) for t in taches], open(os.path.join(ICI, 'planning-essai.attendu.json'), 'w'), ensure_ascii=False, indent=1)
print('ok', len(taches))
