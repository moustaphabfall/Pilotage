/* Projection et situations : le moteur lit l'historique réel, se projette jusqu'à la date choisie (bornes 0-100 %), produit une simulation « À vérifier » par devis, puis « Vérifiée » et « Validée ». Lancer : node tests/projection-situations.test.js
   Lit les scripts sitJs, consJs et simEng de index.html, sans navigateur. */
const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const get=id=>{const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i);return h.slice(i+('<script id="'+id+'">').length,j);};
global.window={};new Function(get('sitJs'))();new Function(get('consJs'))();new Function(get('simEng'))();
const S=window.sitEng,C=window.consEng,M=window.simEng;
let bad=0,n=0;const ok=(c,m)=>{n++;if(!c){bad++;process.exitCode=1;console.log('ECHEC : '+m);}};
const today='2026-11-20', cible=C.finMois(today);
ok(cible==='2026-11-30','date de projection par défaut = dernier jour du mois courant ('+cible+')');
ok(C.finMois('2026-02-10')==='2026-02-28','février : le 28');
const dev=()=>({id:'D1',titre:'Cloisons',societe:'Soc',lignes:[{id:'L1',code:'A',libelle:'Ligne A',montant:'1000',liens:[{tid:'T1'}]},{id:'L2',code:'B',libelle:'Ligne B',montant:'500',liens:[{tid:'T2'}]},{id:'L3',code:'C',libelle:'Ligne C',montant:'500',liens:[],pctManuel:'20'}]});
const pc={T1:0,T2:0}; const pctOf=id=>(id in pc)?pc[id]:null;
const sim=(hist,o)=>M.projeter(dev(),Object.assign({today,cible,hist,pctOf,debut:M.debutMois(today)},o||{}));
const li=(P,id)=>P.lignes.filter(x=>x.ligneId===id)[0];
/* historiques de plusieurs formes */
pc.T1=40; let hist=[{d:'2026-11-06',t:'T1',p:12},{d:'2026-11-13',t:'T1',p:26}]; pc.T2=0;
let P=sim(hist); let a=li(P,'L1');
ok(a.methode==='observe'&&a.pctProj>40&&a.pctProj<=100,'historique linéaire : projection au-dessus de l’actuel ('+a.pctProj+')');
ok(Math.abs(a.pctProj-(40+(a.taux)*10))<0.2,'linéaire : actuel + rythme × jours restants');
ok(a.confiance==='moyenne'||a.confiance==='faible'||a.confiance==='bonne','confiance donnée ('+a.confiance+')');
/* historique nul : rien ne bouge */
pc.T1=30; hist=[{d:'2026-11-03',t:'T1',p:30},{d:'2026-11-10',t:'T1',p:30}]; P=sim(hist); a=li(P,'L1'); ok(a.methode==='nul'&&a.pctProj===30,'historique nul : la ligne reste à 30 % (rythme nul, dit tel quel)');
/* ligne complète */
pc.T1=100; P=sim([{d:'2026-11-03',t:'T1',p:60}]); a=li(P,'L1'); ok(a.methode==='complet'&&a.pctProj===100,'ligne complète : 100 %');
/* bornes : jamais au-dessus de 100 % */
pc.T1=90; hist=[{d:'2026-11-10',t:'T1',p:10},{d:'2026-11-19',t:'T1',p:70}]; P=sim(hist); a=li(P,'L1'); ok(a.pctProj<=100&&a.pctProj>=90,'très rapide : plafonné à 100 % ('+a.pctProj+')');
/* irrégulier, recul : jamais sous l'actuel */
pc.T1=40; hist=[{d:'2026-11-05',t:'T1',p:60},{d:'2026-11-12',t:'T1',p:50},{d:'2026-11-19',t:'T1',p:40}]; P=sim(hist); a=li(P,'L1'); ok(a.pctProj>=40,'recul observé : jamais en dessous de l’actuel ('+a.pctProj+')');
pc.T1=55; hist=[{d:'2026-11-02',t:'T1',p:0},{d:'2026-11-03',t:'T1',p:50},{d:'2026-11-15',t:'T1',p:52},{d:'2026-11-19',t:'T1',p:55}]; P=sim(hist); a=li(P,'L1'); ok(a.pctProj>=55&&a.pctProj<=100,'irrégulier (gros saut puis lent) : projection bornée ('+a.pctProj+')');
/* historique insuffisant : on ne devine pas */
pc.T1=30; P=sim([]); a=li(P,'L1'); ok(a.methode==='insuffisant'&&a.pctProj===null&&a.confiance==='aucune','sans historique : insuffisant, rien d’inventé');
P=sim([{d:'2026-11-19',t:'T1',p:30}]); ok(li(P,'L1').pctProj===null||li(P,'L1').confiance==='faible','un seul relevé : insuffisant ou confiance faible');
/* peu d'historique : confiance faible */
pc.T1=20; P=sim([{d:'2026-11-18',t:'T1',p:10}]); a=li(P,'L1'); ok(a.pctProj!=null&&a.confiance==='faible','deux relevés rapprochés : confiance faible');
/* ligne sans ouvrage lié : saisie manuelle */
ok(li(P,'L3').methode==='manuel'&&li(P,'L3').pctProj===null,'ligne sans ouvrage lié : saisie à la main');
/* date passée */
pc.T1=40; hist=[{d:'2026-11-06',t:'T1',p:12},{d:'2026-11-13',t:'T1',p:26}]; P=sim(hist,{cible:'2026-11-10'}); a=li(P,'L1'); ok(a.methode==='passe'&&a.pctProj>12&&a.pctProj<26,'date passée : valeur lue dans l’historique ('+a.pctProj+')');
/* série journalière */
const ser=M.serieJour(dev().lignes[0],hist,pctOf,today,'2026-11-01'); ok(ser[0].d==='2026-11-06'&&ser[ser.length-1].d===today&&ser.length===15,'série : un point par jour, du premier relevé à aujourd’hui ('+ser.length+')');
ok(ser.every((x,i)=>i===0||x.p>=ser[i-1].p),'série croissante');
/* méthode décrite par l'utilisateur */
P=sim(hist,{custom:v=>v.pct_actuel+v.rythme_jour*v.jours_restants*0.5}); a=li(P,'L1'); ok(a.methode==='methode_utilisateur'&&a.pctProj>40,'méthode décrite par l’utilisateur appliquée ('+a.pctProj+')');
P=sim(hist,{custom:()=>250}); ok(li(P,'L1').pctProj===100,'méthode utilisateur : toujours bornée à 100 %');
P=sim(hist,{custom:()=>{ throw new Error('x'); }}); ok(li(P,'L1').methode==='observe','méthode utilisateur défaillante : retour à la méthode simple');
/* simulation automatique, trois états, validation figée */
pc.T1=40; pc.T2=10; hist=[{d:'2026-11-06',t:'T1',p:12},{d:'2026-11-13',t:'T1',p:26},{d:'2026-11-06',t:'T2',p:0},{d:'2026-11-14',t:'T2',p:5}];
const d=dev(); const s=M.simuler(d,[],{today,cible,hist,pctOf,par:'Awa'});
ok(s.simulation&&s.statut==='brouillon'&&M.etat(s)==='averifier','simulation automatique : « À vérifier »');
ok(s.lignes.every(l=>l.pct>=l.pctPointage&&l.pct<=100),'lignes projetées entre l’actuel et 100 %');
ok(s.totaux.cumulHT>0&&s.totaux.marcheHT===2000&&s.projection.cible===cible,'montant acquis calculé, marché 2000, date de projection');
ok(s.lignes.find(l=>l.ligneId==='L3').projMethode==='manuel','ligne sans ouvrage : marquée saisie manuelle');
const plan=M.plan([d],()=>[],today,cible); ok(plan.length===1&&plan[0].act==='creer','devis sans situation : une simulation est prévue');
const s2=M.simuler(d,[],{today,cible,hist,pctOf,manuel:{L1:80}}); ok(s2.lignes[0].pct===80&&s2.lignes[0].edite,'ligne modifiée à la main : gardée');
M.verifier(s,'Awa'); ok(M.etat(s)==='verifiee'&&s.statut==='averifier','relue : « Vérifiée »');
S.valider(s,'Awa'); ok(M.etat(s)==='validee'&&s.verrou,'validée : figée');
let thrown=false; try{ M.resimuler(s,d,{today,cible,hist,pctOf,sits:[s]}); }catch(e){ thrown=true; } ok(thrown,'une situation validée n’est jamais recalculée sans nouvelle simulation');
ok(M.plan([d],()=>[s],today,cible).length===0,'devis avec situation validée : pas de nouvelle simulation automatique');
/* rafraîchissement quotidien d'une simulation intacte, jamais d'une simulation modifiée */
const sA=M.simuler(d,[],{today:'2026-11-19',cible,hist,pctOf}); ok(M.plan([d],()=>[sA],today,cible)[0].act==='rafraichir','simulation de la veille : recalculée');
const sB=M.simuler(d,[],{today:'2026-11-19',cible,hist,pctOf,manuel:{L1:70}}); ok(M.plan([d],()=>[sB],today,cible).length===0,'simulation modifiée à la main : jamais écrasée');
const sC=M.simuler(d,[],{today:'2026-11-19',cible,hist,pctOf}); M.verifier(sC); ok(M.plan([d],()=>[sC],today,cible).length===0,'simulation vérifiée : jamais recalculée automatiquement');
const r=M.resimuler(sB,d,{today,cible,hist,pctOf,sits:[sB]}); ok(r.lignes[0].pct===70&&r.id===sB.id&&r.numSit===sB.numSit,'nouvelle simulation : la ligne saisie est gardée');
/* migration : les situations existantes gardent leur état */
ok(M.etat({statut:'validee'})==='validee'&&M.etat({statut:'facturee'})==='validee'&&M.etat({statut:'averifier'})==='verifiee'&&M.etat({statut:'brouillon'})==='averifier','migration : validée→Validée, facturée→Validée, à vérifier ancien→Vérifiée, brouillon→À vérifier');
const old=S.creer(d,[],pctOf,{date:today}); ok(M.etat(old)==='averifier'&&!old.simulation,'ancienne situation intacte (aucun champ obligatoire ajouté)');
S.valider(old); const csv=S.csv(old); ok(/Situation n°1/.test(csv),'export CSV des anciennes situations conservé');
/* historique : reconstruction et purge bornée */
const H=[]; const rec=M.reconstruire(H,[{id:'T9',quand:'2026-11-01',dateFin:'2026-11-12',__p:100},{id:'T8',quand:'2026-11-05',__p:30}],today); ok(rec===3&&H.every(x=>x.rec),'historique reconstruit depuis les dates connues (marqué)');
const big=[]; for(let i=0;i<7000;i++) big.push({d:'2026-01-01',t:'T'+(i%50),p:i%100}); const k=M.purger(big,5000); ok(big.length===5000&&k===2000&&Object.keys(big.reduce((o,x)=>(o[x.t]=1,o),{})).length===50,'purge : borne respectée, un relevé par ouvrage gardé');
console.log(n+' vérifications, '+bad+' échec(s)');
