using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Bina.Revit.Core
{
    /* Passerelle locale : petit service HTTP qui n'écoute QUE sur 127.0.0.1 (jamais le réseau), pour que l'application Bina, où qu'elle tourne
       (fenêtre du plugin, autre fenêtre web, navigateur), trouve le logiciel et lui parle. Voir docs/pont-hote.md.
       Sécurité : adresse source de la page vérifiée (en-tête Origin), nom d'hôte vérifié (anti « DNS rebinding »), jeton aléatoire pour toute demande,
       en-têtes CORS et accès au réseau privé (Private Network Access) pour une page https qui appelle localhost. */
    public static class ContratPasserelle
    {
        public const int PortMin = 47800;
        public const int PortMax = 47819;
        public const string Version = "1.0";
        public static readonly string[] OriginesParDefaut = { "https://been11.com", "https://www.been11.com" };
        public const int MaxEntetes = 16 * 1024;
    }

    public class ServiceLocal : IDisposable
    {
        readonly Func<RequetePont, Task<string>> traiter;
        readonly HashSet<string> origines;
        readonly string jeton;
        TcpListener ecoute;
        CancellationTokenSource arret = new CancellationTokenSource();

        public int Port { get; private set; }
        public string Jeton { get { return jeton; } }
        public IEnumerable<string> Origines { get { return origines; } }
        public string VersionPlugin = "";
        public string VersionOutil = "";
        public string Document = "";
        public string NomOutil = "Revit";
        public string DerniereDemande = "";
        public DateTime? DerniereDemandeUtc;
        public int NbDemandes;

        public ServiceLocal(Func<RequetePont, Task<string>> traiterRequete, IEnumerable<string> originesAutorisees, string jetonAleatoire)
        {
            traiter = traiterRequete;
            origines = new HashSet<string>(originesAutorisees.Where(o => !string.IsNullOrWhiteSpace(o)).Select(o => o.TrimEnd('/')), StringComparer.OrdinalIgnoreCase);
            jeton = jetonAleatoire;
        }

        public static string NouveauJeton()
        {
            var b = new byte[24];
            using (var r = System.Security.Cryptography.RandomNumberGenerator.Create()) r.GetBytes(b);
            return string.Concat(b.Select(x => x.ToString("x2", CultureInfo.InvariantCulture)));
        }

        /* Cherche le premier port libre de la plage ; rend le port, ou lève une exception s'il n'y en a aucun. */
        public int Demarrer(int portMin, int portMax)
        {
            Exception derniere = null;
            for (int p = portMin; p <= portMax; p++)
            {
                try
                {
                    var l = new TcpListener(IPAddress.Loopback, p);
                    l.ExclusiveAddressUse = true;
                    l.Start();
                    ecoute = l; Port = p;
                    Task.Run(() => Boucle(l, arret.Token));
                    return p;
                }
                catch (SocketException ex) { derniere = ex; }
            }
            throw new InvalidOperationException("Aucun port libre entre " + portMin + " et " + portMax + " : " + (derniere != null ? derniere.Message : ""));
        }

        public void Dispose()
        {
            try { arret.Cancel(); } catch (Exception) { }
            try { if (ecoute != null) ecoute.Stop(); } catch (Exception) { }
        }

        async Task Boucle(TcpListener l, CancellationToken ct)
        {
            while (!ct.IsCancellationRequested)
            {
                TcpClient c;
                try { c = await l.AcceptTcpClientAsync(); }
                catch (Exception) { return; }
                var ignore = Task.Run(() => Servir(c, ct));
            }
        }

        class Requete
        {
            public string Methode, Chemin, Corps = "";
            public Dictionary<string, string> Entetes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            public string En(string k) { string v; return Entetes.TryGetValue(k, out v) ? v : null; }
        }

        async Task Servir(TcpClient c, CancellationToken ct)
        {
            using (c)
            {
                try
                {
                    c.ReceiveTimeout = 15000; c.SendTimeout = 15000;
                    var flux = c.GetStream();
                    Requete rq;
                    try { rq = await LireRequete(flux); }
                    catch (Exception) { await Ecrire(flux, 400, "Requête illisible.", null, null); return; }
                    if (rq == null) return;
                    await Repondre(flux, rq);
                }
                catch (Exception) { /* connexion coupée : rien à faire */ }
            }
        }

        static async Task<Requete> LireRequete(NetworkStream flux)
        {
            var tampon = new byte[4096]; var tete = new MemoryStream(); int fin = -1; byte[] tout = null; int lus;
            while (fin < 0)
            {
                lus = await flux.ReadAsync(tampon, 0, tampon.Length);
                if (lus <= 0) return null;
                tete.Write(tampon, 0, lus);
                if (tete.Length > ContratPasserelle.MaxEntetes + ContratPont.MaxTailleMessage) throw new InvalidDataException();
                tout = tete.ToArray();
                fin = Cherche(tout, new byte[] { 13, 10, 13, 10 });
                if (fin < 0 && tout.Length > ContratPasserelle.MaxEntetes) throw new InvalidDataException();
            }
            string entetes = Encoding.ASCII.GetString(tout, 0, fin);
            var lignes = entetes.Split(new[] { "\r\n" }, StringSplitOptions.None);
            var p = lignes[0].Split(' ');
            if (p.Length < 3) throw new InvalidDataException();
            var rq = new Requete { Methode = p[0].ToUpperInvariant(), Chemin = p[1] };
            for (int i = 1; i < lignes.Length; i++)
            {
                int k = lignes[i].IndexOf(':'); if (k <= 0) continue;
                rq.Entetes[lignes[i].Substring(0, k).Trim()] = lignes[i].Substring(k + 1).Trim();
            }
            long longueur = 0; string cl = rq.En("Content-Length");
            if (cl != null && !long.TryParse(cl, NumberStyles.None, CultureInfo.InvariantCulture, out longueur)) throw new InvalidDataException();
            if (longueur > ContratPont.MaxTailleMessage) throw new InvalidDataException();
            var corps = new MemoryStream(); int dejaLus = tout.Length - (fin + 4);
            if (dejaLus > 0) corps.Write(tout, fin + 4, Math.Min(dejaLus, (int)longueur));
            while (corps.Length < longueur)
            {
                lus = await flux.ReadAsync(tampon, 0, (int)Math.Min(tampon.Length, longueur - corps.Length));
                if (lus <= 0) throw new InvalidDataException();
                corps.Write(tampon, 0, lus);
            }
            rq.Corps = Encoding.UTF8.GetString(corps.ToArray());
            return rq;
        }

        static int Cherche(byte[] a, byte[] motif)
        {
            for (int i = 0; i <= a.Length - motif.Length; i++)
            {
                int j = 0; while (j < motif.Length && a[i + j] == motif[j]) j++;
                if (j == motif.Length) return i;
            }
            return -1;
        }

        /* Le nom d'hôte de la requête doit être 127.0.0.1 ou localhost avec NOTRE port (un site tiers qui ferait pointer son nom vers 127.0.0.1 est refusé). */
        bool HoteValide(string host)
        {
            if (string.IsNullOrEmpty(host)) return false;
            string h = host.Trim().ToLowerInvariant();
            return h == "127.0.0.1:" + Port || h == "localhost:" + Port;
        }

        public bool OrigineAcceptee(string origine)
        {
            return !string.IsNullOrEmpty(origine) && origines.Contains(origine.TrimEnd('/'));
        }

        async Task Repondre(NetworkStream flux, Requete rq)
        {
            string origine = rq.En("Origin");
            bool ok = OrigineAcceptee(origine);
            string chemin = rq.Chemin; int q = chemin.IndexOf('?'); if (q >= 0) chemin = chemin.Substring(0, q);
            if (!HoteValide(rq.En("Host"))) { await Ecrire(flux, 403, "Nom d'hôte refusé.", null, null); return; }

            if (rq.Methode == "OPTIONS")
            {
                if (!ok) { await Ecrire(flux, 403, "Origine refusée.", null, null); return; }
                await Ecrire(flux, 204, "", origine, null); return;
            }
            if (rq.Methode == "GET" && chemin == "/ping")
            {
                /* Sans Origin (adresse tapée dans le navigateur) : réponse minimale, sans jeton. Avec une origine refusée : refus. */
                if (origine == null) { await Ecrire(flux, 200, "{\"bina\":true,\"passerelle\":" + JsonEcriture.Texte(ContratPasserelle.Version) + ",\"message\":\"Passerelle Bina active sur cet ordinateur.\"}", null, "application/json"); return; }
                if (!ok) { await Ecrire(flux, 403, "{\"bina\":true,\"erreur\":\"origine_refusee\"}", null, "application/json"); return; }
                await Ecrire(flux, 200, InfoPing(), origine, "application/json"); return;
            }
            if (rq.Methode == "POST" && chemin == "/pont")
            {
                if (!ok) { await Ecrire(flux, 403, "{\"ok\":false,\"erreur\":\"origine_refusee\"}", null, "application/json"); return; }
                string auth = rq.En("Authorization");
                if (auth == null || !auth.StartsWith("Bearer ", StringComparison.Ordinal) || !EgalConstant(auth.Substring(7).Trim(), jeton))
                { await Ecrire(flux, 401, "{\"ok\":false,\"erreur\":\"jeton_invalide\"}", origine, "application/json"); return; }
                LecturePont l = PontMessages.Lire(rq.Corps);
                if (!l.Ok) { await Ecrire(flux, 400, PontMessages.Erreur(l.Id, l.Erreur), origine, "application/json"); return; }
                DerniereDemande = l.Requete.Type; DerniereDemandeUtc = DateTime.UtcNow; Interlocked.Increment(ref NbDemandes);
                string rep;
                try { rep = await traiter(l.Requete); }
                catch (Exception ex) { rep = PontMessages.Erreur(l.Id, "Le logiciel n'a pas pu faire cette demande : " + ex.Message); }
                await Ecrire(flux, 200, rep, origine, "application/json"); return;
            }
            await Ecrire(flux, 404, "Introuvable.", ok ? origine : null, null);
        }

        string InfoPing()
        {
            var sb = new StringBuilder("{\"bina\":true,\"passerelle\":").Append(JsonEcriture.Texte(ContratPasserelle.Version));
            sb.Append(",\"hote\":\"revit\",\"nom\":").Append(JsonEcriture.Texte(NomOutil)).Append(",\"protocole\":").Append(JsonEcriture.Texte(ContratPont.Protocole));
            sb.Append(",\"version_outil\":").Append(JsonEcriture.Texte(VersionOutil)).Append(",\"version_plugin\":").Append(JsonEcriture.Texte(VersionPlugin));
            sb.Append(",\"document\":").Append(JsonEcriture.Texte(Document ?? "")).Append(",\"processus\":").Append(System.Diagnostics.Process.GetCurrentProcess().Id.ToString(CultureInfo.InvariantCulture));
            sb.Append(",\"port\":").Append(Port.ToString(CultureInfo.InvariantCulture)).Append(",\"jeton\":").Append(JsonEcriture.Texte(jeton)).Append("}");
            return sb.ToString();
        }

        static bool EgalConstant(string a, string b)
        {
            if (a == null || b == null || a.Length != b.Length) return false;
            int d = 0; for (int i = 0; i < a.Length; i++) d |= a[i] ^ b[i];
            return d == 0;
        }

        static string Raison(int code)
        {
            switch (code) { case 200: return "OK"; case 204: return "No Content"; case 400: return "Bad Request"; case 401: return "Unauthorized"; case 403: return "Forbidden"; case 404: return "Not Found"; default: return "Error"; }
        }

        /* origine non nulle : en-têtes CORS pour cette origine seulement + autorisation « réseau privé ». */
        static async Task Ecrire(NetworkStream flux, int code, string corps, string origine, string type)
        {
            byte[] b = Encoding.UTF8.GetBytes(corps ?? "");
            var sb = new StringBuilder();
            sb.Append("HTTP/1.1 ").Append(code).Append(' ').Append(Raison(code)).Append("\r\n");
            sb.Append("Content-Type: ").Append(type ?? "text/plain; charset=utf-8").Append(type != null ? "; charset=utf-8" : "").Append("\r\n");
            sb.Append("Content-Length: ").Append(b.Length).Append("\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n");
            if (origine != null)
            {
                sb.Append("Access-Control-Allow-Origin: ").Append(origine).Append("\r\nVary: Origin\r\n");
                sb.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization\r\n");
                sb.Append("Access-Control-Allow-Private-Network: true\r\nAccess-Control-Max-Age: 600\r\n");
            }
            sb.Append("\r\n");
            byte[] h = Encoding.ASCII.GetBytes(sb.ToString());
            await flux.WriteAsync(h, 0, h.Length);
            if (b.Length > 0 && code != 204) await flux.WriteAsync(b, 0, b.Length);
            await flux.FlushAsync();
        }
    }
}
