using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using Bina.Revit.Maj;
using Xunit;

namespace Bina.Revit.Maj.Tests
{
    public class ManifesteTests
    {
        static byte[] B(string s) { return new UTF8Encoding(false).GetBytes(s); }
        const string Sha = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
        static string Json(string version = "0.5.0", string annee = "2025", string sha = Sha, string schema = "1", string extra = "")
        {
            return "{\"schema\":" + schema + ",\"version\":\"" + version + "\"," + extra + "\"annees\":{\"" + annee + "\":{\"url\":\"v/x.zip\",\"sha256\":\"" + sha + "\",\"taille\":10}}}";
        }

        [Fact] public void ManifesteValideEstLu()
        {
            Manifeste m = Manifeste.Analyser(B(Json(extra: "\"chargeur_minimum\":\"1.2.0\",")));
            Assert.Equal("0.5.0", m.Version); Assert.Equal("1.2.0", m.ChargeurMinimum);
            Assert.Equal("v/x.zip", m.Annees["2025"].Url); Assert.Equal(Sha, m.Annees["2025"].Sha256);
        }

        [Fact] public void NouvelleAnneeAjouteeParLeManifeste()
        {
            string j = "{\"schema\":1,\"version\":\"0.6.0\",\"annees\":{\"2025\":{\"url\":\"a.zip\",\"sha256\":\"" + Sha + "\"},\"2027\":{\"url\":\"b.zip\",\"sha256\":\"" + Sha + "\"}}}";
            Manifeste m = Manifeste.Analyser(B(j));
            Assert.True(m.Annees.ContainsKey("2027"));
        }

        [Theory]
        [InlineData("../../x")] [InlineData("1")] [InlineData("a.b")] [InlineData("1.2.3.4.5")] [InlineData("1..2")] [InlineData("")]
        public void VersionInvalideRefusee(string v) { Assert.Throws<ManifesteInvalide>(() => Manifeste.Analyser(B(Json(version: v)))); }

        [Fact] public void AnneeInvalideRefusee() { Assert.Throws<ManifesteInvalide>(() => Manifeste.Analyser(B(Json(annee: "..\\x")))); }
        [Fact] public void EmpreinteInvalideRefusee() { Assert.Throws<ManifesteInvalide>(() => Manifeste.Analyser(B(Json(sha: "abc")))); }
        [Fact] public void SchemaInconnuRefuse() { Assert.Throws<ManifesteInvalide>(() => Manifeste.Analyser(B(Json(schema: "2")))); }
        [Fact] public void JsonCasseRefuse() { Assert.Throws<ManifesteInvalide>(() => Manifeste.Analyser(B("{pas du json"))); }
        [Fact] public void ListeAnneesAbsenteRefusee() { Assert.Throws<ManifesteInvalide>(() => Manifeste.Analyser(B("{\"schema\":1,\"version\":\"1.0\"}"))); }

        [Fact] public void SignatureBonneMauvaiseEtAltereeEtCleCourte()
        {
            using (var rsa = RSA.Create(2048))
            {
                byte[] c = B(Json()); var pub = rsa.ExportParameters(false);
                string sig = Convert.ToBase64String(rsa.SignData(c, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1));
                Assert.True(Manifeste.SignatureValide(c, sig, pub));
                c[3] ^= 1; Assert.False(Manifeste.SignatureValide(c, sig, pub));
                Assert.False(Manifeste.SignatureValide(B(Json()), "n'importe quoi", pub));
                using (var autre = RSA.Create(2048)) Assert.False(Manifeste.SignatureValide(B(Json()), sig, autre.ExportParameters(false)));
            }
            using (var courte = RSA.Create(1024))
            {
                byte[] c = B(Json()); string sig = Convert.ToBase64String(courte.SignData(c, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1));
                Assert.False(Manifeste.SignatureValide(c, sig, courte.ExportParameters(false)));
            }
        }

        [Fact] public void EmpreinteSha256ConnueEtComparaison()
        {
            Assert.Equal("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", Empreinte.Sha256Hex(B("abc")));
            Assert.True(Empreinte.Egales("ABC", "abc")); Assert.False(Empreinte.Egales("abc", "abd"));
            Assert.True(Empreinte.EstHex64(Sha)); Assert.False(Empreinte.EstHex64(Sha + "0")); Assert.False(Empreinte.EstHex64(null));
        }

