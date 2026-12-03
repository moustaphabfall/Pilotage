/* Test : l'export PDF ne dépend d'aucun CDN (jsPDF et autotable sont locaux et gardés hors connexion par sw.js). Lancer : node tests/pdf-local.test.js */
const fs=require('fs'),path=require('path'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const R=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'); const ix=R('index.html'), sw=R('sw.js');
const i=ix.indexOf('function loadPdfLibs()'), blk=ix.slice(i,i+1600);
ok(i>0&&!/https?:\/\//.test(blk),'loadPdfLibs : aucune adresse externe');
ok(/lib\/jspdf\.umd\.min\.js/.test(blk)&&/lib\/jspdf\.plugin\.autotable\.min\.js/.test(blk),'loadPdfLibs : fichiers locaux');
ok(fs.existsSync(path.join(__dirname,'..','lib/jspdf.umd.min.js'))&&fs.existsSync(path.join(__dirname,'..','lib/jspdf.plugin.autotable.min.js')),'fichiers jsPDF présents dans lib/');
ok(/\.\/lib\/jspdf\.umd\.min\.js/.test(sw)&&/\.\/lib\/jspdf\.plugin\.autotable\.min\.js/.test(sw),'sw.js garde jsPDF hors connexion');
const j=ix.indexOf('async function pesExporter'); ok(j>0&&!/https?:\/\//.test(ix.slice(j,j+3000)),'export de l’espace Plan : aucune adresse externe');
console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
