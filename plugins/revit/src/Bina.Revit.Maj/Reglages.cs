using System;
using System.IO;
using System.Security.Cryptography;
using Bina.Revit.Core;

namespace Bina.Revit.Maj
{
    /* Réglages de la mise à jour. Les valeurs par défaut sont celles de la production ; les tests en fabriquent d'autres. */
    public class Reglages
    {
        public const string VersionChargeur = "1.0.0";
        /* Adresse épinglée : le manifeste ET tous les fichiers qu'il cite doivent venir de cette origine (HTTPS). À fixer avant la première publication. */
        public const string ManifesteParDefaut = "https://been11.com/revit/manifeste.json";

        public string ManifesteUrl = ManifesteParDefaut;
        public RSAParameters? Cle;
        public bool AutoriserHttpLocal;
        public int DelaiManifesteSec = 8;
        public int DelaiPaquetSec = 90;
        public long TailleMaxManifeste = 256 * 1024;
        public long TailleMaxPaquet = 150L * 1024 * 1024;

        public bool CleDisponible { get { return Cle.HasValue || CleManifeste.Configuree; } }
        public RSAParameters CleVerif { get { return Cle ?? CleManifeste.Parametres(); } }
        public string SignatureUrl { get { return ManifesteUrl + ".sig"; } }

        /* Mises à jour automatiques actives ? Désactivées par {"actif": false} dans %AppData%\Bina\maj.json, ou par la variable BINA_MAJ_AUTO=0. */
        public static bool AutomatiqueActive(Dossiers d)
        {
            if (Environment.GetEnvironmentVariable("BINA_MAJ_AUTO") == "0") return false;
            try
            {
                if (!File.Exists(d.FichierReglages)) return true;
                var o = JsonLecture.Obj(JsonLecture.Lire(File.ReadAllText(d.FichierReglages)));
                object v = JsonLecture.Champ(o, "actif");
                return !(v is bool) || (bool)v;
            }
            catch (Exception) { return true; }
        }

        public static void FixerAutomatique(Dossiers d, bool actif)
        {
            Directory.CreateDirectory(d.Racine);
            File.WriteAllText(d.FichierReglages, "{\n  \"actif\": " + (actif ? "true" : "false") + "\n}\n");
        }
    }
}
