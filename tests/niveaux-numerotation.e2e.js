/* Les niveaux d'un bâtiment sont numérotés du plus haut (numéro le plus grand) au plus bas (numéro 1). Lancer : node tests/niveaux-numerotation.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage({viewport:{width:1100,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(URL_); await p.waitForTimeout(1200);
 const r=await p.evaluate(()=>{ const L=['R+5','R+4','R+3','R+2','R+1','R+0','SS1','SS2']; state.nivBat=state.nivBat||{}; L.forEach(x=>state.nivBat[x]='B1'); const h=archLvHtml('B1',L); const d=document.createElement('div'); d.innerHTML=h; return [...d.querySelectorAll('.lv-t')].map(e=>e.querySelector('.lv-n').textContent+':'+e.dataset.lv); });
 ok(r.join(',')==='8:R+5,7:R+4,6:R+3,5:R+2,4:R+1,3:R+0,2:SS1,1:SS2','numérotation décroissante : '+r.join(','));
 ok(errs.length===0,'aucune erreur de page : '+errs.join('|'));
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
