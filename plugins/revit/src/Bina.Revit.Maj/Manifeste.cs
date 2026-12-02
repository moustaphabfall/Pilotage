using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using Bina.Revit.Core;

namespace Bina.Revit.Maj
{
    public class ManifesteInvalide : Exception { public ManifesteInvalide(string m) : base(m) { } }

    public class EntreeAnnee
    {
        public string Annee, Url, Sha256;
        public long Taille;
    }

    /* Manifeste : un fichier JSON signé à part (manifeste.json + manifeste.json.sig, signature RSA-SHA256 sur les octets exacts du fichier).
       { "schema":1, "version":"0.5.0", "chargeur_minimum":"1.0.0", "notes":"…", "annees": { "2025": { "url":"versions/0.5.0/coeur-0.5.0-revit2025.zip", "sha256":"…", "taille":123 } } } */
    public class Manifeste
    {
        public int Schema;
        public string Version, ChargeurMinimum = "1.0", Notes = "";
        public Dictionary<string, EntreeAnnee> Annees = new Dictionary<string, EntreeAnnee>();

        public static bool SignatureValide(byte[] contenu, string signatureBase64, RSAParameters cle)
        {
            try
            {
                if (cle.Modulus == null || cle.Modulus.Length < 256) return false; /* moins de 2048 bits : refusé */
                byte[] sig = Convert.FromBase64String((signatureBase64 ?? "").Trim());
                using (RSA rsa = RSA.Create())
                {
                    rsa.ImportParameters(cle);
                    return rsa.VerifyData(contenu, sig, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
                }
            }
            catch (Exception) { return false; }
        }

        public static Manifeste Analyser(byte[] contenu)
        {
            object racine;
            try { racine = JsonLecture.Lire(new UTF8Encoding(false).GetString(contenu)); }
            catch (Exception ex) { throw new ManifesteInvalide("Manifeste illisible : " + ex.Message); }
            var o = JsonLecture.Obj(racine);
            if (o == null) throw new ManifesteInvalide("Manifeste : objet attendu.");
            var m = new Manifeste();
            object s = JsonLecture.Champ(o, "schema");
            m.Schema = s is double ? (int)(double)s : 0;
            if (m.Schema != 1) throw new ManifesteInvalide("Manifeste : format (schema " + m.Schema + ") non reconnu par ce chargeur.");
            m.Version = JsonLecture.Txt(JsonLecture.Champ(o, "version"));
            if (!VersionBina.Valide(m.Version)) throw new ManifesteInvalide("Manifeste : numéro de version invalide.");
            string cm = JsonLecture.Txt(JsonLecture.Champ(o, "chargeur_minimum"));
            if (cm != null) { if (!VersionBina.Valide(cm)) throw new ManifesteInvalide("Manifeste : version minimale du chargeur invalide."); m.ChargeurMinimum = cm; }
            m.Notes = JsonLecture.Txt(JsonLecture.Champ(o, "notes")) ?? "";
            var an = JsonLecture.Obj(JsonLecture.Champ(o, "annees"));
            if (an == null) throw new ManifesteInvalide("Manifeste : liste des années absente.");
            foreach (var kv in an)
            {
                try { Dossiers.Verifier(kv.Key); } catch (ArgumentException) { throw new ManifesteInvalide("Manifeste : année « " + kv.Key + " » invalide."); }
                var e = JsonLecture.Obj(kv.Value);
                string url = JsonLecture.Txt(JsonLecture.Champ(e, "url")), sha = JsonLecture.Txt(JsonLecture.Champ(e, "sha256"));
                if (string.IsNullOrEmpty(url)) throw new ManifesteInvalide("Manifeste : adresse manquante pour " + kv.Key + ".");
                if (!Empreinte.EstHex64(sha)) throw new ManifesteInvalide("Manifeste : empreinte SHA-256 invalide pour " + kv.Key + ".");
                object t = JsonLecture.Champ(e, "taille");
                m.Annees[kv.Key] = new EntreeAnnee { Annee = kv.Key, Url = url, Sha256 = sha.ToLowerInvariant(), Taille = t is double ? (long)(double)t : 0 };
            }
            return m;
        }
    }

    public static class Empreinte
    {
        public static string Sha256Hex(byte[] donnees)
        {
            using (var h = SHA256.Create()) return Hex(h.ComputeHash(donnees));
        }

        static string Hex(byte[] b) { var sb = new StringBuilder(); foreach (byte x in b) sb.Append(x.ToString("x2")); return sb.ToString(); }

        public static bool EstHex64(string s)
        {
            if (s == null || s.Length != 64) return false;
            foreach (char c in s) if (!Uri.IsHexDigit(c)) return false;
            return true;
        }

        public static bool Egales(string a, string b) { return string.Equals(a, b, StringComparison.OrdinalIgnoreCase); }
    }
}
