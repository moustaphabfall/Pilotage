/* Test : la coupe 2D de la dalle ne dessine plus d'armatures, et la phrase « Armatures de la bande dessinées après le calcul » a disparu.
   Lancer : node tests/dalle-sans-aciers.test.js */
const fs=require('fs'), path=require('path'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const s=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const i=s.indexOf('function dlCoupeSvg'), j=s.indexOf('/* marqueurs des charges supplémentaires',i);
ok(i>0&&j>i,'fonction dlCoupeSvg trouvée');
const f=new Function('pcMatFills',s.slice(i,j)+';return dlCoupeSvg;')(()=>({f:'#ccc'}));
const add=()=>{}, DC=()=>({svg:'',box:{}}), FL=()=>({svg:'',box:{}});
for(const mat of ['beton_arme','acier','bois','beton_precontraint','aluminium','maconnerie']){
 const out=f({h_cm:20,enrobage_cm:2},0,0,DC,FL,add,[],mat);
 ok((out.match(/<circle/g)||[]).length===0,mat+' : aucun point d’acier dans la coupe');
 ok(!/pcm-rebar/.test(out),mat+' : aucune couleur d’armature dans la coupe');
 ok(!/dl-c/.test(out)&&!/enrobage_cm/.test(out),mat+' : plus de cote d\u2019enrobage dans la coupe');
 ok((out.match(/<rect/g)||[]).length===1,mat+' : la coupe du matériau reste dessinée');
}
ok(!s.includes('dessinées après le calcul'),'phrase « Armatures de la bande dessinées après le calcul » retirée');
console.log((n-bad)+'/'+n+' verts'); process.exit(bad?1:0);
