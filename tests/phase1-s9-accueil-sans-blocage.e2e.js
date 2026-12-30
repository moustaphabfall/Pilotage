/* Phase 1 · S9 : l'alerte de stockage ne doit JAMAIS bloquer l'écran d'accueil / de connexion (sans session).
   Reproduit le blocage constaté sur v635 : ~4 s après l'ouverture, une fenêtre modale recouvre la page et les champs ne sont plus saisissables.
   Lancer : node tests/phase1-s9-accueil-sans-blocage.e2e.js [racine]   (racine par défaut : le dépôt) */
const {chromium}=require('playwright'); const path=require('path');
const RACINE=process.argv[2]||path.join(__dirname,'..'); const URL_='file://'+path.join(RACINE,'index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const c=await b.newContext({viewport:{width:390,height:844}}); const p=await c.newPage();
 await p.route(/^https?:/,r=>r.abort());
 /* navigateur qui refuse le stockage durable, comme sur iPhone / navigateur sans installation */
 await p.addInitScript(()=>{ try{ Object.defineProperty(navigator,'storage',{value:{persisted:async()=>false,persist:async()=>false,estimate:async()=>({usage:1,quota:100})},configurable:true}); }catch(e){} });
 await p.goto(URL_); await p.waitForTimeout(6500);   /* sans session : ni projet ni utilisateur */
 /* un champ de saisie posé au centre de l'écran, comme les champs de l'écran de connexion */
 const r=await p.evaluate(()=>{ const i=document.createElement('input'); i.id='champ-essai'; i.style.cssText='position:fixed;left:40px;top:300px;width:300px;height:44px;z-index:2147483000'; document.body.appendChild(i);
  const o=document.getElementById('miniPromptOverlay'); const haut=document.elementFromPoint(150,322);
  return {overlay:o?getComputedStyle(o).display:'absent',msg:(document.getElementById('miniPromptMsg')||{}).textContent||'',champAtteignable:!!haut&&(haut.id==='champ-essai')}; });
 ok(r.overlay==='none'||r.overlay==='absent','sans session : aucune fenêtre modale ouverte 6,5 s après l’ouverture (affichage : '+r.overlay+' ; texte : « '+r.msg.slice(0,60)+' »)');
 ok(r.champAtteignable,'sans session : le champ de saisie reste atteignable (rien ne le recouvre)');
 await p.fill('#champ-essai','essai',{timeout:3000}).then(()=>ok(true,'')).catch(()=>ok(false,'sans session : le champ ne peut pas être saisi (bloqué)'));
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
