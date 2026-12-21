/* Faux serveur en mémoire (aucun réseau, aucun vrai serveur) : imite la table docs avec numéro de version,
   la règle « chacun n écrit que sa ligne u/<lui>/ » et la fonction docs_cas (tout ou rien, version attendue).
   Sert seulement à démontrer le principe. Ne touche à rien de réel. */
function creerServeur(opt){
  opt = opt || {};
  const S = { lignes: new Map(), journal: [], latence: opt.latence || [2, 15], coupures: 0, eleves: new Set(opt.eleves || []) };
  const attendre = () => new Promise(r => setTimeout(r, S.latence[0] + Math.random() * (S.latence[1] - S.latence[0])));
  let verrou = Promise.resolve();                      // une transaction à la fois, comme un verrou de lignes
  const transaction = fn => { const p = verrou.then(fn); verrou = p.catch(() => {}); return p; };
  const cle = (pj, path) => pj + '|' + path;
  const peutLire = (uid, path) => !/^u\//.test(path) || path.split('/')[1] === uid || !S.eleves.has(uid);
  const peutEcrire = (uid, path) => /^u\//.test(path) ? path.split('/')[1] === uid : !S.eleves.has(uid);

  S.lire = async (uid, pj, path) => { await attendre(); if (!peutLire(uid, path)) return { erreur: 'rls' };
    const l = S.lignes.get(cle(pj, path)); return l ? { data: JSON.parse(JSON.stringify(l.data)), version: l.version } : { data: null, version: 0 }; };
  S.versions = async (uid, pj) => { await attendre(); const r = {}; S.lignes.forEach((l, k) => { const [p, path] = k.split('|'); if (p === pj && /(^|\/)meta$/.test(path) && peutLire(uid, path)) r[path] = l.version; }); return r; };

  /* docs_cas : vérifie TOUTES les versions attendues, puis écrit TOUT ; sinon ne change rien */
  S.cas = (uid, pj, ecritures) => transaction(async () => {
    await attendre();
    if (S.coupures > 0) { S.coupures--; throw new Error('réseau coupé'); }          // coupure AVANT validation : rien n est écrit
    /* les règles d accès (RLS) passent avant tout */
    for (const e of ecritures) if (!peutEcrire(uid, e.path)) { S.journal.push({ uid, op: 'refus', path: e.path }); return { ok: false, erreur: 'rls', path: e.path }; }
    for (const e of ecritures) { const l = S.lignes.get(cle(pj, e.path)); const v = l ? l.version : 0;
      if (v !== e.attendu) { S.journal.push({ uid, op: 'conflit', path: e.path }); return { ok: false, conflit: e.path, version: v }; } }
    const versions = {};
    for (const e of ecritures) { const k = cle(pj, e.path), l = S.lignes.get(k); const v = (l ? l.version : 0) + 1;
      S.lignes.set(k, { data: JSON.parse(JSON.stringify(e.data)), version: v }); versions[e.path] = v; S.journal.push({ uid, op: 'ecrit', path: e.path }); }
    return { ok: true, versions };
  });

  /* ANCIEN modèle (pour comparaison) : mêmes lignes partagées, lecture de meta puis écriture, sans version : la dernière écriture gagne */
  S.ancienLire = async (pj, path) => { await attendre(); const l = S.lignes.get(cle(pj, path)); return l ? JSON.parse(JSON.stringify(l.data)) : null; };
  S.ancienEcrire = async (pj, path, data) => { await attendre(); S.lignes.set(cle(pj, path), { data: JSON.parse(JSON.stringify(data)), version: 1 }); };
  return S;
}
module.exports = { creerServeur };
