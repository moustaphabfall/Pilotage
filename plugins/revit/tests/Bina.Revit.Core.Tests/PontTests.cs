using System.Linq;
using System.Collections.Generic;
using System.Text.Json;
using Bina.Revit.Core;
using Xunit;

namespace Bina.Revit.Core.Tests
{
    public class PontTests
    {
        [Fact]
        public void RequeteVuesListeLue()
        {
            var r = PontMessages.Lire("{\"id\":7,\"type\":\"vues.liste\"}");
            Assert.True(r.Ok); Assert.Equal(7, r.Requete.Id); Assert.Equal("vues.liste", r.Requete.Type);
        }

        [Fact]
        public void RequeteElementsLitLesVues()
        {
            var r = PontMessages.Lire("{\"id\":8,\"type\":\"elements.lire\",\"vues\":[\"a\",\"b\"]}");
            Assert.True(r.Ok); Assert.Equal(new[] { "a", "b" }, r.Requete.VueIds.ToArray());
        }

        [Theory]
        [InlineData("{\"id\":8,\"type\":\"elements.lire\"}", "Aucune vue")]
        [InlineData("{\"id\":8,\"type\":\"elements.lire\",\"vues\":[]}", "Aucune vue")]
        [InlineData("{\"id\":8,\"type\":\"elements.lire\",\"vues\":[1]}", "invalide")]
        [InlineData("{\"id\":8,\"type\":\"resultats.appliquer\"}", "absent")]
        [InlineData("{\"id\":8,\"type\":\"supprimer.tout\"}", "inconnu")]
        [InlineData("{\"type\":\"vues.liste\"}", "Identifiant")]
        [InlineData("{\"id\":-1,\"type\":\"vues.liste\"}", "Identifiant")]
        [InlineData("{\"id\":1.5,\"type\":\"vues.liste\"}", "Identifiant")]
        [InlineData("[1]", "objet")]
        [InlineData("pas du json", "JSON")]
        public void RequetesInvalidesRefuseesAvecMessage(string txt, string attendu)
        {
            var r = PontMessages.Lire(txt);
            Assert.False(r.Ok); Assert.Contains(attendu, r.Erreur);
        }

        [Fact]
        public void TropDeVuesRefuse()
        {
            var l = new List<string>(); for (int i = 0; i < ContratPont.MaxVues + 1; i++) l.Add("\"v" + i + "\"");
            var r = PontMessages.Lire("{\"id\":1,\"type\":\"elements.lire\",\"vues\":[" + string.Join(",", l) + "]}");
            Assert.False(r.Ok); Assert.Contains("Trop de vues", r.Erreur);
        }

        [Fact]
        public void RequeteApplicationGardeLeDocumentTelQuel()
        {
            string doc = ElementsTests.ResultatsJson("{\"uid\":\"u1\",\"parametre\":\"Bina_X\",\"valeur\":1}");
            string msg = "{\"id\":3,\"type\":\"resultats.appliquer\",\"document\":" + JsonEcriture.Texte(doc) + "}";
            var r = PontMessages.Lire(msg);
            Assert.True(r.Ok); Assert.Equal(doc, r.Requete.Document);
            Assert.True(ResultatsLecture.Lire(r.Requete.Document).Ok);
        }

        [Fact]
        public void ReponsesSontDuJsonValide()
        {
            using (var d = JsonDocument.Parse(PontMessages.Ok(5, "{\"a\":1}"))) { Assert.True(d.RootElement.GetProperty("ok").GetBoolean()); Assert.Equal(5, d.RootElement.GetProperty("id").GetInt32()); Assert.Equal(1, d.RootElement.GetProperty("data").GetProperty("a").GetInt32()); }
            using (var d = JsonDocument.Parse(PontMessages.Erreur(6, "Vue \"x\" introuvable\n"))) { Assert.False(d.RootElement.GetProperty("ok").GetBoolean()); Assert.Contains("introuvable", d.RootElement.GetProperty("erreur").GetString()); }
            using (var d = JsonDocument.Parse(PontMessages.Ok(1, null))) Assert.Equal(JsonValueKind.Null, d.RootElement.GetProperty("data").ValueKind);
        }

