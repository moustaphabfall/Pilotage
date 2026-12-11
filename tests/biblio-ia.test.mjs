/* Contexte « bibliothèque » (module client BiblioIA), plafonds, lectures ciblées (boucle d'outils pilotée par le client, 3 tours) et mode « action » de supabase/fiche-ia.ts avec Claude simulé.
   Le serveur ne lit JAMAIS la base : il n'a aucune fonction de lecture ; tout vient du client. Aucun réseau. Lancer : node --experimental-strip-types tests/biblio-ia.test.mjs */
import { handle, contexteClient, nettoyerFiltre, PLAFONDS } from '../supabase/fiche-ia.ts';
import { fabrique } from './_fake-dim.mjs';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const vrai = (c, m) => eq(!!c, true, m);
const h = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8');
globalThis.window = globalThis;
for (const id of ['analyseMaquetteJs', 'biblioIaJs']) { const i0 = h.indexOf('<script id="' + id + '">'), j0 = h.indexOf('</script>', i0); new Function(h.slice(i0 + id.length + 14, j0))(); }
const BI = globalThis.BiblioIA, AM = globalThis.AnalyseMaquette;
vrai(BI && AM, 'modules chargés');

/* ---------- projet de test : poteaux de la maquette sur 3 niveaux ---------- */
const TS = [{ id: 'TS1', nom: 'Poteaux & structures verticales' }, { id: 'TS2', nom: 'Poutres & éléments horizontaux' }];
const LOTS = [{ id: 'l1', nom: 'Gros œuvre' }, { id: 'l2', nom: 'Électricité' }];
const carre = (cx, cy, c) => [[cx - c / 2, cy - c / 2], [cx + c / 2, cy - c / 2], [cx + c / 2, cy + c / 2], [cx - c / 2, cy + c / 2]];
const poteau = (i, niv, c, mat) => ({ id: 'T-' + String(i).padStart(3, '0'), quoi: 'Poteau ' + i, niveau: niv, typeStructureId: 'TS1', lotId: 'l1', etat: 'afaire', quand: '2026-03-01', dateFin: '2026-03-10', ifcGuid: 'G' + i,
  ifc: { classe: 'IfcColumn', cat: 'poteau', type: 'POT ' + Math.round(c * 100) + 'x' + Math.round(c * 100), materiau: { nom: mat || 'Béton C30/37' }, nomImport: 'Poteau ' + i }, vec: { pts: carre(i, 0, c) }, qteMaquette: { valeurs: { hauteur: 3.06 }, sources: {} } });
const mk = (nb) => { const F = fabrique(); const S = { projet: { nom: 'Résidence Test', phase: 'exe' }, niveaux: ['RDC', 'L2', 'L3'], batiments: [{ id: 'B1', nom: 'Bâtiment A' }], nivBat: { RDC: 'B1', L2: 'B1', L3: 'B1' }, niveauCotes: {}, tasks: [], documents: [{ id: 'D1', nom: 'PGC', docType: 'PGC', date: '2026-03-15', versions: [{}] }], ged: [], finDocs: [{ id: 'F1', type: 'devis', numero: 1, lot: 'Gros œuvre', societe: 'Fall', montant: 1000, date: '2026-04-02' }], consultations: [] };
  for (let i = 1; i <= nb; i++) S.tasks.push(poteau(i, ['RDC', 'L2', 'L3'][i % 3], 0.3)); return { S, F, env: (o) => Object.assign({ S, lots: LOTS, types: TS, M: null, maqPresente: true, AM, DP: F.DimProps, today: '2026-12-10', projet: { nom: 'Résidence Test', type: 'entreprise_generale', phase: 'Exe' } }, o || {}) }; };

