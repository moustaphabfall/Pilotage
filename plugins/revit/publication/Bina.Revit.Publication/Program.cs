using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Bina.Revit.Maj;

namespace Bina.Revit.Publication
{
    /*  cle      --privee <fichier.pem> --source <CleManifeste.cs>
        publier  --version V --chargeur-minimum M --privee <fichier.pem> --source <CleManifeste.cs> --entrees <dossier> --sortie <dossier> [--notes "texte"]
                 (dossier d'entrées : un sous-dossier « 2023 », « 2025 »… par année, contenant la sortie de compilation du cœur)
        verifier --manifeste <fichier> --source <CleManifeste.cs>     (le fichier .sig doit être à côté) */
    static class Program
    {
        static int Main(string[] args)
        {
            try
            {
                if (args.Length == 0) return Aide();
                var o = Options(args);
                switch (args[0])
                {
                    case "cle": return Cle(o);
                    case "publier": return Publier(o);
                    case "verifier": return Verifier(o);
                    default: return Aide();
                }
            }
            catch (Exception ex) { Console.Error.WriteLine("ERREUR : " + ex.Message); return 1; }
        }

        static int Aide()
        {
            Console.WriteLine("Usage : cle | publier | verifier   (voir plugins/revit/docs ou README de publication)");
            return 2;
        }

        static Dictionary<string, string> Options(string[] a)
        {
            var d = new Dictionary<string, string>();
            for (int i = 1; i < a.Length; i++) if (a[i].StartsWith("--")) d[a[i].Substring(2)] = i + 1 < a.Length ? a[++i] : "";
            return d;
        }

        static string Req(Dictionary<string, string> o, string k) { string v; if (!o.TryGetValue(k, out v) || v.Length == 0) throw new Exception("option --" + k + " manquante."); return v; }

