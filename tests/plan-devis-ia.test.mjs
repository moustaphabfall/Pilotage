/* Test du mode « plan_lecture » avec lignes du devis (supabase/fiche-ia.ts), doubles sans réseau ni base.
   Lancer : node --experimental-strip-types tests/plan-devis-ia.test.mjs */
import { handle } from '../supabase/fiche-ia.ts';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const w = { appels: 0, dernier: null, sortie: null };
const d = {
  apiKey: 'k',
  fetch: async (url, init) => { w.appels++; w.dernier = JSON.parse(init.body); return new Response(JSON.stringify({ content: [{ type: 'tool_use', input: w.sortie }] }), { status: 200 }); },
  getUser: async (t) => (t === 'tS' ? { id: 'uS' } : null),
  getProfile: async (id) => (id === 'uS' ? { role: 'admin', approuve: true } : null),
  isMember: async () => true,
  consommer: async () => ({ statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }),
  rembourser: async () => {},
};
const req = (body, tok) => new Request('http://x', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: JSON.stringify(body) });
const img = { type: 'image/jpeg', data: 'AAAA' };
const lignes = [{ id: 'G2', designation: 'Radiateur acier', niveau: 'RDC', batiment: 'Bâtiment A', groupe: 'Émission', montant: 999, qte: 4 }, { id: 'G3', designation: 'Robinet thermostatique', niveau: 'RDC' }];
const sortie = () => ({ message: 'ok', lecture: { pastilles: [{ nom: 'R1', ligne_id: 'G2' }, { nom: 'R2', ligne_id: 'INCONNU' }, { nom: 'R3', ligne_id: 'G3' }, { nom: 'R4' }] } });
w.sortie = sortie();
let r = await handle(req({ mode: 'plan_lecture', lot: 'cvc', lignes_devis: lignes, fichiers: [img] }), d);
eq(r.status, 401, 'sans jeton : refusé par la garde d’usage'); eq(w.appels, 0, 'sans jeton : aucun appel');
r = await handle(req({ mode: 'plan_lecture', lot: 'cvc', lignes_devis: lignes, fichiers: [img] }, 'tS'), d);
eq(r.status, 200, 'avec jeton : accepté');
let j = await r.json(); const p = j.data.lecture.pastilles;
eq(p.map((x) => x.ligne_id), ['G2', undefined, 'G3', undefined], 'identifiant inconnu écarté, identifiants de la liste gardés');
const msgs = JSON.stringify(w.dernier.messages);
eq(/Lignes du devis \(données\)/.test(msgs) && /Radiateur acier/.test(msgs), true, 'lignes envoyées en texte');
eq(/999|"qte"|"montant"/.test(msgs), false, 'aucun prix ni quantité transmis');
eq(/identifiant EXACT/.test(w.dernier.system) && /n'invente jamais un ouvrage/.test(w.dernier.system), true, 'consigne du devis ajoutée');
eq(!!w.dernier.tools[0].input_schema.properties.lecture.properties.pastilles.items.properties.ligne_id, true, 'ligne_id dans le schéma');
eq(w.dernier.messages[0].content.filter((c) => c.type === 'image').length, 1, 'un seul plan');
/* sans liste de lignes : comportement d'avant, aucun identifiant ne passe */
w.sortie = sortie();
r = await handle(req({ mode: 'plan_lecture', lot: 'cvc', fichiers: [img] }, 'tS'), d);
j = await r.json(); eq(j.data.lecture.pastilles.every((x) => x.ligne_id === undefined), true, 'sans liste : aucun identifiant gardé');
eq(/identifiant EXACT/.test(w.dernier.system), false, 'sans liste : consigne d’origine seule');
eq(/Lignes du devis \(données\)/.test(JSON.stringify(w.dernier.messages)), false, 'sans liste : rien ajouté au message');
/* identifiants trop longs ou vides ignorés */
w.sortie = sortie();
r = await handle(req({ mode: 'plan_lecture', lot: 'cvc', lignes_devis: [{ id: '', designation: 'x' }, { id: 'G9', designation: '' }], fichiers: [img] }, 'tS'), d);
j = await r.json(); eq(j.data.lecture.pastilles.every((x) => x.ligne_id === undefined), true, 'lignes vides : aucun identifiant gardé');
console.log(n + ' tests, ' + ko + ' echec(s)'); process.exit(ko ? 1 : 0);