/* ---------- 1. contenu du contexte ---------- */
let P = mk(9); P.S.tasks[1].dimPT = { b_cm: 45 }; P.S.tasks[1].propsOrig = { 'dimPT.b_cm': 'saisi' }; /* saisie LOCALE non synchronisée */
let C = BI.contexte(P.env(), {});
eq(C.niveaux, ['RDC', 'L2', 'L3'], 'niveaux'); eq(C.lots.map((x) => x.nom), ['Gros œuvre', 'Électricité'], 'lots'); eq(C.types.length, 2, 'types'); eq(C.projet.nom, 'Résidence Test', 'nom du projet');
eq(C.ouvrages.total, 9, '9 ouvrages'); eq(C.ouvrages.liste.length, 9, 'tous listés'); eq(C.ouvrages.par_niveau.L2, 3, 'compte par niveau');
const o2 = C.ouvrages.liste.find((x) => x.id === 'T-002'); eq([o2.nom, o2.niveau, o2.lot, o2.type, o2.mod], ['Poteau 2', 'L3', 'Gros œuvre', 'Poteaux & structures verticales', 'dimPT'], 'ouvrage : nom, niveau, lot, type, module');
eq(o2.params, { b_cm: 45 }, 'ouvrage : paramètre saisi en local (non synchronisé) présent, valeurs par défaut absentes'); eq(o2.np, '1/6', 'ouvrage : 1 renseigné sur 6 modifiables');
eq(o2.maq.classe, 'IfcColumn', 'maquette : classe'); eq(o2.maq.materiau, 'Béton C30/37', 'maquette : matériau'); eq(o2.maq.section, 'rect b=30 h=30 cm', 'maquette : section lue sur le contour'); eq(o2.maq.dim, { hauteur: 3.06 }, 'maquette : dimensions');
eq(C.maquette.elements, 9, 'maquette : 9 éléments'); eq(C.maquette.familles.length, 1, 'maquette : 1 famille'); eq(C.maquette.familles[0].n, 9, 'famille : 9'); eq(C.maquette.familles[0].niveaux, { L2: 3, L3: 3, RDC: 3 }, 'famille : par niveau'); eq(C.maquette.familles[0].echantillons.length, 3, 'famille : 3 échantillons'); eq(C.maquette.proprietes_lues, false, 'propriétés IFC non lues (maquette fermée)');
vrai(C.limites.some((l) => /non lues/.test(l)), 'limite : propriétés détaillées non lues signalées');
const mP = C.modules.find((m) => m.prop === 'dimPT'); vrai(mP && mP.champs && mP.champs.some((c) => c.k === 'b_cm' && c.u === 'cm'), 'module poteau : champs (clé, unité) détaillés'); vrai(mP.champs.find((c) => c.k === 'classeGlobale').opts.includes('C30/37'), 'module : choix possibles');
const mC = C.modules.find((m) => m.prop === 'dimPC'); vrai(mC && !mC.champs && mC.nb_champs === 2, 'module sans ouvrage : seulement listé (lire_module donne ses champs)'); vrai(!mC.champs, 'module non utilisé : champs non envoyés');
eq(C.partiel, [], 'contexte complet : pas partiel'); eq(C.documents[0].nv, 1, 'documents : nombre de versions'); eq(C.finDocs[0].montant, 1000, 'budget : devis');
vrai(BI.taille(C) < 60000, 'petit projet : contexte compact (' + BI.taille(C) + ' car.)');
/* propriétés IFC lues quand la maquette est ouverte : sans secret */
const M = { elements: [{ guid: 'G1', defs: [0], pred: '', typeNom: 'POT 30x30', objType: '', materiau: { nom: 'Béton' } }], defs: [{ n: 'Pset_ColumnCommon', v: { FireRating: { v: 'REI 120' }, ReferenceMail: { v: 'x' }, Auteur: { v: 'jean@exemple.fr' }, EnrobageBeton: { v: 3, u: 'cm' } } }] };
P.S.tasks[0].ifcGuid = 'G1'; C = BI.contexte(P.env({ M }), {}); const e0 = C.ouvrages.liste.find((x) => x.id === 'T-001'); eq(C.maquette.proprietes_lues, true, 'propriétés lues : annoncé');
vrai(!/ReferenceMail|jean@exemple|@/.test(JSON.stringify(C)), 'aucun courriel ni clé de type « mail » dans le contexte'); const ech = C.maquette.familles.flatMap((f) => f.echantillons).find((x) => x.id === 'T-001'); vrai(ech && ech.props && ech.props.FireRating === 'REI 120' && ech.props.EnrobageBeton === '3 cm', 'propriétés IFC utiles lues (échantillon)');
vrai(!/token|apikey|secret|password|Authorization/i.test(JSON.stringify(C)), 'aucun secret dans le contexte');

