/* Démarrage avec saisies non envoyées + version en ligne plus récente : fusion à trois, plus de « gardées de côté », copie de secours datée avant adoption.
   Faux serveur en mémoire, aucun réseau. Lancer : node tests/sauvegarde-demarrage.e2e.js  (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ if(await f()) return true; await att(300); } return false; }
const calme=P=>jusque(()=>P.page.evaluate(()=>!sbDirty()&&!sbBusy),20000);
const alerte=P=>P.page.evaluate(()=>(window.__al||[]).join(' | ')+' '+((document.getElementById('miniPromptMsg')||{}).textContent||''));
const espion=()=>{ window.__al=[]; const t=setInterval(()=>{ if(typeof window.miniAlert==='function'&&!window.__w){ window.__w=1; clearInterval(t); const o=window.miniAlert; window.miniAlert=function(m){ window.__al.push(String(m)); return o.apply(this,arguments); }; } },2); };
const serveurEtat=base=>{ const m=base.meta(); let s=''; for(let k=0;k<m.n;k++) s+=base.docs.get('pilotage/p'+k).data.s; return JSON.parse(s); };
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']}); const t0=Date.now();
 const amorce=async base=>{ const W=await S.ouvrirClient(b,base,url,'A'); await att(7000); await W.ctx.close(); };
 /* prépare : A à jour, A coupé du réseau fait ses saisies (non envoyées), A fermé, B enregistre, A rouvre dans le même navigateur */
 async function scenario(fnA,fnB,opt){
   opt=opt||{}; const base=S.creerBase(); await amorce(base);
   const A=await S.ouvrirClient(b,base,url,'A'); await att(8000); await calme(A);
   const B=await S.ouvrirClient(b,base,url,'B'); await att(8000); await calme(B);
   let coupe=true; const orig=base.requete.bind(base);
   base.requete=(u,q)=>{ if(coupe&&u==='ua'&&(q.table==='docs'||q.table==='media')) return {data:null,error:{message:'réseau coupé'}}; return orig(u,q); };
   await A.page.evaluate(fnA); await att(3000);
   const dirtyA=await A.page.evaluate(()=>sbDirty()); 
   const nb0=base.ecritures.filter(e=>e.u==='ub'&&e.path==='pilotage/meta'&&e.op==='ecrit').length;
   await B.page.evaluate(fnB); await jusque(async()=>base.ecritures.filter(e=>e.u==='ub'&&e.path==='pilotage/meta'&&e.op==='ecrit').length>nb0,30000); await calme(B); await att(2500);
   let B2=null; if(opt.onglet){ B2=await S.ouvrirClient(b,base,url,'B',{ctx:B.ctx}); await att(6000); }
   const ctx=A.ctx; await ctx.addInitScript(espion); await A.page.close(); coupe=false; const w0=base.nbMeta();
   const A2=await S.ouvrirClient(b,base,url,'A',{ctx}); await att(9000); await calme(A2); await att(4000);
   return {base,A2,B,B2,dirtyA,w0};
 }
 const tousIds=P=>P.page.evaluate(()=>state.tasks.map(x=>x.id));

 /* (a) saisies de A + saisies de B : tout est conservé, aucun message « gardées de côté », renvoyé en ligne */
 { const r=await scenario(()=>{ state.tasks.push({id:'T-A1',quoi:'Ajout Alice',niveau:'R+0',etat:'afaire',pct:0}); state.tasks[2].quoi='Titre changé par Alice'; persist(); },
                          ()=>{ state.tasks.push({id:'T-B1',quoi:'Ajout Ibrahim',niveau:'R+0',etat:'afaire',pct:0}); state.tasks[5].pct=50; persist(); });
   const {base,A2}=r; ok(r.dirtyA,'(a) A avait bien des saisies non envoyées');
   const t=await A2.page.evaluate(()=>({ids:state.tasks.map(x=>x.id),q2:state.tasks[2].quoi,p5:state.tasks[5].pct}));
   ok(t.ids.includes('T-A1')&&t.ids.includes('T-B1')&&t.q2==='Titre changé par Alice'&&t.p5===50,'(a) A voit ses saisies ET celles de B '+JSON.stringify({a:t.ids.includes('T-A1'),b:t.ids.includes('T-B1'),q2:t.q2,p5:t.p5}));
   const msg=await alerte(A2); ok(!/gardées de côté/.test(msg),'(a) plus de message « gardées de côté » : '+msg.slice(0,100));
   ok(/rattachées/.test(msg),'(a) message court rassurant');
   const e=serveurEtat(base); ok(e.tasks.some(x=>x.id==='T-A1')&&e.tasks.some(x=>x.id==='T-B1')&&e.tasks[2].quoi==='Titre changé par Alice'&&e.tasks[5].pct===50,'(a) le serveur contient les deux séries de saisies');
   ok(await A2.page.evaluate(()=>protCopies().length)>=1,'(a) une copie de secours datée a été gardée avant adoption');
   const w=base.nbMeta(); await att(10000); ok(base.nbMeta()===w,'(a)(d) aucune écriture en boucle ensuite');
   ok(base.nbMeta()-r.w0<=4,'(d) peu de versions écrites ('+(base.nbMeta()-r.w0)+')');
   ok(!A2.m.erreurs.length&&A2.m.navs===1,'(a) aucune erreur ni rechargement '+A2.m.erreurs.slice(0,2).join('|'));
   await A2.ctx.close(); await r.B.ctx.close(); }

 /* (b) même champ des deux côtés : version en ligne gagne, valeur locale en copie, message précis */
 { const r=await scenario(()=>{ state.tasks[3].quoi='Valeur Alice'; state.tasks.push({id:'T-A2',quoi:'Ajout Alice 2',niveau:'R+0',etat:'afaire',pct:0}); persist(); },
                          ()=>{ state.tasks[3].quoi='Valeur Ibrahim'; persist(); });
   const {base,A2}=r; const q=await A2.page.evaluate(()=>({q:state.tasks[3].quoi,a:state.tasks.some(x=>x.id==='T-A2')}));
   ok(q.q==='Valeur Ibrahim'&&q.a,'(b) la version en ligne gagne sur le champ commun, l’ajout de A est gardé');
   const msg=await alerte(A2); ok(/Valeur Ibrahim|Ouvrage 3|quoi/.test(msg)&&/🛟/.test(msg)&&/des deux côtés/.test(msg)&&/un élément/.test(msg)&&!/majLe/.test(msg),'(b) message précis : '+msg.slice(0,260));
   const cop=await A2.page.evaluate(()=>protCopies().filter(c=>c.s.indexOf('Valeur Alice')>=0).length); ok(cop>=1,'(b) la valeur locale est dans une copie de secours');
   const e=serveurEtat(base); ok(e.tasks[3].quoi==='Valeur Ibrahim'&&e.tasks.some(x=>x.id==='T-A2'),'(b) serveur : valeur en ligne + ajout de A');
   await A2.ctx.close(); await r.B.ctx.close(); }

 /* (c) suppressions : A supprime un élément que B a modifié ; B supprime un élément que A a modifié ; suppression simple suivie */
 { const r=await scenario(()=>{ state.tasks=state.tasks.filter(x=>x.id!=='T-7'&&x.id!=='T-9'); state.tasks.find(x=>x.id==='T-8').quoi='Modifié par Alice'; persist(); },
                          ()=>{ state.tasks.find(x=>x.id==='T-7').quoi='Modifié par Ibrahim'; state.tasks=state.tasks.filter(x=>x.id!=='T-8'); persist(); });
   const {base,A2}=r; const ids=await tousIds(A2);
   ok(ids.includes('T-7'),'(c) supprimé par A mais modifié en ligne : l’élément reste (version en ligne)');
   ok(!ids.includes('T-9'),'(c) supprimé par A et resté intact en ligne : supprimé');
   ok(ids.includes('T-8'),'(c) supprimé en ligne mais modifié par A : gardé');
   const msg=await alerte(A2); ok(/🛟/.test(msg),'(c) conflit de suppression signalé : '+msg.slice(0,200));
   const e=serveurEtat(base); ok(!e.tasks.some(x=>x.id==='T-9')&&e.tasks.some(x=>x.id==='T-8'),'(c) serveur cohérent');
   await A2.ctx.close(); await r.B.ctx.close(); }

 /* (e) onglet B déjà ouvert pendant que A a des saisies en attente */
 { const r=await scenario(()=>{ state.tasks.push({id:'T-A3',quoi:'Ajout Alice 3',niveau:'R+0',etat:'afaire',pct:0}); persist(); },
                          ()=>{ state.tasks.push({id:'T-B3',quoi:'Ajout Ibrahim 3',niveau:'R+0',etat:'afaire',pct:0}); persist(); },{onglet:true});
   const {base,A2,B,B2}=r;
   ok(await jusque(async()=>{ const a=await tousIds(A2), c=await tousIds(B), d=await tousIds(B2); return [a,c,d].every(l=>l.includes('T-A3')&&l.includes('T-B3')); },40000),'(e) A, onglet B et onglet B2 finissent avec les deux ajouts');
   ok(!/gardées de côté/.test(await alerte(A2)+await alerte(B)+await alerte(B2)),'(e) aucun message « gardées de côté »');
   const w=base.nbMeta(); await att(10000); ok(base.nbMeta()===w,'(e)(d) stable, pas de boucle');
   ok(!A2.m.erreurs.length&&!B.m.erreurs.length&&!B2.m.erreurs.length,'(e) aucune erreur de page');
   await A2.ctx.close(); await B.ctx.close(); }

 await b.close(); srv.close(); console.log(n+' vérifications, '+bad+' échec(s), '+Math.round((Date.now()-t0)/1000)+' s'); process.exit(bad?1:0);
})();
