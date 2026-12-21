/* Logique CLIENT proposée (prototype, hors production) :
   - partitionner(etat, uid)  : sépare l état en « commun » et « mes données » (enregistrements dont l auteur est uid)
   - assembler(commun, parUtilisateur) : recompose l état affiché
   - enregistrer(...)         : écrit MA ligne par écriture conditionnelle ; en cas de conflit (même utilisateur, autre appareil)
                                relit, fusionne (fusion à trois, déjà dans protEng) puis réessaie ; jamais de message pour l utilisateur d à côté. */
const TAILLE = 2000;                                           // caractères par morceau (en vrai : ~70 000)
const decouper = s => { const c = []; for (let i = 0; i < s.length; i += TAILLE) c.push(s.slice(i, i + TAILLE)); return c.length ? c : ['']; };

function partitionner(etat, uid){
  const commun = JSON.parse(JSON.stringify(etat)), mien = { copies: [] };
  commun.copies = (etat.copies || []).filter(c => c.auteur !== uid);   // les copies des autres restent chez eux
  mien.copies = (etat.copies || []).filter(c => c.auteur === uid);
  return { commun, mien };
}
function assembler(commun, parUtilisateur){
  const etat = JSON.parse(JSON.stringify(commun)); etat.copies = [];
  Object.keys(parUtilisateur).sort().forEach(u => (parUtilisateur[u].copies || []).forEach(c => etat.copies.push(c)));
  return etat;
}

/* lit une « ligne logique » = meta + morceaux ; renvoie {obj, versions} */
async function lireLigne(S, uid, pj, prefixe){
  const m = await S.lire(uid, pj, prefixe + '/meta'); if (m.erreur) return { erreur: m.erreur };
  if (!m.data) return { obj: null, versions: { [prefixe + '/meta']: 0 }, n: 0 };
  const versions = { [prefixe + '/meta']: m.version }; let s = '';
  for (let i = 0; i < m.data.n; i++) { const p = await S.lire(uid, pj, prefixe + '/p' + i); versions[prefixe + '/p' + i] = p.version; s += p.data.s; }
  return { obj: JSON.parse(s), versions, n: m.data.n };
}
/* écrit une ligne logique : morceaux + meta dans UN appel atomique ; "base" = ce que ce client a lu (versions) */
async function ecrireLigne(S, uid, pj, prefixe, obj, base, opt){
  opt = opt || {}; let essais = 0;
  for (;;) {
    const chunks = decouper(JSON.stringify(obj)), v = (base && base.versions) || {}, ec = [];
    chunks.forEach((c, i) => ec.push({ path: prefixe + '/p' + i, attendu: v[prefixe + '/p' + i] || 0, data: { s: c } }));
    ec.push({ path: prefixe + '/meta', attendu: v[prefixe + '/meta'] || 0, data: { n: chunks.length, ts: Date.now() } });
    let r; try { r = await S.cas(uid, pj, ec); }
    catch (e) { if (++essais > (opt.max == null ? 6 : opt.max)) throw e; await new Promise(r => setTimeout(r, 5 * essais)); continue; }   // coupure réseau : on réessaie, rien n a été écrit
    if (r.ok) return { versions: Object.assign({}, v, r.versions), essais };
    if (r.erreur) throw new Error('refusé : ' + r.erreur + ' ' + r.path);
    if (++essais > (opt.max == null ? 6 : opt.max)) throw new Error('conflit persistant');
    const cloud = await lireLigne(S, uid, pj, prefixe);                  // même utilisateur sur un autre appareil : on fusionne
    obj = (opt.fusion || ((b, l, c) => l))(base && base.obj, obj, cloud.obj);
    base = { obj: cloud.obj, versions: cloud.versions };
  }
}
module.exports = { partitionner, assembler, lireLigne, ecrireLigne };