/* ---------- 2. plafonds ---------- */
P = mk(2500); const t0 = Date.now(); C = BI.contexte(P.env(), { niveau: 'L2' });
vrai(C.ouvrages.liste.length <= BI.LIM.ouvrages, 'ouvrages plafonnés à ' + BI.LIM.ouvrages + ' (' + C.ouvrages.liste.length + ')'); eq(C.ouvrages.total, 2500, 'total réel conservé'); eq(C.ouvrages.tronque, true, 'tronqué signalé'); vrai(C.partiel.includes('ouvrages'), 'partiel : ouvrages');
vrai(C.ouvrages.liste.slice(0, 5).every((x) => x.niveau === 'L2'), 'les ouvrages du périmètre (L2) passent en premier'); vrai(BI.taille(C) <= 200000, 'contexte total ≤ 200 000 car. (' + BI.taille(C) + ')'); vrai(C.limites.some((l) => /sur 2500/.test(l)), 'limite annoncée : « sur 2500 »');
eq(C.maquette.familles.length, 1, 'maquette de 2500 éléments : agrégée en familles'); eq(C.maquette.familles[0].n, 2500, 'famille : 2500'); vrai(Date.now() - t0 < 5000, 'construit en moins de 5 s');
/* familles nombreuses */
P = mk(0); for (let i = 1; i <= 400; i++) P.S.tasks.push(poteau(i, 'L2', 0.2 + (i % 150) / 100, 'Mat ' + (i % 90))); C = BI.contexte(P.env(), {}); vrai(C.maquette.familles.length <= BI.LIM.familles, 'familles plafonnées'); vrai(C.maquette.familles_non_listees > 0 && C.partiel.includes('maquette'), 'familles non listées : partiel maquette');

/* ---------- 3. lectures ciblées (réponse depuis l'état local) ---------- */
P = mk(120); P.S.tasks[4].dimPT = { b_cm: 55 }; P.S.tasks[4].propsOrig = { 'dimPT.b_cm': 'saisi' };
let R = BI.lire('lire_ouvrages', { niveau: 'L2', limite: 10, avec_parametres: true }, P.env()); eq(R.total, 40, 'lire_ouvrages : filtre niveau'); eq(R.retournes, 10, 'limite respectée'); eq(R.suite, true, 'suite annoncée'); vrai(R.ouvrages.every((x) => x.niveau === 'L2'), 'tous du niveau L2');
R = BI.lire('lire_ouvrages', { niveau: 'L2', limite: 10, depart: 35 }, P.env()); eq([R.retournes, R.suite], [5, false], 'page suivante : fin'); R = BI.lire('lire_ouvrages', { texte: 'poteau 5', avec_parametres: true }, P.env()); eq(R.ouvrages.find((x) => x.id === 'T-005').params, { b_cm: 55 }, 'lire_ouvrages : paramètres renseignés localement');
R = BI.lire('lire_maquette', { classe: 'poteau', niveau: 'L3', limite: 5 }, P.env()); eq(R.total, 40, 'lire_maquette : filtre'); eq(R.elements.length, 5, 'lire_maquette : limite'); eq(R.elements[0].section, 'rect b=30 h=30 cm', 'lire_maquette : section');
R = BI.lire('lire_module', { module: 'dimPC' }, P.env()); eq(R.modules[0].champs.map((c) => c.k), ['b_cm', 'h_cm'], 'lire_module : champs du module (hors champs masqués)'); R = BI.lire('lire_module', { ouvrage: 'T-005' }, P.env()); eq(R.params, { b_cm: 55 }, 'lire_module d’un ouvrage : valeurs'); eq(BI.lire('lire_module', { ouvrage: 'zzz' }, P.env()).erreur, 'ouvrage introuvable : zzz', 'ouvrage inconnu');
eq(BI.lire('lire_tout', {}, P.env()).erreur, 'outil inconnu', 'outil inconnu refusé'); vrai(BI.taille(BI.lire('lire_ouvrages', { limite: 80, avec_parametres: true }, mk(500).env())) <= BI.LIM.reponse + 2000, 'réponse plafonnée');

