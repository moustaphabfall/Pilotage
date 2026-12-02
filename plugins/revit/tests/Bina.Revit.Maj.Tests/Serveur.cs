using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using Bina.Revit.Maj;

namespace Bina.Revit.Maj.Tests
{
    /* Faux site de mises à jour : vrai serveur HTTP sur 127.0.0.1, vraie signature RSA, vrais zip. */
    public sealed class Serveur : IDisposable
    {
        public readonly string Dossier = Path.Combine(Path.GetTempPath(), "bina-test-" + Guid.NewGuid().ToString("N"));
        public readonly RSA Cle = RSA.Create(2048);
        public readonly Dictionary<string, byte[]> Fichiers = new Dictionary<string, byte[]>();
        public readonly Dictionary<string, string> Redirections = new Dictionary<string, string>();
        public readonly Dictionary<string, int> Compteur = new Dictionary<string, int>();
        public string Base;
        HttpListener ecoute; Thread fil; int port;

        public Serveur(bool demarrer = true)
        {
            Directory.CreateDirectory(Dossier);
            port = PortLibre();
            Base = "http://127.0.0.1:" + port;
            if (demarrer) Demarrer();
        }

        static int PortLibre() { var l = new System.Net.Sockets.TcpListener(IPAddress.Loopback, 0); l.Start(); int p = ((IPEndPoint)l.LocalEndpoint).Port; l.Stop(); return p; }

        public void Demarrer()
        {
            ecoute = new HttpListener(); ecoute.Prefixes.Add(Base + "/"); ecoute.Start();
            fil = new Thread(Boucle) { IsBackground = true }; fil.Start();
        }

        void Boucle()
        {
            while (ecoute.IsListening)
            {
                HttpListenerContext c;
                try { c = ecoute.GetContext(); } catch (Exception) { return; }
                try
                {
                    string chemin = c.Request.Url.AbsolutePath;
                    lock (Compteur) { Compteur[chemin] = (Compteur.ContainsKey(chemin) ? Compteur[chemin] : 0) + 1; }
                    if (Redirections.ContainsKey(chemin)) { c.Response.StatusCode = 302; c.Response.RedirectLocation = Redirections[chemin]; c.Response.Close(); continue; }
                    byte[] b;
                    if (Fichiers.TryGetValue(chemin, out b)) { c.Response.StatusCode = 200; c.Response.OutputStream.Write(b, 0, b.Length); }
                    else c.Response.StatusCode = 404;
                    c.Response.Close();
                }
                catch (Exception) { try { c.Response.Abort(); } catch (Exception) { } }
            }
        }

        public void Arreter() { try { ecoute.Stop(); ecoute.Close(); } catch (Exception) { } }

        public RSAParameters Publique { get { return Cle.ExportParameters(false); } }

        public Reglages Reglages()
        {
            return new Reglages { ManifesteUrl = Base + "/revit/manifeste.json", Cle = Publique, AutoriserHttpLocal = true, DelaiManifesteSec = 3, DelaiPaquetSec = 5 };
        }

        public static byte[] Zip(Dictionary<string, string> contenu)
        {
            using (var ms = new MemoryStream())
            {
                using (var za = new ZipArchive(ms, ZipArchiveMode.Create, true))
                    foreach (var kv in contenu) { var e = za.CreateEntry(kv.Key); using (var w = new StreamWriter(e.Open(), new UTF8Encoding(false))) w.Write(kv.Value); }
                return ms.ToArray();
            }
        }

        /* Publie une version : paquets par année + manifeste signé. Les options permettent de tricher (mauvaise empreinte, mauvaise signature…). */
        public void Publier(string version, string[] annees, string chargeurMin = "1.0.0", bool mauvaiseEmpreinte = false, bool mauvaiseSignature = false, byte[] paquetPerso = null)
        {
            var sb = new StringBuilder("{\"schema\":1,\"version\":\"" + version + "\",\"chargeur_minimum\":\"" + chargeurMin + "\",\"notes\":\"essai\",\"annees\":{");
            bool premier = true;
            foreach (string a in annees)
            {
                byte[] z = paquetPerso ?? Zip(new Dictionary<string, string> { { "Bina.Revit.Addin.dll", "dll-" + version + "-" + a }, { "Bina.Revit.Core.dll", "core" } });
                string rel = "revit/versions/" + version + "/coeur-" + version + "-revit" + a + ".zip";
                Fichiers["/" + rel] = z;
                string sha = Empreinte.Sha256Hex(z);
                if (mauvaiseEmpreinte) sha = new string('0', 64);
                if (!premier) sb.Append(","); premier = false;
                sb.Append("\"" + a + "\":{\"url\":\"" + rel.Replace("revit/", "") + "\",\"sha256\":\"" + sha + "\",\"taille\":" + z.Length + "}");
            }
            sb.Append("}}");
            byte[] m = new UTF8Encoding(false).GetBytes(sb.ToString());
            byte[] sig = Cle.SignData(m, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
            if (mauvaiseSignature) sig[5] ^= 0x55;
            Fichiers["/revit/manifeste.json"] = m;
            Fichiers["/revit/manifeste.json.sig"] = Encoding.ASCII.GetBytes(Convert.ToBase64String(sig));
        }

        public void Dispose() { Arreter(); try { Directory.Delete(Dossier, true); } catch (Exception) { } Cle.Dispose(); }

        public Dossiers Dossiers() { return new Dossiers(Path.Combine(Dossier, "AppData"), Path.Combine(Dossier, "Local", "ombre")); }

        public MiseAJour Maj(Dossiers d, out Journal j, string chargeur = "1.0.0")
        {
            Reglages r = Reglages(); j = new Journal(d.Journal);
            return new MiseAJour(d, r, j, new HttpRecuperateur(new Politique(r.ManifesteUrl, true)), chargeur);
        }

        /* Pose une version « installée » (comme le ferait le pack). */
        public static void Installer(Dossiers d, string version, string annee)
        {
            string c = d.Coeur(version, annee); Directory.CreateDirectory(c);
            File.WriteAllText(Path.Combine(c, "Bina.Revit.Addin.dll"), "dll-" + version);
        }
    }
}
