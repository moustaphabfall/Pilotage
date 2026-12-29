# Génère des documents d'essai Word, Excel, PowerPoint et une image avec du texte (symboles, tableaux, fusions, notes)
# Lancer : python3 tests/fixtures/generer-bureautique-essai.py
import os, datetime
from docx import Document
from docx.shared import Pt
import openpyxl
from pptx import Presentation
from pptx.util import Inches
from reportlab.lib.pagesizes import A4
ICI = os.path.dirname(os.path.abspath(__file__))
SYM = 'Tolérance ±2 mm, béton ≥ C25/30, 3,5 m², 20 °C, Ø12, 15 %, 1/3000, 1 250 000 FCFA HT, 980 € TTC, cœur → noyau'
# Word
d = Document(); d.add_heading('Plan particulier de sécurité', 1); d.add_heading('1. Organisation du chantier', 2)
p = d.add_paragraph('Le chef de chantier est '); p.add_run('M. Fall').bold = True; p.add_run(' (Entreprise Générale Sahel Construction SARL).')
d.add_paragraph(SYM)
for t in ['Port du casque obligatoire', 'Harnais au-delà de 3 m', 'Balisage des trémies']: d.add_paragraph(t, style='List Bullet')
for t in ['Accueil sécurité', 'Visite du chantier']: d.add_paragraph(t, style='List Number')
tb = d.add_table(rows=3, cols=3); tb.rows[0].cells[0].text = 'Risque'; tb.rows[0].cells[1].text = 'Mesure'; tb.rows[0].cells[2].text = 'Responsable'
tb.rows[1].cells[0].text = 'Chute de hauteur'; tb.rows[1].cells[1].text = 'Garde-corps'; tb.rows[1].cells[2].text = 'Chef d’équipe'
tb.rows[2].cells[0].text = 'Électrocution'; tb.rows[2].cells[1].text = 'Consignation'; tb.rows[2].cells[2].text = 'Électricien'
d.save(os.path.join(ICI, 'ppsps-essai.docx'))
# Excel
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Situation 4'
ws.append(['Poste', 'Quantité', 'Prix unitaire', 'Montant', 'Date'])
ws.append(['Gros œuvre', 120, 25000, '=B2*C2', datetime.date(2027, 3, 1)])
ws.append(['Second œuvre', 80, 18000, '=B3*C3', datetime.date(2027, 4, 15)])
ws.merge_cells('A5:D5'); ws['A5'] = 'Total général HT'; ws['E5'] = '=D2+D3'
for c in ('E2', 'E3'): ws[c].number_format = 'DD/MM/YYYY'
ws2 = wb.create_sheet('Révisions'); ws2.append(['Indice', 'Objet']); ws2.append(['A', 'Première diffusion']); ws2.append(['B', 'Mise à jour ±5 %'])
wb.save(os.path.join(ICI, 'situation-essai.xlsx'))
# valeurs calculées (Excel garde le résultat des formules dans le fichier : on les écrit comme le ferait Excel)
import zipfile, re, shutil
src = os.path.join(ICI, 'situation-essai.xlsx'); tmp = src + '.tmp'
with zipfile.ZipFile(src) as zi, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zo:
    for it in zi.infolist():
        b = zi.read(it.filename)
        if it.filename == 'xl/worksheets/sheet1.xml':
            s = b.decode(); s = s.replace('<f>B2*C2</f><v></v>', '<f>B2*C2</f><v>3000000</v>').replace('<f>B3*C3</f><v></v>', '<f>B3*C3</f><v>1440000</v>').replace('<f>D2+D3</f><v></v>', '<f>D2+D3</f><v>4440000</v>')
            s = re.sub(r'<f>B2\*C2</f>(?!<v>)', '<f>B2*C2</f><v>3000000</v>', s); s = re.sub(r'<f>B3\*C3</f>(?!<v>)', '<f>B3*C3</f><v>1440000</v>', s); s = re.sub(r'<f>D2\+D3</f>(?!<v>)', '<f>D2+D3</f><v>4440000</v>', s)
            b = s.encode()
        zo.writestr(it, b)
shutil.move(tmp, src)
# PowerPoint
pr = Presentation(); s1 = pr.slides.add_slide(pr.slide_layouts[1]); s1.shapes.title.text = 'Réunion de chantier n°12'
s1.placeholders[1].text_frame.text = 'Avancement gros œuvre : 65 %'; s1.placeholders[1].text_frame.add_paragraph().text = 'Retard minaret : +3 jours'
s1.notes_slide.notes_text_frame.text = 'Relancer le bureau de contrôle pour le PV de coulage.'
s2 = pr.slides.add_slide(pr.slide_layouts[5]); s2.shapes.title.text = 'Effectifs'
t = s2.shapes.add_table(3, 2, Inches(1), Inches(2), Inches(6), Inches(1.5)).table
for i, (a, b) in enumerate([('Entreprise', 'Effectif'), ('Sahel Construction', '42'), ('Diop & Fils', '8')]): t.cell(i, 0).text = a; t.cell(i, 1).text = b
pr.save(os.path.join(ICI, 'reunion-essai.pptx'))
print('ok')