/* ---------- 4. serveur : nettoyage du contexte ---------- */
let K = contexteClient(JSON.parse(JSON.stringify(BI.contexte(mk(30).env(), {}))));
eq(K.etat.tasks.length, 30, 'serveur : tâches reconstruites'); eq(K.etat.tasks[0].quand, '2026-03-01', 'serveur : dates reprises'); eq(K.biblio.ouvrages.liste[0].etat, undefined, 'serveur : champs de planning retirés de la bibliothèque (déjà dans la synthèse)'); eq(K.resume.ouvrages, 30, 'serveur : résumé');
K = contexteClient({ projet: { nom: '<b>x</b>' }, ouvrages: { total: 1, liste: [{ id: 'A', nom: 'a\u0000b<c>' }] }, __proto__: { x: 1 }, constructor: { y: 1 } }); eq(K.biblio.projet.nom, 'b x /b', 'serveur : balises < > retirées'); vrai(!('x' in {}), 'pas de pollution du prototype');
{ const g = contexteClient({ ouvrages: { total: 1, liste: [{ id: 'A', nom: 'Z'.repeat(90000) }] }, documents: new Array(500).fill({ id: 'd', nom: 'D'.repeat(300) }) }); vrai(JSON.stringify(g.biblio).length <= PLAFONDS.biblio + 2000, 'serveur : bibliothèque plafonnée'); }
{ const g = contexteClient({ x: 'Y'.repeat(300000) }); vrai(g.etat === null || JSON.stringify(g).length < 300000, 'serveur : contexte énorme écarté ou plafonné'); }
eq(nettoyerFiltre('lire_ouvrages', { niveau: 'L2<', limite: 9999, depart: -4, avec_parametres: 'oui', evil: 1 }), { niveau: 'L2', limite: 80, depart: 0 }, 'filtre ouvrages nettoyé et borné'); eq(nettoyerFiltre('lire_module', { module: 'dimPT; drop', ouvrage: 'T-1' }), { ouvrage: 'T-1' }, 'filtre module : clé invalide écartée');