        [Fact]
        public void ElementsEcritsSontRenvoyesTelsQuels()
        {
            string el = ElementsEcriture.Ecrire(ElementsTests.Exemple());
            using (var d = JsonDocument.Parse(PontMessages.Ok(2, el)))
                Assert.Equal("bina-revit-elements", d.RootElement.GetProperty("data").GetProperty("format").GetString());
        }

        [Fact]
        public void VuesEtInfoEtRapport()
        {
            var vues = new List<VueInfo> { new VueInfo { Id = "u1", Nom = "Niveau 1", Type = "plan", Niveau = "N1", Ouverte = true, Active = true }, new VueInfo { Id = "u2", Nom = "3D \"x\"", Type = "3d" } };
            using (var d = JsonDocument.Parse(PontMessages.Vues(vues)))
            {
                var a = d.RootElement.GetProperty("vues");
                Assert.Equal(2, a.GetArrayLength()); Assert.True(a[0].GetProperty("active").GetBoolean()); Assert.False(a[1].GetProperty("ouverte").GetBoolean()); Assert.False(a[1].TryGetProperty("niveau", out _));
            }
            using (var d = JsonDocument.Parse(PontMessages.InfoHote("2025", "0.3.0", "Maquette"))) { Assert.Equal("revit", d.RootElement.GetProperty("hote").GetString()); Assert.Equal("1.0", d.RootElement.GetProperty("protocole").GetString()); }
            using (var d = JsonDocument.Parse(PontMessages.RapportApplication(false, 4, 2, new[] { "a", "b\"c" }))) { Assert.Equal(4, d.RootElement.GetProperty("ecrits").GetInt32()); Assert.Equal(2, d.RootElement.GetProperty("problemes").GetArrayLength()); }
        }

        [Fact]
        public void ConfigurationUrlSure()
        {
            Assert.Equal("https://been11.com/", ConfigPlugin.LireUrl(null));
            Assert.Equal("https://exemple.org/app/", ConfigPlugin.LireUrl("{\"url\":\"https://exemple.org/app/\"}"));
            Assert.Equal("http://localhost:8080/", ConfigPlugin.LireUrl("{\"url\":\"http://localhost:8080/\"}"));
            Assert.Equal(ConfigPlugin.UrlParDefaut, ConfigPlugin.LireUrl("{\"url\":\"http://exemple.org/\"}"));
            Assert.Equal(ConfigPlugin.UrlParDefaut, ConfigPlugin.LireUrl("{\"url\":\"file:///c:/x\"}"));
            Assert.Equal(ConfigPlugin.UrlParDefaut, ConfigPlugin.LireUrl("pas du json"));
        }

        [Fact]
        public void SeuleLOrigineConfigureeEstEcoutee()
        {
            string o = ConfigPlugin.Origine("https://been11.com/app/index.html");
            Assert.Equal("https://been11.com", o);
            Assert.True(ConfigPlugin.MemeOrigine("https://been11.com/autre", o));
            Assert.False(ConfigPlugin.MemeOrigine("https://been11.com.evil.org/", o));
            Assert.False(ConfigPlugin.MemeOrigine("http://been11.com/", o));
            Assert.False(ConfigPlugin.MemeOrigine("", o));
        }
    }
}
namespace Bina.Revit.Core.Tests
{
    public class OriginesTests
    {
        [Fact]
        public void OriginesParDefautEtConfigurees()
        {
            var d = ConfigPlugin.LireOrigines(null);
            Assert.Contains("https://been11.com", d); Assert.Contains("https://www.been11.com", d);
            var c = ConfigPlugin.LireOrigines("{\"url\":\"https://exemple.org/app/\",\"origines\":[\"https://autre.org\",\"http://evil.org\",\"http://localhost:8080\",3]}");
            Assert.Contains("https://exemple.org", c); Assert.Contains("https://autre.org", c); Assert.Contains("http://localhost:8080", c); Assert.DoesNotContain("http://evil.org", c);
            Assert.Equal(c.Count, c.Distinct().Count());
            Assert.Equal(d.Count, ConfigPlugin.LireOrigines("pas du json").Count);
        }
    }
}
