// Fonction « push-rappels » : envoie les notifications push (Web Push, VAPID) des rappels de démarches administratives.
// Appelée une fois par jour (planification, secret x-cron-secret) et à la demande du super administrateur (jeton de connexion).
// Lecture des démarches : le navigateur écrit, à chaque sauvegarde du projet, un petit document « pilotage/demarches-rappels » (table docs) :
// {v:1, items:[{id,t,e,s,r,rn,re}]} = id, titre court, échéance, statut, jours de rappel, responsable (nom, e-mail). C'est la seule lecture côté serveur
// (les démarches elles-mêmes sont dans l'état du projet, découpé en blocs : on n'y touche pas). Secrets : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_CRON_SECRET.
// Règles : jamais la nuit (8 h à 19 h, heure de Paris), jamais deux fois la même notification (journal), abonnements expirés (404/410) supprimés.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const J = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
export const OUVERTS = ['afaire', 'envoyee', 'attente', 'complement'];
export const PLAGE = { debut: 8, fin: 19 };
export const RETARD_MAX_JOURS = 14;
export const GROUPE_A_PARTIR_DE = 4;
/* rôles de l'application qui ne modifient pas les démarches (même liste que les préréglages de l'application) */
const SANS_MODIFIER = ['Chef de chantier', 'Chef d’équipe', 'Poseur', 'Manager', 'Agent', 'Client', 'Élève stagiaire'];
const SANS_VOIR = ['Poseur', 'Manager', 'Agent', 'Client', 'Élève stagiaire'];

export type Item = { id: string; t?: string; e?: string; s?: string; r?: number; rn?: string; re?: string };
export type Membre = { user_id: string; role?: string; fonctions?: Record<string, unknown> | null; actif?: boolean; nom?: string; email?: string };
export type Abo = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; types?: string[]; actif?: boolean };
export type Payload = { t: string; b: string; url: string; tag: string };

const RE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const jours = (a: string, b: string): number | null => {
  if (!RE_ISO.test(a || '') || !RE_ISO.test(b || '')) return null;
  const A = a.split('-').map(Number), B = b.split('-').map(Number);
  return Math.round((Date.UTC(B[0], B[1] - 1, B[2]) - Date.UTC(A[0], A[1] - 1, A[2])) / 86400000);
};
/* date et heure à Paris (gère l'heure d'été) */
export function heureParis(now: Date): { date: string; heure: number } {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const g = (k: string) => p.find((x) => x.type === k)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, heure: parseInt(g('hour'), 10) };
}
export const dansPlage = (heure: number) => heure >= PLAGE.debut && heure < PLAGE.fin;
/* 'retard' : échéance passée ; 'bientot' : échéance dans le délai de rappel (3 jours par défaut) ; sinon rien */
export function classer(d: Item, aujourdhui: string): 'retard' | 'bientot' | null {
  if (!d || !OUVERTS.includes(String(d.s || 'afaire')) || !d.e || !RE_ISO.test(d.e)) return null;
  const n = jours(aujourdhui, d.e); if (n === null) return null;
  if (n < 0) return -n <= RETARD_MAX_JOURS ? 'retard' : null;
  const r = d.r === undefined || d.r === null || (d.r as unknown) === '' ? 3 : Math.max(0, Math.min(60, Number(d.r) || 0));
  return n <= r ? 'bientot' : null;
}
/* gestion = rôle de projet admin, ou membre autorisé à modifier les démarches (jamais le rôle lecteur) */
export function estGestion(m: Membre): boolean {
  if (!m || m.actif === false) return false;
  if (m.role === 'admin') return true;
  if (m.role === 'lecteur') return false;
  const f = (m.fonctions || {}) as Record<string, unknown>;
  if (f['demarches'] === false || f['demarches.edit'] === false) return false;
  if (f['demarches.edit'] === true && f['demarches'] !== false) return true;
  const r = String(f['_role'] || '');
  return !SANS_MODIFIER.includes(r);
}
export function peutVoir(m: Membre): boolean {
  if (!m || m.actif === false) return false;
  const f = (m.fonctions || {}) as Record<string, unknown>;
  if (f['demarches'] === false) return false;
  if (f['demarches'] === true) return true;
  return !SANS_VOIR.includes(String(f['_role'] || ''));
}
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();
/* destinataires : le responsable de la démarche (e-mail ou nom) + les rôles de gestion du projet ; toujours des membres actifs qui peuvent voir la rubrique */
export function destinataires(d: Item, membres: Membre[]): string[] {
  const out = new Set<string>();
  membres.filter(peutVoir).forEach((m) => {
    const resp = (d.re && norm(m.email) === norm(d.re)) || (d.rn && norm(m.nom) === norm(d.rn) && norm(m.nom) !== '');
    if (resp || estGestion(m)) out.add(m.user_id);
  });
  return [...out];
}
export const cleDedoublonnage = (projet: string, d: Item, type: 'bientot' | 'retard', jour: string, user: string) =>
  [projet, d.id, type, type === 'bientot' ? d.e : jour, user].join('|');
