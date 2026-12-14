/* Export Word : génère un vrai .docx par modèle et par contenu, puis valide (unzip -t, python-docx, LibreOffice -> PDF -> PNG).
   Sortie : $DOCX_OUT ou le dossier docx-out du scratchpad. Lancer : node tests/export-docx.test.js */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const D = require('../lib/docx-export.js');
const OUT = process.env.DOCX_OUT || '/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/docx-out';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.error('ECHEC', m); } else console.log('ok', m); };
const long = 'Texte très long, avec accents éàùçœ — et espaces. '.repeat(400);
const tableau = { entetes: ['N°', 'Gravité', 'Zone ou élément', 'Constat', 'Action à mener', 'Statut'], lignes: [
 ['1', 'Majeure', 'Poteau P3 — niveau 2', 'Fissure verticale de 0,3 mm sur 1,2 m & reprise de bétonnage « visible »', 'Faire expertiser <avant coulage>', 'À traiter'],
 ['2', 'Mineure', 'Dalle R+1', 'Épaufrure d’angle', 'Reprendre au mortier de réparation', 'En cours'],
 ['3', 'Mineure', 'Façade nord', 'x'.repeat(180), '- Contrôler\n- Photographier', 'Traité']] };
const base = {
 titre: 'Rapport d’inspection — Résidence Les Œillets', sousTitre: 'Visite du 14/12/2026', projet: 'Résidence Les Œillets', mission: 'Mission de suivi structure', date: '14/12/2026',
 cartouche: [['Type', 'Rapport d’inspection'], ['Périmètre', 'Bâtiment A · Niveau 2'], ['Lot', 'Gros œuvre'], ['Date', '14/12/2026'], ['Référence', 'R&D-<42> "x"']],
 sections: [
  { titre: 'Résumé', texte: 'Le bâtiment est globalement conforme.\nDeux écarts à traiter avant coulage de la dalle haute.' },
  { titre: 'Points de vigilance', texte: 'À surveiller :', points: ['Étaiement à vérifier', 'Humidité en sous-face & joints', 'Caractères <b>spéciaux</b> "guillemets" \'apostrophes\''] },
  { titre: 'Marche à suivre', etapes: ['Relever', 'Faire valider', 'Reprendre'] },
  { titre: 'Écarts constatés (classés par gravité)', tableau },
  { titre: 'Texte très long', texte: long, points: ['M'.repeat(300)] },
  { titre: 'Actions à mener', tableau: { entetes: ['Action', 'Responsable', 'Échéance'], lignes: [['Faire expertiser le poteau P3', 'BET structure', '2026-12-20']] } }
 ],
 pieces: ['photo-1.jpg', 'plan R+1 (rév. B).pdf'], piecesNote: 'Pièces jointes : listées sans analyse par l’IA.', mention: 'Rapport rédigé par l’IA à partir des données du projet. À relire avant diffusion.'
};
const vide = { titre: '', sections: [] };
const corps = 'Monsieur le Directeur,\n\nNous vous écrivons au sujet du chantier « Les Œillets » (12 rue de l’Église, 75011 Paris) & de ses réserves <urgentes>.\n\nNous demandons :\n- une prolongation de 15 jours\n- un avenant\n\nPièces jointes :\n- plan.pdf\n- photo.jpg\n\nCordialement,\nM. Fall\nBeen11 SARL';
const cas = {
 'rapport-complet': ['rapport', base], 'suivi-complet': ['suivi', Object.assign({}, base, { titre: 'Suivi des actions' })],
 'demande-complet': ['demande', Object.assign({}, base, { titre: 'Demande de validation de ferraillage', cartouche: [['Objet', 'Validation'], ['Destinataire', 'Bureau de contrôle'], ['Référence', 'D-2026-14'], ['Échéance', '20/12/2026']] })],
 'courrier-complet': ['courrier', { objet: 'Demande de prolongation de délai — Les Œillets', corps, destinataire: 'Mairie de Paris 11e\nService urbanisme', projet: 'Les Œillets', lieu: 'Paris', date: '14/12/2026', mention: 'Modèle générique : à relire par vous avant envoi.' }],
 'rapport-vide': ['rapport', vide], 'suivi-vide': ['suivi', vide], 'demande-vide': ['demande', vide], 'courrier-vide': ['courrier', {}],
 'rapport-inconnu': ['inconnu', { titre: 'x', sections: [{ titre: 'A', texte: null, points: [null, '', 'ok'], tableau: { entetes: ['a'], lignes: [[], [null]] } }] }],
 'rapport-controle': ['rapport', { titre: 'Ctrl\u0000\u0001\u0008 ok\uD800', sections: [{ titre: 'T\u000B', texte: 'a\u0000b\tc' }] }]
};
const files = [];
for (const [n, [m, c]] of Object.entries(cas)) { const f = path.join(OUT, n + '.docx'); fs.writeFileSync(f, D.buildBytes(m, c)); files.push([n, f, m, c]); }
ok(D.MIME === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'type MIME');
ok(D.build('rapport', base) instanceof Blob && D.build('rapport', base).size > 1000, 'build -> Blob');
ok(D.crc32(Buffer.from('123456789')) === 0xCBF43926, 'CRC32 de référence');
const sh = (c, a) => cp.spawnSync(c, a, { encoding: 'utf8' });
for (const [n, f, m, c] of files) {
 const u = sh('unzip', ['-t', f]); ok(u.status === 0 && /No errors/.test(u.stdout), n + ' : unzip -t');
 const x = sh('unzip', ['-p', f, 'word/document.xml']);
 ok(!/<b>spéciaux/.test(x.stdout) && !/\u0000/.test(x.stdout), n + ' : contenu échappé');
 for (const part of ['word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/header1.xml', 'word/footer1.xml', '[Content_Types].xml']) {
  const p = sh('python3', ['-c', 'import sys,zipfile,xml.dom.minidom as m;m.parseString(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))', f, part]); ok(p.status === 0, n + ' : XML bien formé ' + part + (p.stderr ? ' ' + p.stderr.slice(-200) : ''));
 }
}
/* python-docx */
const py = sh('python3', ['-c', `
import sys,json,docx
r={}
for f in sys.argv[1:]:
    d=docx.Document(f); s=d.sections[0]
    r[f.split('/')[-1]]={'p':len(d.paragraphs),'t':len(d.tables),'h':[p.text for p in d.paragraphs if p.style.name.lower().startswith('heading')][:3],'hdr':s.header.paragraphs[0].text,'ftr':s.footer.paragraphs[0].text,'w':s.page_width.mm,'hh':s.page_height.mm,'title':[p.text for p in d.paragraphs if p.style.name=='Title']}
print(json.dumps(r))`, ...files.map(f => f[1])]);
ok(py.status === 0, 'python-docx ouvre tous les fichiers ' + (py.stderr || '').slice(-300));
if (py.status === 0) { const R = JSON.parse(py.stdout);
 ok(R['rapport-complet.docx'].t >= 3 && R['rapport-complet.docx'].h.length >= 2, 'rapport : titres et tableaux'); ok(/Résidence/.test(R['rapport-complet.docx'].hdr) && /Page\s*sur/.test(R['rapport-complet.docx'].ftr.replace(/\d/g, '')), 'rapport : en-tête et pied de page ' + R['rapport-complet.docx'].ftr);
 ok(Math.round(R['rapport-complet.docx'].w) === 210 && Math.round(R['rapport-complet.docx'].hh) === 297, 'A4 portrait'); ok(Math.round(R['suivi-complet.docx'].w) === 297, 'suivi : A4 paysage');
 ok(R['courrier-complet.docx'].p > 8, 'courrier : paragraphes'); ok(R['rapport-complet.docx'].title[0].includes('Œillets'), 'titre accentué conservé'); }
/* LibreOffice -> PDF -> PNG */
const pdfDir = path.join(OUT, 'pdf'); fs.mkdirSync(pdfDir, { recursive: true });
const lo = sh('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', pdfDir, ...files.map(f => f[1])]); ok(lo.status === 0, 'LibreOffice convertit en PDF');
for (const [n] of files) {
 const pdf = path.join(pdfDir, n + '.pdf'); ok(fs.existsSync(pdf), n + ' : PDF produit');
 if (fs.existsSync(pdf)) { sh('pdftoppm', ['-png', '-r', '60', '-f', '1', '-l', '3', pdf, path.join(OUT, n)]); const pg = sh('pdfinfo', [pdf]).stdout.match(/Pages:\s+(\d+)/); console.log('  pages', n, pg && pg[1]); }
}
console.log(fails ? fails + ' échec(s)' : 'tout est bon'); process.exit(fails ? 1 : 0);
