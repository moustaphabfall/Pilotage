/* Test du mode « extraction_devis » de supabase/fiche-ia.ts avec des doubles (aucun réseau, aucune base).
   Lancer : node --experimental-strip-types tests/devis-lecture-ia.test.mjs */
import { handle } from '../supabase/fiche-ia.ts';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const w = { appels: 0, dernier: null, rembourse: 0, conso: 0 };
let reponse = { message: 'ok', est_devis: 'oui', devis: { lignes: [] } };
const d = {
  apiKey: 'k',
  fetch: async (url, init) => { w.appels++; w.dernier = JSON.parse(init.body); if (reponse === 'panne') return new Response(JSON.stringify({ error: { message: 'x' } }), { status: 500 }); return new Response(JSON.stringify({ content: [{ type: 'tool_use', input: reponse }] }), { status: 200 }); },
  getUser: async (t) => (t === 'tU' ? { id: 'u1' } : t === 'tS' ? { id: 'uS' } : null),
  getProfile: async (id) => (id === 'uS' ? { role: 'admin', approuve: true } : id === 'u1' ? { role: 'membre', approuve: true } : null),
  isMember: async () => true,
  consommer: async () => { w.conso++; return { statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }; },
  rembourser: async () => { w.rembourse++; },
};
const req = (body, tok) => new Request('http://x', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: JSON.stringify(body) });
const pdf = { nom: 'devis.pdf', type: 'application/pdf', data: 'AAAA' };
let r = await handle(req({ mode: 'extraction_devis', fichiers: [pdf] }), d);
eq(r.status, 401, 'sans jeton : refusé par la garde'); eq(w.appels, 0, 'sans jeton : aucun appel à l’IA');
r = await handle(req({ mode: 'extraction_devis', fichiers: [] }, 'tS'), d);
eq(r.status, 400, 'sans document : refusé'); eq(w.appels, 0, 'sans document : aucun appel à l’IA');
r = await handle(req({ mode: 'extraction_devis', fichiers: [{ type: 'text/plain', data: 'AAAA' }] }, 'tS'), d);
eq(r.status, 400, 'type non pris en charge : refusé');
r = await handle(req({ mode: 'extraction_devis', fichiers: [pdf] }, 'tU'), d);
eq(r.status, 403, 'membre sans projet : refusé'); eq(w.appels, 0, 'refus : aucun appel à l’IA');
r = await handle(req({ mode: 'extraction_devis', projet: 'p1', nom: 'devis chauffage.pdf', lot: 'Chauffage', batiments: ['A'], niveaux: ['RDC'], fichiers: [pdf] }, 'tU'), d);
eq(r.status, 200, 'avec jeton, projet et document : accepté'); eq((await r.json()).data.est_devis, 'oui', 'réponse transmise');
eq(w.conso, 1, 'la garde d’usage est appliquée'); eq(w.appels, 1, 'un seul appel à l’IA');
eq(w.dernier.tools[0].name, 'proposer_extraction_devis', 'bon outil'); eq(w.dernier.messages[0].content[0].type, 'document', 'PDF transmis comme document');
eq(/^Tu es l'assistant de lecture de devis/.test(w.dernier.system), true, 'consigne du mode devis');
eq(/Chauffage/.test(JSON.stringify(w.dernier.messages)), true, 'lot transmis comme donnée');
eq(/N'invente rien/.test(w.dernier.system), true, 'règle : rien d’inventé');
reponse = 'panne'; r = await handle(req({ mode: 'extraction_devis', projet: 'p1', fichiers: [pdf] }, 'tU'), d);
eq(r.status, 400, 'panne de l’IA : erreur propre'); eq(w.rembourse, 1, 'panne : l’usage est remboursé');
reponse = { message: 'ok', est_devis: 'non' };
r = await handle(req({ mode: 'extraction_devis', fichiers: [{ type: 'image/jpeg', data: 'AAAA' }, { type: 'image/png', data: 'BBBB' }] }, 'tS'), d);
eq(w.dernier.messages[0].content.filter((c) => c.type === 'image').length, 2, 'plusieurs pages en images acceptées');
console.log(n + ' tests, ' + ko + ' echec(s)'); process.exit(ko ? 1 : 0);
