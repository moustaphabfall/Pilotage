/* Fiche technique de test fabriquée : échangeur à plaques, vue de dessus et vue de face cotées (aucune donnée réelle).
   Emprise : 80 cm x 45 cm, hauteur 150 cm ; deux raccordements sur la vue de dessus. Utilisée par les tests, jamais par l'application. */
const fs=require('fs'),path=require('path');
function fabriquer(){
  const src=fs.readFileSync(path.join(__dirname,'..','lib','jspdf.umd.min.js'),'utf8');
  const sandbox={window:{},self:{},navigator:{userAgent:'node'},document:undefined,atob:globalThis.atob,btoa:globalThis.btoa}; sandbox.window=sandbox; sandbox.self=sandbox;
  new Function('window','self','navigator','module','exports',src+'\n;this.__J=(typeof jspdf!=="undefined"?jspdf:(window.jspdf||null));').call(sandbox,sandbox,sandbox,sandbox.navigator,undefined,undefined);
  const jsPDF=(sandbox.__J||sandbox.jspdf).jsPDF; const d=new jsPDF({unit:'mm',format:'a4'});
  d.setFontSize(16); d.text('FICHE TECHNIQUE - ECHANGEUR A PLAQUES EP-300',15,20);
  d.setFontSize(10); d.text('Puissance : 300 kW   Circuit primaire 90/70   Circuit secondaire 60/40',15,28);
  d.text('Poids a vide : 120 kg   Raccordements : DN50',15,34);
  /* vue de dessus a l'echelle 1:5 : 800 x 450 mm -> 160 x 90 mm */
  d.setFontSize(11); d.text('VUE DE DESSUS',15,48);
  d.setLineWidth(0.6); d.rect(30,60,160,90);
  d.setLineWidth(0.2); d.line(30,155,190,155); d.line(30,152,30,158); d.line(190,152,190,158); d.setFontSize(10); d.text('800 mm',100,162,{align:'center'});
  d.line(197,60,197,150); d.line(194,60,200,60); d.line(194,150,200,150); d.text('450 mm',203,105,{angle:90});
  d.circle(45,75,4); d.text('Entree primaire DN50',50,70); d.circle(175,135,4); d.text('Sortie secondaire DN50',120,148);
  d.setFontSize(11); d.text('VUE DE FACE',15,180);
  d.setLineWidth(0.6); d.rect(30,188,160,60); d.setLineWidth(0.2); d.line(15,188,15,248); d.line(12,188,18,188); d.line(12,248,18,248); d.setFontSize(10); d.text('1500 mm',10,225,{angle:90});
  return Buffer.from(d.output('arraybuffer'));
}
module.exports={fabriquer};
if(require.main===module){ const out=process.argv[2]||'fiche-echangeur-test.pdf'; fs.writeFileSync(out,fabriquer()); console.log('écrit',out); }