        static int Cle(Dictionary<string, string> o)
        {
            string privee = Req(o, "privee"), source = Req(o, "source");
            if (File.Exists(privee)) throw new Exception("La clé privée existe déjà (" + privee + "). Elle n'est jamais écrasée : changer de clé obligerait à réinstaller le chargeur chez tous les utilisateurs.");
            if (IsInRepo(privee)) throw new Exception("Choisissez un emplacement HORS du dépôt pour la clé privée.");
            using (var rsa = RSA.Create(3072))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(privee)));
                File.WriteAllText(privee, rsa.ExportPkcs8PrivateKeyPem());
                try { if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(privee, UnixFileMode.UserRead | UnixFileMode.UserWrite); } catch (Exception) { }
                var p = rsa.ExportParameters(false);
                EcrireCle(source, Convert.ToBase64String(p.Modulus), Convert.ToBase64String(p.Exponent));
            }
            Console.WriteLine("Clé créée : " + privee + "  (SAUVEGARDEZ-LA en lieu sûr, ne la mettez jamais dans le dépôt).");
            Console.WriteLine("Partie publique écrite dans " + source + " : recompilez le chargeur.");
            return 0;
        }

        static bool IsInRepo(string chemin)
        {
            string d = Path.GetDirectoryName(Path.GetFullPath(chemin));
            while (!string.IsNullOrEmpty(d)) { if (Directory.Exists(Path.Combine(d, ".git")) || File.Exists(Path.Combine(d, ".git"))) return true; d = Path.GetDirectoryName(d); }
            return false;
        }

        static void EcrireCle(string source, string mod, string exp)
        {
            string t = File.ReadAllText(source);
            t = Regex.Replace(t, "public const string Modulus = \"[^\"]*\";", "public const string Modulus = \"" + mod + "\";");
            t = Regex.Replace(t, "public const string Exponent = \"[^\"]*\";", "public const string Exponent = \"" + exp + "\";");
            File.WriteAllText(source, t);
        }

        static RSAParameters CleSource(string source)
        {
            string t = File.ReadAllText(source);
            Match m = Regex.Match(t, "Modulus = \"([^\"]*)\""), e = Regex.Match(t, "Exponent = \"([^\"]*)\"");
            if (!m.Success || !e.Success || m.Groups[1].Value.Length == 0) throw new Exception("Aucune clé publique dans " + source + " : lancez d'abord la commande « cle ».");
            return new RSAParameters { Modulus = Convert.FromBase64String(m.Groups[1].Value), Exponent = Convert.FromBase64String(e.Groups[1].Value) };
        }

        static int Publier(Dictionary<string, string> o)
        {
            string version = Req(o, "version"), minimum = o.ContainsKey("chargeur-minimum") ? o["chargeur-minimum"] : "1.0.0";
            if (!VersionBina.Valide(version) || !VersionBina.Valide(minimum)) throw new Exception("Numéro de version invalide (exemple : 0.5.0).");
            string entrees = Req(o, "entrees"), sortie = Req(o, "sortie"), notes = o.ContainsKey("notes") ? o["notes"] : "";
            using (var rsa = RSA.Create())
            {
                rsa.ImportFromPem(File.ReadAllText(Req(o, "privee")));
                RSAParameters pub = rsa.ExportParameters(false), integree = CleSource(Req(o, "source"));
                if (Convert.ToBase64String(pub.Modulus) != Convert.ToBase64String(integree.Modulus)) throw new Exception("La clé privée ne correspond pas à la clé publique intégrée au chargeur : une mise à jour signée ainsi serait REFUSÉE chez les utilisateurs.");

                string dossierVersion = Path.Combine(sortie, "revit", "versions", version);
                Directory.CreateDirectory(dossierVersion);
                var sb = new StringBuilder();
                sb.Append("{\n  \"schema\": 1,\n  \"version\": ").Append(Txt(version)).Append(",\n  \"chargeur_minimum\": ").Append(Txt(minimum)).Append(",\n  \"notes\": ").Append(Txt(notes)).Append(",\n  \"annees\": {");
                bool premier = true;
                var annees = new List<string>(Directory.GetDirectories(entrees)); annees.Sort();
                foreach (string dossier in annees)
                {
                    string annee = Path.GetFileName(dossier); Dossiers.Verifier(annee);
                    if (!File.Exists(Path.Combine(dossier, "Bina.Revit.Addin.dll"))) throw new Exception("Bina.Revit.Addin.dll absent de " + dossier);
                    string nom = "coeur-" + version + "-revit" + annee + ".zip", zip = Path.Combine(dossierVersion, nom);
                    if (File.Exists(zip)) File.Delete(zip);
                    Zipper(dossier, zip);
                    byte[] b = File.ReadAllBytes(zip);
                    if (!premier) sb.Append(","); premier = false;
                    sb.Append("\n    ").Append(Txt(annee)).Append(": { \"url\": ").Append(Txt("versions/" + version + "/" + nom)).Append(", \"sha256\": ").Append(Txt(Empreinte.Sha256Hex(b))).Append(", \"taille\": ").Append(b.Length).Append(" }");
                    Console.WriteLine("Revit " + annee + " : " + nom + " (" + b.Length / 1024 + " Ko)");
                }
                sb.Append("\n  }\n}\n");
                byte[] manifeste = new UTF8Encoding(false).GetBytes(sb.ToString());
                string chemin = Path.Combine(sortie, "revit", "manifeste.json");
                File.WriteAllBytes(chemin, manifeste);
                string sig = Convert.ToBase64String(rsa.SignData(manifeste, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1));
                File.WriteAllText(chemin + ".sig", sig);
                if (!Manifeste.SignatureValide(manifeste, sig, integree)) throw new Exception("Contrôle final : la signature produite ne se vérifie pas avec la clé intégrée.");
                Manifeste.Analyser(manifeste);
                Console.WriteLine("Manifeste signé écrit : " + chemin);
            }
            return 0;
        }

        static void Zipper(string dossier, string zip)
        {
            using (var fs = File.Create(zip))
            using (var za = new ZipArchive(fs, ZipArchiveMode.Create))
                foreach (string f in Directory.GetFiles(dossier, "*", SearchOption.AllDirectories))
                {
                    string rel = Path.GetRelativePath(dossier, f).Replace('\\', '/');
                    if (rel.EndsWith(".pdb") || rel.EndsWith(".deps.json")) continue;
                    za.CreateEntryFromFile(f, rel, CompressionLevel.Optimal);
                }
        }

        static string Txt(string s) { return Bina.Revit.Publication.Ecrit.Texte(s); }

        static int Verifier(Dictionary<string, string> o)
        {
            string f = Req(o, "manifeste"); byte[] m = File.ReadAllBytes(f);
            bool ok = Manifeste.SignatureValide(m, File.ReadAllText(f + ".sig"), CleSource(Req(o, "source")));
            Console.WriteLine(ok ? "Signature VALIDE." : "Signature INVALIDE.");
            if (ok) { var man = Manifeste.Analyser(m); Console.WriteLine("Version " + man.Version + ", années : " + string.Join(", ", man.Annees.Keys)); }
            return ok ? 0 : 1;
        }
    }

    static class Ecrit
    {
        public static string Texte(string s)
        {
            var sb = new StringBuilder("\"");
            foreach (char c in s ?? "") { if (c == '"' || c == '\\') sb.Append('\\').Append(c); else if (c == '\n') sb.Append("\\n"); else if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4")); else sb.Append(c); }
            return sb.Append('"').ToString();
        }
    }
}