        [Fact] public void SansCleConfigureeLesMisesAJourSontRefusees()
        {
            if (CleManifeste.Configuree) return; /* le chargeur de production a une clé : ce cas ne se présente qu'avec le dépôt non configuré */
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); s.Publier("0.5.0", new[] { "2025" });
                var r = s.Reglages(); r.Cle = null;
                var res = new MiseAJour(d, r, new Journal(d.Journal), new HttpRecuperateur(new Politique(r.ManifesteUrl, true)), "1.0.0").Controler("2025");
                Assert.Equal(IssueMaj.Refusee, res.Issue); Assert.False(d.EstInstallee("0.5.0", "2025")); Assert.Empty(s.Compteur);
            }
        }
    }

    public class VersionEtOrigineTests
    {
        [Theory]
        [InlineData("0.9.0", "0.10.0", -1)] [InlineData("1.0", "1.0.0", 0)] [InlineData("2.0.1", "2.0.0", 1)] [InlineData("1.2.3.4", "1.2.3", 1)]
        public void ComparaisonNumerique(string a, string b, int attendu) { Assert.Equal(attendu, VersionBina.Comparer(a, b)); }

        [Fact] public void VersionNePeutPasEtreUnChemin()
        {
            Assert.False(VersionBina.Valide("..")); Assert.False(VersionBina.Valide("1.0/../x")); Assert.False(VersionBina.Valide("1.0\\x")); Assert.True(VersionBina.Valide("0.5.0"));
            Assert.Throws<ArgumentException>(() => new Dossiers("r", "o").Coeur("../x", "2025"));
            Assert.Throws<ArgumentException>(() => new Dossiers("r", "o").Coeur("1.0", "..\\2025"));
        }

        [Fact] public void OrigineEpingleeHttpsSeulement()
        {
            Assert.Throws<ArgumentException>(() => new Politique("http://example.org/revit/manifeste.json", false));
            Assert.Throws<ArgumentException>(() => new Politique("http://example.org/revit/manifeste.json", true));
            var p = new Politique("https://been11.com/revit/manifeste.json", false);
            Assert.Equal("https://been11.com/revit/versions/1/x.zip", p.Resoudre("versions/1/x.zip").ToString());
            Assert.Throws<ReseauException>(() => p.Resoudre("https://autre.example/x.zip"));
            Assert.Throws<ReseauException>(() => p.Resoudre("http://been11.com/x.zip"));
            Assert.Throws<ReseauException>(() => p.Resoudre("https://been11.com:8443/x.zip"));
            Assert.Throws<ReseauException>(() => p.Resoudre("https://user:pw@been11.com/x.zip"));
            Assert.Throws<ReseauException>(() => p.Resoudre("//autre.example/x.zip"));
        }

        [Fact] public void HttpLocalSeulementEnTest()
        {
            var p = new Politique("http://127.0.0.1:5000/m.json", true);
            Assert.Equal("http://127.0.0.1:5000/a.zip", p.Resoudre("a.zip").ToString());
            Assert.Throws<ReseauException>(() => p.Resoudre("http://127.0.0.1:5001/a.zip"));
        }
    }

    public class ExtractionTests
    {
        static string Tmp() { return Path.Combine(Path.GetTempPath(), "bina-ex-" + Guid.NewGuid().ToString("N")); }

        [Fact] public void ExtractionNormale()
        {
            string d = Tmp();
            try
            {
                MiseAJour.Extraire(Serveur.Zip(new Dictionary<string, string> { { "Bina.Revit.Addin.dll", "x" }, { "runtimes/win-x64/native/WebView2Loader.dll", "y" } }), d);
                Assert.True(File.Exists(Path.Combine(d, "Bina.Revit.Addin.dll"))); Assert.True(File.Exists(Path.Combine(d, "runtimes", "win-x64", "native", "WebView2Loader.dll")));
            }
            finally { try { Directory.Delete(d, true); } catch (Exception) { } }
        }

        [Theory]
        [InlineData("../evil.dll")] [InlineData("a/../../evil.dll")] [InlineData("..\\evil.dll")] [InlineData("/abs.dll")] [InlineData("C:/x.dll")] [InlineData("installe.exe")] [InlineData("a.ps1")]
        public void CheminsEtTypesDangereuxRefuses(string nom)
        {
            string d = Tmp();
            try { Assert.Throws<ManifesteInvalide>(() => MiseAJour.Extraire(Serveur.Zip(new Dictionary<string, string> { { nom, "x" } }), d)); Assert.False(File.Exists(Path.Combine(Path.GetDirectoryName(d), "evil.dll"))); }
            finally { try { Directory.Delete(d, true); } catch (Exception) { } }
        }
    }
}
