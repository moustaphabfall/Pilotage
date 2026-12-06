/* Aide commune des tests « corrections après captures » : ouvre l'application locale avec le projet fictif (seed.js). Aucun réseau. */
const {chromium}=require('playwright'); const path=require('path'); const {seed}=require('./seed.js');
const URL_=process.env.INDEX_HTML?'file://'+process.env.INDEX_HTML:'file://'+path.join(__dirname,'..','..','index.html');
const CACHE='#syncStatus,#urFloat,#pgFab,#evBtn,.ev-r,.ev-fab,#evWrap{display:none!important}';
async function lancer(){ return chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}); }
async function neuf(b,o){ o=o||{}; const W=o.w||1180,H=o.h||(W<500?844:900);
  const ctx=await b.newContext({locale:o.locale||'fr-FR',viewport:{width:W,height:H},deviceScaleFactor:1,colorScheme:o.theme==='sombre'?'dark':'light'});
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>/^(file|data|blob):/.test(r.request().url())?r.continue():r.abort());
  await p.addInitScript(t=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); if(t) localStorage.setItem('pilotage_theme',t); }catch(e){} },o.theme==='sombre'?'sombre':'');
  await p.goto(URL_); await p.waitForTimeout(2200); await seed(p); await p.waitForTimeout(500);
  if(!o.garde) await p.addStyleTag({content:CACHE}); return {p,errs,ctx}; }
const att=(p,ms)=>p.waitForTimeout(ms||800);
/* luminance relative et contraste WCAG entre deux couleurs « rgb(a) » */
function lum(c){ const m=String(c).match(/[\d.]+/g)||[0,0,0]; const v=m.slice(0,3).map(x=>{x=x/255; return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4);}); return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]; }
function contraste(a,b){ const A=lum(a),B=lum(b); return (Math.max(A,B)+0.05)/(Math.min(A,B)+0.05); }
module.exports={lancer,neuf,att,lum,contraste,URL_,seed};
