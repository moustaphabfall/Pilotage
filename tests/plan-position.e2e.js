/* Test navigateur : plus aucun calage manuel dans l'interface (trois largeurs), positionnement automatique de plans déposés (décalé / tourné / à autre échelle), plan non alignable (reste en place, mention discrète), anciens calages toujours lus.
   Aucun réseau (appel IA remplacé par un double). Lancer : node tests/plan-position.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const J=require('./plan-analyse-jeux.js');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const A=J.planL(), W=A.W, H=A.H, SC=0.9, ANG=0.1, TX=40, TY=30;
const b64=t=>Buffer.from(t.g).toString('base64');
const IMG={A:b64(A.toile),B:b64(A.toile.transformer(SC,ANG,TX,TY)),C:b64(J.planRect().toile)};
const TRACE=/calage|caler|calé|repères du projet|ref1|points de référence|démarrer la saisie|à la main/i;
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate(({IMG,W,H})=>{ window.dimIaCall=function(){ return Promise.resolve({resp:{ok:false},j:{}}); };
   setInterval(function(){ var x=document.querySelector('#depDlg [data-dta="tard"]'); if(x) x.click(); },100);
   window.deposer=function(k,nom){ var g=atob(IMG[k]), c=document.createElement('canvas'); c.width=W; c.height=H; var x=c.getContext('2d'), im=x.createImageData(W,H), i; for(i=0;i<W*H;i++){ var v=g.charCodeAt(i); im.data[i*4]=v; im.data[i*4+1]=v; im.data[i*4+2]=v; im.data[i*4+3]=255; } x.putImageData(im,0,0); openPlanForm(c.toDataURL('image/png'),W,H,nom); savePlan(); return state.plans[state.plans.length-1].id; };
   state.plans=[]; delete state.calage; },{IMG,W,H});
  return {p,errs};
 }
 /* 1. positionnement automatique */
 let {p,errs}=await neuf(1100);
 const idA=await p.evaluate(()=>window.deposer('A','Plan RDC')); await p.waitForTimeout(4000);
 const a=await p.evaluate(id=>({base:state.calage&&state.calage.planId,cal:(state.plans.find(x=>x.id===id)||{}).cal}),idA);
 ok(a.base===idA,'le premier plan définit le repère du projet'); ok(a.cal&&a.cal.base&&a.cal.a===1,'le premier plan est à l’origine');
 const idB=await p.evaluate(()=>window.deposer('B','Plan RDC indice B')); await p.waitForFunction(id=>{ var q=state.plans.find(x=>x.id===id); return q&&(q.cal||q.posVerif); },idB,{timeout:60000});
 const cb=await p.evaluate(id=>{ var q=state.plans.find(x=>x.id===id); return {cal:q.cal,pv:!!q.posVerif}; },idB);
 ok(cb.cal&&!cb.pv,'plan décalé, tourné, à autre échelle : positionné seul '+JSON.stringify(cb));
 if(cb.cal){ let m=0; [[300,300],[900,200],[500,700]].forEach(([x,y])=>{ const X=cb.cal.a*x-cb.cal.b*y+cb.cal.tx, Y=cb.cal.b*x+cb.cal.a*y+cb.cal.ty; const bx=SC*(Math.cos(ANG)*X-Math.sin(ANG)*Y)+TX, by=SC*(Math.sin(ANG)*X+Math.cos(ANG)*Y)+TY; m=Math.max(m,Math.hypot(bx-x,by-y)); }); ok(m<5,'alignement à moins de 5 pixels ('+m.toFixed(1)+')'); ok(cb.cal.auto,'transformation marquée automatique'); }
 const idC=await p.evaluate(()=>window.deposer('C','Plan sans rapport')); await p.waitForFunction(id=>{ var q=state.plans.find(x=>x.id===id); return q&&(q.cal||q.posVerif); },idC,{timeout:60000});
 const cc=await p.evaluate(id=>{ var q=state.plans.find(x=>x.id===id); return {cal:!!q.cal,pv:!!q.posVerif}; },idC);
 ok(!cc.cal&&cc.pv,'plan non alignable : reste en place avec « position à vérifier » '+JSON.stringify(cc));
 const modales=await p.evaluate(()=>{ var o=document.querySelector('#overlay.open'), d=document.querySelector('#depDlg'); return (o?'overlay:'+(document.getElementById('modalBody')||{}).innerText.slice(0,80):'')+(d&&d.offsetParent?' dlg:'+d.innerText.slice(0,80):''); }); ok(!modales,'aucune fenêtre ni question à l’utilisateur '+modales);
 await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(500);
 const mention=await p.evaluate(()=>Array.from(document.querySelectorAll('.pb-pos')).map(e=>e.textContent)); ok(mention.length===1&&/Position à vérifier/.test(mention[0]),'mention discrète sur le seul plan non aligné '+JSON.stringify(mention));
 /* 2. anciens calages toujours lus et appliqués ; un plan déjà calé n'est pas repositionné */
 const old=await p.evaluate(({a,b})=>{ state.calage={planId:a,pts:[{name:'ref1',x:1,y:1}],mpp:0.02,w:1400,h:1000}; var A=state.plans.find(x=>x.id===a), B=state.plans.find(x=>x.id===b); A.cal={a:1,b:0,tx:0,ty:0,err:0}; B.cal={a:0,b:1,tx:10,ty:20,err:0}; var r=calCoords(b,5,7); var avant=JSON.stringify(B.cal); planAutoPosition(b); return {r:r,garde:JSON.stringify(B.cal)===avant}; },{a:idA,b:idB});
 ok(old.r&&Math.abs(old.r.px-3)<1e-9&&Math.abs(old.r.py-25)<1e-9&&Math.abs(old.r.x-0.06)<1e-9,'ancien calage appliqué '+JSON.stringify(old.r)); ok(old.garde,'un plan déjà calé n’est pas repositionné');
 ok(errs.length===0,'aucune erreur de page (1) '+errs.join('|')); await p.close();
 /* 3. plus aucune trace de calage dans l'interface, aux trois largeurs */
 for(const [w,h] of [[1100,900],[820,1000],[390,844]]){
  ({p,errs}=await neuf(w,h)); await p.evaluate(()=>window.deposer('A','Plan RDC')); await p.waitForTimeout(2500);
  const txt=async()=>p.evaluate(()=>{ var t=document.body.innerText||''; Array.from(document.querySelectorAll('button,[title],[aria-label]')).forEach(function(e){ t+=' '+(e.getAttribute('title')||'')+' '+(e.getAttribute('aria-label')||''); }); return t; });
  let t=await txt(); ok(!TRACE.test(t),'page : aucune trace de calage ('+w+') '+(TRACE.exec(t)||[''])[0]);
  await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(400); t=await txt(); ok(!TRACE.test(t),'page des plans : aucune trace ('+w+') '+(TRACE.exec(t)||[''])[0]);
  await p.evaluate(()=>{ var id=state.plans[0].id; planEditInfo(id); }); await p.waitForTimeout(400); t=await txt(); ok(!TRACE.test(t),'fiche du plan : aucune trace ('+w+') '+(TRACE.exec(t)||[''])[0]); await p.evaluate(()=>{ try{ closeModal(); }catch(e){} });
  await p.evaluate(()=>{ try{ window.__paApp=''; projParamEdit(); }catch(e){} }); await p.waitForTimeout(400); t=await txt(); ok(!TRACE.test(t),'administration : aucune trace ('+w+') '+(TRACE.exec(t)||[''])[0]); await p.evaluate(()=>{ try{ closeModal(); }catch(e){} });
  await p.evaluate(()=>{ try{ plpOpen({}); }catch(e){} }); await p.waitForTimeout(400); t=await txt(); ok(!TRACE.test(t),'lecture de plan : aucune trace ('+w+') '+(TRACE.exec(t)||[''])[0]);
  const fonc=await p.evaluate(()=>({st:typeof window.calStart,ad:typeof window.calAddRef,ec:typeof window.planEchelle,rg:!!document.getElementById('rtGeoBtn'),cw:!!document.getElementById('calWin'),rf:typeof window.paRefOpen,ts:!!document.querySelector('[data-tool="rep"]')}));
  ok(fonc.st==='undefined'&&fonc.ad==='undefined'&&fonc.ec==='undefined'&&fonc.rf==='undefined'&&!fonc.rg&&!fonc.cw&&!fonc.ts,'fenêtre et fonctions de calage supprimées ('+w+') '+JSON.stringify(fonc));
  ok(await p.evaluate(()=>!document.getElementById('avSheet')),'aucune feuille d’échelle ou de calage ('+w+')');
  ok(errs.length===0,'aucune erreur de page ('+w+') '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
