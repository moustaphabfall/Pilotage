using System;
using System.Security.Cryptography;

namespace Bina.Revit.Maj
{
    /* Clé PUBLIQUE qui vérifie la signature du manifeste (RSA 3072 bits, SHA-256). La clé privée n'est jamais dans le dépôt : elle est créée par l'outil de publication (commande « cle »)
       puis ce fichier est réécrit avec la partie publique. Tant que les deux champs sont vides, les mises à jour en ligne sont REFUSÉES (jamais de mise à jour sans signature vérifiable). */
    public static class CleManifeste
    {
        public const string Modulus = "";
        public const string Exponent = "";

        public static bool Configuree { get { return Modulus.Length > 0 && Exponent.Length > 0; } }

        public static RSAParameters Parametres()
        {
            if (!Configuree) throw new InvalidOperationException("La clé de signature n'est pas configurée dans ce chargeur.");
            return new RSAParameters { Modulus = Convert.FromBase64String(Modulus), Exponent = Convert.FromBase64String(Exponent) };
        }
    }
}
