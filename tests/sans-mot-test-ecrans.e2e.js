/* Test : plus aucun « TEST » visible dans les écrans du fichier de connexion (premier projet, invitation, essai terminé) ni dans les textes de l'interface.
   Les messages utiles restent (« Version d'essai », « Période d'essai terminée »). Lancer : node tests/sans-mot-test-ecrans.e2e.js */
const fs=require('fs'), path=require('path'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const R=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const ad=R('supabase-adapter.js'), ix=R('index.html');
/* textes visibles : contenu de balises dans les chaînes de l'adaptateur */
ok(!/<div class="tst">[^<]*\bTEST\b/.test(ad),'étiquette des écrans de connexion sans « TEST »');
ok((ad.match(/<div class="tst">Version d’essai<\/div>/g)||[]).length>=4,'le message « Version d’essai » est gardé (4 écrans)');
ok(/Période d’essai terminée/.test(ad),'« Période d’essai terminée » gardé');
ok(!/version test\b/i.test(ad)&&!/version test\b/i.test(ix.replace(/\/\*[\s\S]*?\*\//g,'')),'plus de « version test » dans les textes');
const vis=[...ad.matchAll(/(?:screen|miniAlert|alert|toast)\('([^']*)'/g)].map(m=>m[1]).join(' ');
ok(!/\bTEST\b/.test(vis),'aucun « TEST » dans les écrans de l\'adaptateur');
const html=ix.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<style[\s\S]*?<\/style>/g,'');
ok(!/\bTEST\b/.test(html.replace(/<!--[\s\S]*?-->/g,'')),'aucun « TEST » dans le HTML visible de index.html');
ok(!/<title>[^<]*TEST/i.test(ix),'titre de la page sans « TEST »');
console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
