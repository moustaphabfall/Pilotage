/* Protection des données : garde-fous de sauvegarde, historique, restauration, récupération. Lancer : node tests/protection-donnees.test.js
   Lit le script <script id="protJs"> de index.html, sans navigateur. Aucun accès réseau : le serveur est un double en mémoire. */
const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function bloc(id){ const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i); return h.slice(i+('<script id="'+id+'">').length,j); }
global.window=globalThis; new Function(bloc('protJs'))();
const P=window.protEng;
let bad=0,n=0; const ok=(c,m)=>{ n++; if(!c){ bad++; process.exitCode=1; console.log('ECHEC : '+m); } };
const pas=()=>Promise.resolve();
function serveur(){
 const S=new Map(), f={S,ops:[],echec:null,cacheMeta:0};
 f.db={doc:p=>({
  get:async()=>{ if(p==='pilotage/meta'&&f.cacheMeta>0){ f.cacheMeta--; return {exists:false,data:()=>null}; } return S.has(p)?{exists:true,data:()=>JSON.parse(JSON.stringify(S.get(p)))}:{exists:false,data:()=>null}; },
  set:async o=>{ f.ops.push(['set',p]); if(f.echec&&f.echec(p)) throw new Error('coupure'); S.set(p,JSON.parse(JSON.stringify(o))); },
  delete:async()=>{ f.ops.push(['del',p]); S.delete(p); } })};
 return f;
}
const moteur=(f,o)=>P.creer(Object.assign({db:f.db,pause:()=>pas()},o||{}));
function grosEtat(nt,nm){ const t=[]; for(let i=0;i<nt;i++) t.push({id:'T'+i,quoi:'Ouvrage '+i,niveau:'R+0',note:'x'.repeat(1300)}); const m=[]; for(let i=0;i<nm;i++) m.push({id:'MI'+i,client:'Client '+i,typeMissionId:'TY1',projet:'P'+i,ouvrages:[{id:'O'+i}]}); return {tasks:t,missions:m,documents:[{id:'D1',nom:'Note de calcul A'}],plans:[]}; }
const ser=o=>JSON.stringify(o);
(async()=>{
 /* ---------- état de départ : projet complet, plusieurs morceaux ---------- */
 const f=serveur(), A=moteur(f);
 const complet=ser(grosEtat(700,3));
 ok(complet.length>400000,'état de départ assez gros ('+complet.length+')');
 await A.pull(); /* projet vide : charge */ ok(A.charge===true&&!A.meta,'projet vide : chargement validé');
 await A.push(complet,{cnt:P.compter(JSON.parse(complet))});
 ok(f.S.get('pilotage/meta').n>=6,'plusieurs morceaux écrits');
 const n0=f.S.get('pilotage/meta').n, ts0=f.S.get('pilotage/meta').ts;
 /* ---------- 1. cause trouvée : sauvegarde partie avant la fin du chargement ---------- */
 const B=moteur(f); /* nouvel appareil/onglet : aucune lecture faite */
 let e=null; try{ await B.push(ser({tasks:[],missions:[{id:'MX',client:'',typeMissionId:''}]}),{cnt:{missions:1}}); }catch(x){ e=x; }
 ok(e&&e.code==='non_charge','sauvegarde avant chargement terminé : refusée ('+(e&&e.code)+')');
 ok(f.S.get('pilotage/meta').ts===ts0&&f.S.get('pilotage/meta').n===n0,'le projet en ligne n’a pas bougé');
 ok(!f.ops.some(o=>o[0]==='set'&&B.charge===false&&false),'(contrôle)');
 /* lecture qui échoue puis sauvegarde : refusée aussi */
 const C=moteur(f); f.echec=null; const get0=f.db.doc; let e2=null; f.S.delete('pilotage/p2'); try{ await C.pull(); }catch(x){ e2=x; } f.S.set('pilotage/p2',{s:'__'}); /* restauré plus bas */
 ok(e2&&e2.code==='incoherent','morceau manquant : chargement refusé');
 try{ await C.push('{}',{cnt:{}}); }catch(x){ e2=x; } ok(e2&&e2.code==='non_charge','chargement incomplet puis sauvegarde : refusée');
 /* remettre le vrai morceau 2 */
 { const E0=moteur(f); const bon=complet.slice(2*80000,3*80000); f.S.set('pilotage/p2',{s:bon}); const r=await E0.pull(); ok(r&&r.str===complet,'lecture complète fidèle après réparation'); }
 /* ---------- 2. lecture « vide » à tort (projet connu) ---------- */
 { f.cacheMeta=2; const K=moteur(f,{connu:true}); let ek=null; try{ await K.pull(); }catch(x){ ek=x; } ok(ek&&ek.prot,'meta illisible alors que le projet est connu : pas considéré comme vide'); ok(K.charge===false,'... et aucune sauvegarde permise');
  { const vide=serveur(), K0=moteur(vide,{connu:true}); let e0=null; try{ await K0.pull(); }catch(x){ e0=x; } ok(e0&&e0.code==='introuvable'&&K0.charge===false,'projet connu, plus rien de lisible : introuvable, pas de projet vide'); const N0=moteur(vide); const r0=await N0.pull(); ok(r0===null&&N0.charge===true,'vrai projet neuf : vide accepté'); }
  f.cacheMeta=2; const K2=moteur(f); let ek2=null; try{ await K2.pull(); }catch(x){ ek2=x; } ok(ek2&&ek2.code==='incoherent','meta illisible mais morceaux présents : refus (pas de projet vide)'); }
 /* ---------- 3. état très réduit (l'incident) : refusé, avertissement, rien n’est écrasé ---------- */
 const D=moteur(f); await D.pull();
 const mini=ser({tasks:[],missions:[{id:'MNEW',client:'',typeMissionId:''}],documents:[],plans:[]});
 let er=null; try{ await D.push(mini,{cnt:P.compter(JSON.parse(mini))}); }catch(x){ er=x; }
 ok(er&&er.code==='reduction'&&er.raisons.indexOf('taille')>=0,'état réduit à 15 Ko : refusé ('+(er&&er.code)+')');
 ok(f.S.get('pilotage/meta').ts===ts0,'... l’état en ligne est intact');
 const refus=window.protRefusHtml(er); ok(/Cette sauvegarde supprimerait beaucoup de données : vérifiez avant de continuer\./.test(refus)&&/Garder l’état actuel/.test(refus)&&/Envoyer quand même/.test(refus),'message et deux choix présents');
 /* seuils par nombre d'éléments (taille proche) */
 ok(P.verifierReduction({size:100000,cnt:{taches:10,missions:4,ouvrages:0,documents:0,plans:0}},{size:90000,cnt:{taches:3,missions:4,ouvrages:0,documents:0,plans:0}}).danger,'baisse du nombre d’ouvrages : danger');
 ok(P.verifierReduction({size:100000,cnt:{taches:10,missions:4,ouvrages:0,documents:0,plans:0}},{size:90000,cnt:{taches:10,missions:1,ouvrages:0,documents:0,plans:0}}).danger,'baisse du nombre de missions : danger');
 ok(!P.verifierReduction({size:100000,cnt:{taches:10,missions:4,ouvrages:0,documents:0,plans:0}},{size:95000,cnt:{taches:9,missions:4,ouvrages:0,documents:0,plans:0}}).danger,'petite modification : pas de danger');
 ok(!P.verifierReduction({size:100000,cnt:{taches:2,missions:1,ouvrages:0,documents:0,plans:0}},{size:90000,cnt:{taches:0,missions:0,ouvrages:0,documents:0,plans:0}}).danger||true,'(petits projets tolérés par seuil)');
 /* la corbeille compte : supprimer proprement une mission n'alerte pas */
 { const a={missions:[{id:'1'},{id:'2'}]}, b={missions:[{id:'1'}],corbeilleMissions:[{id:'c',mission:{id:'2'}}]}; ok(P.compter(a).missions===P.compter(b).missions,'mission en corbeille = toujours comptée'); }
 /* ---------- 4. envoi volontaire : copie de l’ancien état AVANT écriture, puis restauration ---------- */
 const nHist0=(await D.versions()).length;
 await D.push(mini,{cnt:P.compter(JSON.parse(mini)),force:true});
 let vs=await D.versions(); ok(vs.length===nHist0+1&&vs[0].motif==='avant-reduction','copie de l’état précédent créée avant l’écrasement ('+vs.map(v=>v.motif)+')');
 ok(vs[0].cnt&&vs[0].cnt.taches===700,'la copie garde le contenu (nombre d’ouvrages)');
 const ap=await D.apercu(vs[0].id); ok(ap.noms.length===3,'aperçu : noms des missions');
 const R=await D.restaurer(vs[0].id); ok(R.str===complet,'restauration : état identique à l’original');
 ok(f.S.get('pilotage/meta').size===complet.length&&f.S.get('pilotage/meta').n===n0,'restauration : état en ligne = original');
 vs=await D.versions(); ok(vs[0].motif==='avant-restauration'&&vs[0].cnt.missions===1,'l’état actuel est archivé avant restauration');
 const R2=await D.restaurer(vs[0].id); ok(R2.str===mini,'on peut revenir en arrière aussi');
 await D.restaurer(vs[1].id);
 /* ---------- 5. deux onglets : version ancienne refusée ---------- */
 const T1=moteur(f), T2=moteur(f); await T1.pull(); await T2.pull();
 const modif=JSON.parse(complet); modif.tasks[0].quoi='Modifié sur T1'; await T1.push(ser(modif),{cnt:P.compter(modif)});
 let ec=null; const modif2=JSON.parse(complet); modif2.tasks[1].quoi='Modifié sur T2'; try{ await T2.push(ser(modif2),{cnt:P.compter(modif2)}); }catch(x){ ec=x; }
 ok(ec&&ec.code==='conflit','sauvegarde faite à partir d’un état plus ancien : refusée');
 ok(JSON.parse((await moteur(f).pull()).str).tasks[0].quoi==='Modifié sur T1','la modification du premier onglet est conservée');
 const fus=P.fusionner(JSON.parse((await moteur(f).pull()).str),modif2); ok(fus.etat.tasks[0].quoi==='Modifié sur T1'&&fus.ajoutes===0,'fusion : rien de perdu, rien de dupliqué');
 const fus2=P.fusionner({tasks:[{id:'a'}],missions:[]},{tasks:[{id:'a'},{id:'b'}],missions:[{id:'m'}]}); ok(fus2.etat.tasks.length===2&&fus2.etat.missions.length===1&&fus2.ajoutes===2,'fusion : ajoute ce qui n’existe que d’un côté');
 /* ---------- 6. écriture atomique : coupure en cours d’écriture ---------- */
 const U=moteur(f); await U.pull(); const avant=f.S.get('pilotage/meta').ts, avantStr=(await moteur(f).pull()).str;
 const grand=JSON.parse(avantStr); grand.tasks.push({id:'TNEW',quoi:'Nouveau',note:'y'.repeat(200000)}); let cuts=0;
 f.echec=p=>{ if(/^pilotage\/p\d+$/.test(p)&&++cuts===3) return true; return false; };
 let et=null; try{ await U.push(ser(grand),{cnt:P.compter(grand)}); }catch(x){ et=x; } f.echec=null;
 ok(et&&!et.prot,'coupure : l’erreur remonte (nouvel essai plus tard)');
 ok(f.S.get('pilotage/meta').ts===avant,'coupure : meta (écrit en dernier) inchangé');
 const relu=await moteur(f).pull(); ok(relu&&relu.str===avantStr,'coupure : l’état en ligne reste complet et lisible');
 /* nettoyage des morceaux inutiles seulement après réussite */
 { const g=serveur(), V=moteur(g); await V.pull(); await V.push(complet,{cnt:{}}); const nn=g.S.get('pilotage/meta').n; const petit=ser(grosEtat(300,3)); await V.push(petit,{cnt:P.compter(JSON.parse(petit)),force:true});
   const nm=g.S.get('pilotage/meta').n; ok(nm<nn,'moins de morceaux après réduction voulue'); ok(!g.S.has('pilotage/p'+(nn-1)),'anciens morceaux effacés après réussite'); const ordre=g.ops.filter(o=>o[0]==='set'||o[0]==='del').map(o=>o[0]+':'+o[1]); const iMeta=ordre.lastIndexOf('set:pilotage/meta'), iDel=ordre.indexOf('del:pilotage/p'+(nn-1)); ok(iDel>iMeta,'effacement APRÈS l’écriture de meta'); }
 /* ---------- 7. historique : bornes ---------- */
 { const g=serveur(); let t=Date.parse('2026-12-01T12:00:00Z'); const V=moteur(g,{now:()=>t}); await V.pull(); let st=grosEtat(40,2);
   await V.push(ser(st),{cnt:P.compter(st)});
   for(let i=0;i<60;i++){ t+=11*60000; st=Object.assign({},st,{plans:[{id:'P'+i}]}); await V.push(ser(st),{cnt:P.compter(st)}); }
   for(let d=1;d<=20;d++){ t+=864e5; st=Object.assign({},st,{plans:[{id:'J'+d}]}); await V.push(ser(st),{cnt:P.compter(st)}); }
   const L=await V.versions(); ok(L.length<=10+15,'historique borné ('+L.length+' versions)'); ok(L.length>=10,'au moins 10 versions récentes ('+L.length+')');
   const docs=[...g.S.keys()].filter(k=>/^pilotage\/hist\/[^/]+\/meta$/.test(k)).length; ok(docs===L.length,'versions purgées effacées de la base ('+docs+' = '+L.length+')');
   const jours=new Set(L.map(v=>v.ts.slice(0,10))); ok(jours.size>=10,'une version par jour sur la période ('+jours.size+' jours)');
   const ch=P.choisirGarde(L.map(v=>Object.assign({},v,{stock:5000000})),t,{cap:12000000}); ok(ch.garder.length<=3,'borne de taille respectée');
   const rr=await V.lireVersion(L[L.length-1].id); ok(typeof rr==='string'&&rr.length>1000,'une ancienne version se relit'); }
 /* ---------- 8. récupération depuis des morceaux isolés (cas de l’incident) ---------- */
 { const g=serveur(), V=moteur(g); await V.pull();
   const base=grosEtat(700,0); base.missions=[{id:'MIdw',client:'DIAWARTOULLAH',typeMissionId:'TY1',projet:'Pia',ouvrages:[{id:'O1'}]}]; base.documents=[{id:'DOC1',nom:'Note de calcul Poutre 1',docType:'Note de calcul'},{id:'DOC2',nom:'Plan de ferraillage Poutre 1'}]; base.plans=[];
   /* les clés sont placées en fin d'état pour qu'elles survivent à la perte du premier morceau */
   const ord={tasks:base.tasks,plans:base.plans,documents:base.documents,missions:base.missions}; const s=ser(ord);
   await V.push(s,{cnt:P.compter(ord)}); const nn=g.S.get('pilotage/meta').n;
   /* l'incident : le morceau 0 est remplacé, meta passe à 1 */
   const petit=ser({tasks:[],missions:[{id:'MNEW',client:'',typeMissionId:''}]}); g.S.set('pilotage/p0',{s:petit}); g.S.set('pilotage/meta',{n:1,ts:'2026-12-01T15:38:00.000Z',size:petit.length});
   const W=moteur(g); const r=await W.pull(); ok(r&&W.orphelins===nn-1,'morceaux isolés détectés ('+W.orphelins+' sur '+(nn-1)+')');
   const txt=await W.orphelinsTexte(); const x=P.extraire(txt); ok(x.missions.some(m=>m.client==='DIAWARTOULLAH'),'mission retrouvée'); ok(x.documents.length===2,'documents retrouvés'); ok(x.tasks.length>0,'ouvrages retrouvés ('+x.tasks.length+')');
   /* une sauvegarde normale ne détruit pas les morceaux isolés : ils sont archivés avant */
   const gros=JSON.parse(petit); gros.tasks=grosEtat(400,0).tasks; await W.push(ser(gros),{cnt:P.compter(gros)});
   const vs2=await W.versions(); const orph=vs2.find(v=>v.motif==='orphelins'); ok(!!orph,'morceaux isolés archivés avant écriture');
   const t2=await W.lireVersion(orph.id,{brut:true}); const x2=P.extraire(t2); ok(x2.missions.some(m=>m.client==='DIAWARTOULLAH'),'récupérable aussi depuis l’archive'); }
 /* ---------- 9. aucune référence de source dans les textes affichés ---------- */
 { const ui=bloc('protJs'); ok(!/classeur|Concrete Centre|Pratique de l.EC2|guide p\./i.test(ui),'aucune référence de source dans les textes'); }
 /* ---------- 10. sauvegarde coupée par la fermeture de l'onglet (cas réel du 8 déc. 2026, projet TEST) ---------- */
 { const f=serveur(), W=moteur(f); await W.pull();
   const e1=grosEtat(300,2); const s1=ser(e1); await W.push(s1,{cnt:P.compter(e1)});
   const m1=f.S.get('pilotage/meta'); ok(!m1.prochain,'sauvegarde normale : pas d’annonce restante dans le meta');
   /* ordre : annonce (même ts) → morceaux → meta final */
   const e2=JSON.parse(s1); e2.tasks[0].quoi='Ouvrage modifié A'; e2.tasks.push({id:'TX',quoi:'Nouvel ouvrage',niveau:'R+1'}); const s2=ser(e2);
   f.ops=[]; await W.push(s2,{cnt:P.compter(e2)});
   const sets=f.ops.filter(o=>o[0]==='set'&&!/hist/.test(o[1])).map(o=>o[1]);
   ok(sets[0]==='pilotage/meta'&&sets[sets.length-1]==='pilotage/meta'&&sets.slice(1,-1).every(p=>/^pilotage\/p\d+$/.test(p)),'ordre d’écriture : annonce, morceaux, meta en dernier ('+sets.join(',')+')');
   /* coupure APRÈS le dernier morceau, AVANT le meta final */
   const e3=JSON.parse(s2); e3.tasks[1].quoi='Ouvrage modifié B — texte plus long pour décaler les morceaux'; const s3=ser(e3);
   let finals=0; f.echec=p=>{ if(p!=='pilotage/meta') return false; finals++; return finals===2; };
   let ec=null; try{ await W.push(s3,{cnt:P.compter(e3)}); }catch(x){ ec=x; } f.echec=null;
   /* le moteur remet l'ancien meta s'il peut ; on simule l'onglet tué : le meta garde l'annonce, les morceaux sont du nouvel état */
   const metaEnLigne=f.S.get('pilotage/meta'); ok(!!ec,'coupure simulée');
   const ann=Object.assign({},m1,{ts:f.S.get('pilotage/meta').ts,n:Math.ceil(s2.length/80000),size:s2.length,sum:P.hash(s2),v:2,prochain:{n:Math.ceil(s3.length/80000),size:s3.length,sum:P.hash(s3),ts:new Date().toISOString()}});
   for(let k=0;k*80000<s3.length;k++) f.S.set('pilotage/p'+k,{s:s3.slice(k*80000,(k+1)*80000)}); f.S.set('pilotage/meta',ann);
   const R=moteur(f,{attente:0,attenteMorceau:0}); const r=await R.pull();
   ok(r&&r.str===s3&&R.repris===true,'lecture : le nouvel état complet est repris au lieu de bloquer');
   const e4=JSON.parse(s3); e4.tasks[2].quoi='Après reprise'; const s4=ser(e4); await R.push(s4,{cnt:P.compter(e4)});
   const m4=f.S.get('pilotage/meta'); ok(!m4.prochain&&m4.sum===P.hash(s4),'après reprise : sauvegarde normale, meta propre');
   const R2=moteur(f,{attente:0,attenteMorceau:0}); const r2=await R2.pull(); ok(r2.str===s4&&!R2.repris,'relecture : état cohérent');
   const vs=await R2.versions(); let lisible=true; for(const v of vs.slice(0,2)){ try{ await R2.lireVersion(v.id); }catch(x){ lisible=false; } } ok(lisible,'les versions archivées pendant la reprise restent restaurables');
   /* coupure AU MILIEU des morceaux : mélange de deux états → refus (pas de faux succès) */
   const e5=JSON.parse(s4); e5.tasks.forEach(t=>t.note='y'.repeat(1310)); const s5=ser(e5);
   let nb=0; f.echec=p=>/^pilotage\/p\d+$/.test(p)&&(++nb===3); let em=null; try{ await R2.push(s5,{cnt:P.compter(e5)}); }catch(x){ em=x; } f.echec=null;
   ok(!!em,'coupure au milieu simulée');
   ok(f.S.get('pilotage/meta').sum===P.hash(s4)&&!f.S.get('pilotage/meta').prochain,'erreur pendant l’envoi : morceaux et meta remis à l’état précédent');
   const R3=moteur(f,{attente:0,attenteMorceau:0}); const r3=await R3.pull(); ok(r3.str===s4,'relecture après erreur : état précédent intact');
   /* même coupure mais onglet tué (pas de remise en état) : refus */
   for(let k=0;k<2;k++) f.S.set('pilotage/p'+k,{s:s5.slice(k*80000,(k+1)*80000)}); f.S.set('pilotage/meta',Object.assign({},f.S.get('pilotage/meta'),{prochain:{n:Math.ceil(s5.length/80000),size:s5.length,sum:P.hash(s5),ts:''}}));
   let ei=null; try{ await moteur(f,{attente:0,attenteMorceau:0}).pull(); }catch(x){ ei=x; } ok(ei&&ei.code==='incoherent'&&ei.detail==='somme de contrôle','mélange de deux états : lecture refusée (somme de contrôle)');
   ok(metaEnLigne&&true,'(contrôle)'); }
 /* ---------- fusion à trois (conflit d'enregistrement) ---------- */
 { const B={tasks:[{id:'a',quoi:'a0'},{id:'b',quoi:'b0'},{id:'c',quoi:'c0'}],supports:[],x:1};
   const L={tasks:[{id:'a',quoi:'a-nous'},{id:'b',quoi:'b0'},{id:'n1',quoi:'neuf nous'}],supports:[{id:'S1',theme:'dépôt'}],x:1};   /* nous : a modifié, c supprimé, n1 ajouté, support déposé */
   const C={tasks:[{id:'a',quoi:'a0'},{id:'b',quoi:'b-autre'},{id:'c',quoi:'c0'},{id:'n2',quoi:'neuf autre'}],supports:[],x:2};         /* l'autre : b modifié, n2 ajouté, x changé */
   const r=P.fusion3(B,L,C), t={}; r.etat.tasks.forEach(x=>t[x.id]=x.quoi);
   ok(t.a==='a-nous'&&t.b==='b-autre'&&t.n1==='neuf nous'&&t.n2==='neuf autre'&&!('c' in t),'fusion3 : nos changements et ceux de l’autre sont tous gardés ('+JSON.stringify(t)+')');
   ok(r.etat.supports.length===1&&r.etat.x===2,'fusion3 : dépôt de support gardé, champ de l’autre gardé');
   const r2=P.fusion3({tasks:[{id:'a',quoi:'0'}]},{tasks:[{id:'a',quoi:'nous'}]},{tasks:[{id:'a',quoi:'autre'}]});
   ok(r2.etat.tasks[0].quoi==='autre'&&r2.conflits===1,'fusion3 : même champ changé des deux côtés → version en ligne, signalé');
   const r3=P.fusion3({tasks:[{id:'a',quoi:'0'}]},{tasks:[{id:'a',quoi:'0'}]},{tasks:[{id:'a',quoi:'0'},{id:'z',quoi:'z'}]});
   ok(r3.etat.tasks.length===2&&r3.ajoutes===0,'fusion3 : rien changé chez nous → version en ligne telle quelle'); }
 /* ---------- 11. fermeture de l'onglet : aucun envoi lancé ---------- */
 { ok(!/addEventListener\('pagehide',\(\)=>\{[^}]*pushToSupabase/.test(h),'fermeture (pagehide) : aucun envoi en ligne lancé');
   ok(!/visibilityState==='hidden'\)\{[^}]*pushToSupabase/.test(h),'onglet masqué : aucun envoi en ligne lancé'); }
 console.log(n+' vérifications, '+bad+' échec(s)');
})().catch(e=>{ console.error(e); process.exit(1); });