/* ---------- 5. boucle d'outils : client ↔ serveur (Claude simulé), jamais de lecture directe en base ---------- */
const w = { appels: [], consomme: 0, rembourse: 0, script: [] };
const d = {
  apiKey: 'k', today: () => '2026-12-10',
  fetch: async (url, init) => { const b = JSON.parse(init.body); w.appels.push(b); const s = w.script.shift() || { name: b.tools[0].name, input: { type_reponse: 'texte', texte: 'ok', donnees_manquantes: [], images_lues: false } }; return new Response(JSON.stringify({ content: [{ type: 'tool_use', id: 'tu' + w.appels.length, name: s.name === '$final' ? b.tools[0].name : s.name, input: s.input }] }), { status: 200 }); },
  getUser: async (t) => (t === 'tM' ? { id: 'uM', email: 'm@x', nom: 'M' } : null), getProfile: async () => ({ role: 'user', approuve: true }), isMember: async () => true,
  consommer: async () => { w.consomme++; return { statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }; }, rembourser: async () => { w.rembourse++; },
};
eq(typeof d.lireProjet, 'undefined', 'les dépendances du serveur n’ont aucune lecture de la base');
const req = (body) => new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer tM' }, body: JSON.stringify(body) });
const REP = { type_reponse: 'texte', texte: 'Je propose de renseigner les poteaux du niveau L2.', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 30, h_cm: 30 } }] };
/* client simulé : même logique que la Vue globale (3 tours au plus) */
async function client(P, base, ctx) {
  const res = []; let tour = 0, x;
  for (;;) {
    const body = Object.assign({}, base, { contexte: ctx, tour }); if (res.length) body.resultats_outils = res.slice(0, 9);
    const r = await handle(req(body), d); x = await r.json(); if (!r.ok || !x.data || x.data.type_reponse !== 'outil' || tour >= 3) return { r, x, tour };
    x.data.outils.slice(0, 3).forEach((o) => res.push({ id: o.id, outil: o.outil, filtre: o.filtre, resultat: BI.lire(o.outil, o.filtre, P.env()) })); tour = Math.max(tour + 1, x.data.tour);
  }
}
const BASE = { mode: 'action', action: 'demande', domaines: ['Technique'], type: 'Ajouter un ouvrage', description: 'Renseigne les paramètres des poteaux du niveau L2 à partir de la maquette', projet: 'P1', perimetre: { batiment: '', niveau: 'L2', lot: 'Tous les lots' } };
P = mk(900); const ctxG = JSON.parse(JSON.stringify(BI.contexte(P.env(), { niveau: 'L2' })));
/* a) contexte complet : un seul appel, outil de réponse imposé, aucun outil de lecture */
w.appels = []; w.consomme = 0; w.script = [{ name: '$final', input: REP }]; const Pp = mk(9);
let o = await client(Pp, BASE, JSON.parse(JSON.stringify(BI.contexte(Pp.env(), { niveau: 'L2' }))));
eq(o.r.status, 200, 'contexte complet : 200'); eq(w.appels.length, 1, 'un seul appel IA'); eq(w.appels[0].tools.map((t) => t.name), ['proposer_commandes'], 'pas d’outil de lecture quand tout est là'); eq(w.appels[0].tool_choice, { type: 'tool', name: 'proposer_commandes' }, 'réponse imposée'); eq(w.consomme, 1, 'une unité d’usage'); eq(o.x.data.commandes[0].action, 'renseigner_parametres_ouvrage', 'commande renvoyée');
const txt0 = w.appels[0].messages[0].content.map((c) => c.text || '').join('\n'); vrai(/Bibliothèque du projet/.test(txt0) && /T-001/.test(txt0) && /"b_cm"/.test(txt0), 'l’IA reçoit les ouvrages (id), leurs champs'); vrai(/Poteau 1/.test(txt0) && /Niveaux : RDC ; L2 ; L3/.test(txt0), 'contexte pour les commandes'); vrai(!/m@x|@/.test(txt0.replace(/@x/g, '')) || !/m@x/.test(txt0), 'aucun courriel de l’utilisateur transmis'); vrai(/Mode|PROPOSES seulement/.test(w.appels[0].system), 'consigne : propose seulement'); vrai(/lire_ouvrages/.test(w.appels[0].system), 'consigne : outils de lecture expliqués');
/* b) contexte partiel : l'IA demande 2 lectures, le client répond depuis l'état local, puis réponse */
w.appels = []; w.consomme = 0; w.script = [{ name: 'lire_ouvrages', input: { niveau: 'L2', limite: 30, avec_parametres: true } }, { name: 'lire_module', input: { module: 'dimPT' } }, { name: '$final', input: REP }];
o = await client(P, BASE, ctxG);
eq(o.tour, 2, 'deux tours de lecture'); eq(w.appels.length, 3, '3 appels IA'); eq(w.appels[0].tool_choice, { type: 'any' }, 'tour 0 : l’IA choisit (lecture ou réponse)'); eq(w.appels[0].tools.map((t) => t.name), ['proposer_commandes', 'lire_ouvrages', 'lire_maquette', 'lire_module'], 'outils : réponse + 3 lectures');
eq(w.consomme, 3, 'chaque tour passe par la limite d’usage'); eq(o.x.data.type_reponse, 'texte', 'réponse finale'); eq(o.x.data.lecture.tour, 2, 'tour annoncé');
const txt2 = w.appels[2].messages[0].content.map((c) => c.text || '').join('\n'); vrai(/Résultats des lectures demandées/.test(txt2) && /Lecture 1 — lire_ouvrages/.test(txt2) && /Lecture 2 — lire_module/.test(txt2), 'les résultats lus localement sont donnés à l’IA'); vrai(/"niveau":"L2"/.test(txt2), 'filtre transmis'); vrai(/Contexte PARTIEL/.test(txt2), 'contexte annoncé partiel');
/* c) l'IA insiste : au 3e tour, plus d'outil de lecture, réponse imposée */
w.appels = []; w.consomme = 0; w.script = [{ name: 'lire_maquette', input: { classe: 'poteau' } }, { name: 'lire_ouvrages', input: {} }, { name: 'lire_module', input: { module: 'dimPT' } }, { name: '$final', input: REP }];
o = await client(P, BASE, ctxG); eq(w.appels.length, 4, '3 lectures + la réponse'); eq(w.appels[3].tools.map((t) => t.name), ['proposer_commandes'], 'tour 3 : plus d’outil de lecture'); eq(w.appels[3].tool_choice, { type: 'tool', name: 'proposer_commandes' }, 'tour 3 : réponse imposée'); eq(o.x.data.type_reponse, 'texte', '3 tours maximum, puis réponse');
/* d) tour falsifié (> 3) ou résultats énormes : plafonnés */
w.appels = []; w.script = [{ name: '$final', input: REP }]; let r = await handle(req(Object.assign({}, BASE, { contexte: ctxG, tour: 99, resultats_outils: new Array(40).fill({ id: 'x', outil: 'lire_ouvrages', filtre: {}, resultat: { z: 'Q'.repeat(100000) } }).concat([{ outil: 'supprimer_tout', resultat: 1 }]) })), d);
eq(r.status, 200, 'tour falsifié : borné'); eq(w.appels[0].tools.length, 1, 'tour > 3 : pas de lecture'); const tx = w.appels[0].messages[0].content.map((c) => c.text || '').join('\n'); vrai(tx.length < 400000, 'résultats d’outils plafonnés avant l’IA (' + tx.length + ' car.)'); vrai(!/supprimer_tout/.test(tx), 'outil inconnu écarté');
/* e) l'IA demande une lecture alors qu'aucune n'est permise : refus propre, usage remboursé */
w.appels = []; w.rembourse = 0; w.script = [{ name: 'lire_ouvrages', input: {} }]; r = await handle(req(Object.assign({}, BASE, { contexte: BI.contexte(Pp.env(), {}) })), d); eq(r.status, 502, 'lecture demandée sans contexte partiel : 502'); eq(w.rembourse, 1, 'usage remboursé');
/* f) un rapport (pas une demande) peut aussi lire, mais ne renvoie jamais de commande */
w.appels = []; w.script = [{ name: '$final', input: Object.assign({}, REP) }]; r = await handle(req(Object.assign({}, BASE, { action: 'rapport', contexte: ctxG })), d); const jr = await r.json(); eq(w.appels[0].tools[0].name, 'repondre_action', 'rapport : outil sans commandes'); eq(jr.data.commandes, undefined, 'rapport : jamais de commandes');
/* g) sans jeton : refus avant tout */
w.appels = []; r = await handle(new Request('http://x', { method: 'POST', body: JSON.stringify(BASE) }), d); eq(r.status, 401, 'sans jeton : 401'); eq(w.appels.length, 0, 'sans jeton : pas d’IA');
console.log(n + ' vérifications, ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0);
