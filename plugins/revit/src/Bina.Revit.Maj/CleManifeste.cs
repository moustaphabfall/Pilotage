using System;
using System.Security.Cryptography;

namespace Bina.Revit.Maj
{
    /* Clé PUBLIQUE qui vérifie la signature du manifeste (RSA 3072 bits, SHA-256). La clé privée n'est jamais dans le dépôt : elle est créée par l'outil de publication (commande « cle »)
       puis ce fichier est réécrit avec la partie publique. Tant que les deux champs sont vides, les mises à jour en ligne sont REFUSÉES (jamais de mise à jour sans signature vérifiable). */
    public static class CleManifeste
    {
        public const string Modulus = "r8hY5hkgVSUQPY3ScsRvKijsiqIkeDG1BApfWSJPBMQJ6F2UEpngwP8DDlILKAPvw+CUzKEWyL8tqalKAVLaJ1/zgC/PyOkvZir4kMDv3YXFCSyd3DVCpd3p64QYqTcBKbRVk9cyfdM+MviFcanktSfgoch+NhwSd9uXuUrGo4XyrIZVf996La0BIQA2HEMh1/uuy2lSGLi/DI6mLArQtO0FGpDIiySSMdSgYarYpj1xDPRVh4UILrDyPyuxUmhr/EQmSxj59qf7Lh2Q2pSnVy+mKBGfl1mPtHWdrSshqdld7tSmKVz/vAPUCUWLuDHjD0kXpLvjqnTGR9HvVHlLzOG8PY6PyuFXPJVU0fO8OJs1GFGQMPTuNiEl14AIXywVFoQzDI3UuQ0V+Cqt60Fe+wfIGa5A7yZe3DFWqtaQxTyeCHmVk3pGg/PgINx5SYMkf4iiLAg/c43v3MMqeorm0Crg2vm/LgMbBwGn7UotC6yoKs3PntVQahbSbC8gXH+7";
        public const string Exponent = "AQAB";

        public static bool Configuree { get { return Modulus.Length > 0 && Exponent.Length > 0; } }

        public static RSAParameters Parametres()
        {
            if (!Configuree) throw new InvalidOperationException("La clé de signature n'est pas configurée dans ce chargeur.");
            return new RSAParameters { Modulus = Convert.FromBase64String(Modulus), Exponent = Convert.FromBase64String(Exponent) };
        }
    }
}