const frd = (iso: string) => iso.split('-').reverse().join('/');
/* texte de la notification : titre générique + nom court de la démarche, rien d'autre */
export function charge(projet: string, d: Item, type: 'bientot' | 'retard'): Payload {
  const nom = clean(d.t, 50) || 'Démarche';
  return { t: 'Been11 · Démarches', b: (type === 'retard' ? 'En retard : ' : 'Échéance proche : ') + nom + ' (' + frd(String(d.e)) + ')', url: './?dem=' + encodeURIComponent(d.id) + '&p=' + encodeURIComponent(projet), tag: 'dem-' + type + '-' + d.id };
}
export const chargeGroupee = (projet: string, n: number): Payload => ({ t: 'Been11 · Démarches', b: n + ' démarches demandent votre attention.', url: './?dem=liste&p=' + encodeURIComponent(projet), tag: 'dem-groupe-' + projet });

export interface Deps {
  now(): Date;
  cronSecret: string | undefined;
  getUser(token: string): Promise<{ id: string } | null>;
  getProfile(id: string): Promise<{ role: string; approuve: boolean } | null>;
  projets(): Promise<string[]>;
  rappels(projet: string): Promise<Item[]>;
  membres(projet: string): Promise<Membre[]>;
  abonnements(users: string[]): Promise<Abo[]>;
  reserver(cle: string, projet: string, demarche: string, type: 'bientot' | 'retard', user: string): Promise<boolean>;
  liberer(cle: string): Promise<void>;
  envoyer(abo: Abo, p: Payload): Promise<{ ok: boolean; gone?: boolean; erreur?: string }>;
  supprimerAbo(id: string): Promise<void>;
  noterEnvoi(id: string): Promise<void>;
  nettoyer(): Promise<void>;
}
type Role = 'cron' | 'admin';
async function autoriser(req: Request, d: Deps): Promise<Role | null> {
  const s = req.headers.get('x-cron-secret');
  if (s && d.cronSecret && s === d.cronSecret) return 'cron';
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const u = await d.getUser(token).catch(() => null); if (!u) return null;
  const p = await d.getProfile(u.id).catch(() => null);
  return p && p.approuve && p.role === 'admin' ? 'admin' : null;
}
export type Bilan = { ok: true; hors_plage?: boolean; date: string; heure: number; envoyes: number; ignores_doublon: number; sans_abonnement: number; supprimes: number; erreurs: number; prevus?: number };
export async function executer(d: Deps, o: { ignorerPlage?: boolean; essai?: boolean }): Promise<Bilan> {
  const { date, heure } = heureParis(d.now());
  const b: Bilan = { ok: true, date, heure, envoyes: 0, ignores_doublon: 0, sans_abonnement: 0, supprimes: 0, erreurs: 0, prevus: 0 };
  if (!o.ignorerPlage && !dansPlage(heure)) return { ...b, hors_plage: true };
  for (const projet of await d.projets()) {
    const items = (await d.rappels(projet)).filter((x) => x && x.id && classer(x, date));
    if (!items.length) continue;
    const membres = await d.membres(projet);
    const aEnvoyer = new Map<string, { item: Item; type: 'bientot' | 'retard' }[]>();
    items.forEach((it) => { const type = classer(it, date)!; destinataires(it, membres).forEach((u) => { if (!aEnvoyer.has(u)) aEnvoyer.set(u, []); aEnvoyer.get(u)!.push({ item: it, type }); }); });
    const abos = await d.abonnements([...aEnvoyer.keys()]);
    for (const [user, liste] of aEnvoyer) {
      const mes = abos.filter((a) => a.user_id === user && a.actif !== false);
      if (!mes.length) { b.sans_abonnement++; continue; }
      /* appareils qui acceptent ce type de rappel */
      const dues: { item: Item; type: 'bientot' | 'retard'; cle: string }[] = [];
      for (const x of liste) {
        const types = new Set(mes.flatMap((a) => (a.types && a.types.length ? a.types : ['echeance', 'retard'])));
        if (!types.has(x.type === 'bientot' ? 'echeance' : 'retard')) continue;
        const cle = cleDedoublonnage(projet, x.item, x.type, date, user);
        if (o.essai) { b.prevus!++; continue; }
        if (!(await d.reserver(cle, projet, x.item.id, x.type, user))) { b.ignores_doublon++; continue; }
        dues.push({ ...x, cle });
      }
      if (!dues.length) continue;
      const tAbo = (a: Abo) => (a.types && a.types.length ? a.types : ['echeance', 'retard']);
      const envois: { p: Payload; abos: Abo[] }[] = dues.length >= GROUPE_A_PARTIR_DE
        ? [{ p: chargeGroupee(projet, dues.length), abos: mes }]
        : dues.map((x) => ({ p: charge(projet, x.item, x.type), abos: mes.filter((a) => tAbo(a).includes(x.type === 'bientot' ? 'echeance' : 'retard')) }));
      let livre = false;
      for (const e of envois) for (const a of e.abos) {
        const r = await d.envoyer(a, e.p).catch((err) => ({ ok: false, erreur: String(err) }));
        if (r.ok) { b.envoyes++; livre = true; await d.noterEnvoi(a.id).catch(() => {}); }
        else if (r.gone) { await d.supprimerAbo(a.id).catch(() => {}); b.supprimes++; }
        else b.erreurs++;
      }
      /* rien n'est parti (panne passagère) : on libère les clés pour réessayer au prochain passage */
      if (!livre) for (const x of dues) await d.liberer(x.cle).catch(() => {});
    }
  }
  if (!o.essai) await d.nettoyer().catch(() => {});
  return b;
}
export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return J({ error: 'Méthode non autorisée' }, 405);
  try {
    const role = await autoriser(req, d);
    if (!role) return J({ error: 'Accès refusé' }, 401);
    let b: Record<string, unknown> = {}; try { b = await req.json(); } catch (_) { /* corps vide accepté */ }
    /* « à la demande » : le super administrateur peut ignorer la plage horaire ; la planification, jamais */
    const bilan = await executer(d, { ignorerPlage: role === 'admin' && b.ignorerPlage === true, essai: role === 'admin' && b.essai === true });
    return J(bilan);
  } catch (e) {
    return J({ error: String((e as Error).message || e) }, 500);
  }
}
/* dépendances réelles : base Supabase (clé de service, jamais envoyée au navigateur) et bibliothèque web-push */
async function depsReelles(): Promise<Deps> {
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const webpush = (await import('npm:web-push@3.6.7')).default;
  const env = (k: string) => Deno.env.get(k);
  webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:contact@example.com', env('VAPID_PUBLIC_KEY')!, env('VAPID_PRIVATE_KEY')!);
  const db = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const mailCache = new Map<string, string>();
  return {
    now: () => new Date(),
    cronSecret: env('PUSH_CRON_SECRET'),
    async getUser(token) { const { data: { user } } = await db.auth.getUser(token); return user ? { id: user.id } : null; },
    async getProfile(id) { const { data } = await db.from('profiles').select('role,approuve').eq('id', id).maybeSingle(); return data as any; },
    async projets() { const { data } = await db.from('docs').select('projet_id').eq('path', 'pilotage/demarches-rappels'); return [...new Set((data || []).map((x: any) => String(x.projet_id)))]; },
    async rappels(projet) { const { data } = await db.from('docs').select('data').eq('projet_id', projet).eq('path', 'pilotage/demarches-rappels').maybeSingle(); const it = (data as any)?.data?.items; return Array.isArray(it) ? it.slice(0, 500) : []; },
    async membres(projet) {
      const { data } = await db.from('projet_membres').select('user_id,role,fonctions,actif').eq('projet_id', projet).eq('actif', true);
      const ms = (data || []) as any[]; const ids = ms.map((m) => m.user_id);
      const { data: pr } = ids.length ? await db.from('profiles').select('id,nom').in('id', ids) : { data: [] };
      const noms = new Map((pr || []).map((p: any) => [p.id, p.nom || '']));
      const out: Membre[] = [];
      for (const m of ms) {
        if (!mailCache.has(m.user_id)) { const { data: u } = await db.auth.admin.getUserById(m.user_id); mailCache.set(m.user_id, u?.user?.email || ''); }
        out.push({ user_id: m.user_id, role: m.role, fonctions: m.fonctions, actif: m.actif, nom: noms.get(m.user_id) || '', email: mailCache.get(m.user_id) || '' });
      }
      return out;
    },
    async abonnements(users) { if (!users.length) return []; const { data } = await db.from('push_abonnements').select('id,user_id,endpoint,p256dh,auth,types,actif').in('user_id', users).eq('actif', true); return (data || []) as Abo[]; },
    async reserver(cle, projet, demarche, type, user) {
      const { data, error } = await db.from('push_journal').upsert({ cle, projet_id: projet, demarche_id: demarche, type, user_id: user }, { onConflict: 'cle', ignoreDuplicates: true }).select('cle');
      if (error) throw error; return !!(data && data.length);
    },
    async liberer(cle) { await db.from('push_journal').delete().eq('cle', cle); },
    async envoyer(a, p) {
      try { await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(p), { TTL: 86400, urgency: 'normal' }); return { ok: true }; }
      catch (e) { const c = (e as any)?.statusCode; return c === 404 || c === 410 ? { ok: false, gone: true } : { ok: false, erreur: String((e as any)?.message || e).slice(0, 200) }; }
    },
    async supprimerAbo(id) { await db.from('push_abonnements').delete().eq('id', id); },
    async noterEnvoi(id) { await db.from('push_abonnements').update({ dernier_envoi: new Date().toISOString() }).eq('id', id); },
    async nettoyer() { await db.rpc('push_nettoyer'); },
  };
}
let depsCache: Promise<Deps> | null = null;
if (typeof Deno !== 'undefined' && typeof (Deno as any).serve === 'function') {
  (Deno as any).serve((req: Request) => { depsCache = depsCache || depsReelles(); return depsCache.then((d) => handle(req, d)); });
}
