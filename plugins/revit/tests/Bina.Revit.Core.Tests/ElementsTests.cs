using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using Bina.Revit.Core;
using Xunit;

namespace Bina.Revit.Core.Tests
{
    public class ElementsTests
    {
        static ParametreElement P(string nom, string groupe, string portee, string genre, object v, string unite = null)
        {
            return new ParametreElement { Nom = nom, Groupe = groupe, Portee = portee, Genre = genre, Valeur = v, Unite = unite };
        }

        /* Même document que exemple/exemple-elements.json. */
        public static DocElements Exemple()
        {
            var d = new DocElements { VersionOutil = "2025", VersionPlugin = "0.2.0", DateExport = "2026-12-01T10:00:00Z", ProjetNom = "Exemple Revit", VueNom = "RDC", VueType = "plan" };
            var p1 = new ElementRevit { Uid = "exemple-0001-00a1", IdRevit = 1001, Nom = "P1", Categorie = "Poteaux porteurs", Famille = "Poteau béton rectangulaire", TypeNom = "30 x 30", Niveau = "RDC", Batiment = "Bâtiment A" };
            p1.Parametres.Add(P("Hauteur non connectée", "Contraintes", "instance", "longueur", 3.0, "m"));
            p1.Parametres.Add(P("Repère", "Données d'identification", "instance", "texte", "P1"));
            p1.Parametres.Add(P("b", "Cotes", "type", "longueur", 0.3, "m"));
            p1.Parametres.Add(P("h", "Cotes", "type", "longueur", 0.3, "m"));
            p1.Parametres.Add(P("Matériau structurel", "Matériaux et finitions", "instance", "texte", "Béton C25/30"));
            p1.Parametres.Add(P("Volume", "Cotes", "instance", "volume", 0.27, "m3"));
            p1.Parametres.Add(P("Repère", "Liste des poteaux", "nomenclature", "texte", "P1"));
            d.Elements.Add(p1);
            var p2 = new ElementRevit { Uid = "exemple-0002-00a2", IdRevit = 1002, Nom = "P2", Categorie = "Poteaux porteurs", Famille = "Poteau béton rectangulaire", TypeNom = "30 x 30", Niveau = "RDC", Batiment = "Bâtiment A" };
            p2.Parametres.Add(P("Hauteur non connectée", "Contraintes", "instance", "longueur", 3.0, "m"));
            p2.Parametres.Add(P("b", "Cotes", "type", "longueur", 0.3, "m"));
            p2.Parametres.Add(P("h", "Cotes", "type", "longueur", 0.3, "m"));
            d.Elements.Add(p2);
            var x1 = new ElementRevit { Uid = "exemple-0003-00a3", IdRevit = 1003, Nom = "Poutre béton 25 x 45", Categorie = "Ossature", Famille = "Poutre béton rectangulaire", TypeNom = "25 x 45", Niveau = "RDC", Batiment = "Bâtiment A" };
            x1.Parametres.Add(P("Longueur", "Cotes", "instance", "longueur", 5.0, "m"));
            x1.Parametres.Add(P("b", "Cotes", "type", "longueur", 0.25, "m"));
            x1.Parametres.Add(P("h", "Cotes", "type", "longueur", 0.45, "m"));
            x1.Parametres.Add(P("Fonction structurelle", "Structure", "instance", "entier", 1.0));
            x1.Parametres.Add(P("Utilisation structurelle", "Structure", "instance", "oui_non", true));
            d.Elements.Add(x1);
            var s1 = new ElementRevit { Uid = "exemple-0004-00a4", IdRevit = 1004, Nom = "Plancher béton 20", Categorie = "Planchers", Famille = "Plancher", TypeNom = "Dalle béton 20 cm", Niveau = "RDC" };
            s1.Parametres.Add(P("Épaisseur", "Construction", "type", "longueur", 0.2, "m"));
            s1.Parametres.Add(P("Surface", "Cotes", "instance", "surface", 22.4, "m2"));
            d.Elements.Add(s1);
            return d;
        }

        [Fact]
        public void ExempleElementsEstValide() { Assert.Empty(ElementsControle.Verifier(Exemple())); }

        [Fact]
        public void EcritureEgaleAuFichierExemple()
        {
            string ecrit = ElementsEcriture.Ecrire(Exemple());
            string regen = Environment.GetEnvironmentVariable("BINA_REGENERER_EXEMPLE");
            if (!string.IsNullOrEmpty(regen)) File.WriteAllText(regen, ecrit, new System.Text.UTF8Encoding(false));
            string attendu = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "exemple-elements.json"));
            using (var a = JsonDocument.Parse(ecrit)) using (var b = JsonDocument.Parse(attendu))
                Assert.Equal(JsonSerializer.Serialize(b.RootElement), JsonSerializer.Serialize(a.RootElement));
        }

        [Fact]
        public void PointDecimalMemeEnCultureFrancaise()
        {
            var ancienne = Thread.CurrentThread.CurrentCulture;
            try
            {
                Thread.CurrentThread.CurrentCulture = new CultureInfo("fr-FR");
                string t = ElementsEcriture.Ecrire(Exemple());
                Assert.Contains("\"valeur\":0.27", t);
                Assert.DoesNotContain("0,27", t);
            }
            finally { Thread.CurrentThread.CurrentCulture = ancienne; }
        }

        [Fact]
        public void PetitesValeursEnMetreGardees()
        {
            Assert.Equal("0.000125", ElementsEcriture.Nombre(0.000125));
            Assert.Equal("0", ElementsEcriture.Nombre(-0.0));
            Assert.Throws<ArgumentException>(() => ElementsEcriture.Nombre(double.NaN));
        }

        [Fact]
        public void ChampVideNEstJamaisEcrit()
        {
            var d = Exemple();
            string t = ElementsEcriture.Ecrire(d);
            using (var doc = JsonDocument.Parse(t))
            {
                var s1 = doc.RootElement.GetProperty("elements")[3];
                Assert.False(s1.TryGetProperty("batiment", out _));
                foreach (var e in doc.RootElement.GetProperty("elements").EnumerateArray())
                    foreach (var p in e.GetProperty("parametres").EnumerateArray())
                        Assert.True(p.TryGetProperty("valeur", out _));
            }
        }

        [Fact]
        public void ControleRefuseIdentifiantEnDoubleEtValeurAbsente()
        {
            var d = Exemple();
            d.Elements[1].Uid = d.Elements[0].Uid;
            d.Elements[2].Parametres.Add(P("Vide", "Cotes", "instance", "texte", null));
            var e = ElementsControle.Verifier(d);
            Assert.Contains(e, m => m.Contains("en double"));
            Assert.Contains(e, m => m.Contains("valeur absente"));
        }

        [Fact]
        public void ControleRefuseCaracteristiqueEnDouble()
        {
            var d = Exemple();
            d.Elements[0].Parametres.Add(P("b", "Cotes", "type", "longueur", 0.4, "m"));
            Assert.Contains(ElementsControle.Verifier(d), m => m.Contains("caractéristique en double"));
        }

        [Fact]
        public void MemeNomEnInstanceEtEnTypeEstPermis()
        {
            var d = Exemple();
            d.Elements[0].Parametres.Add(P("b", "Cotes", "instance", "longueur", 0.4, "m"));
            Assert.Empty(ElementsControle.Verifier(d));
        }

        [Fact]
        public void LecteurJsonLitTout()
        {
            var o = JsonLecture.Obj(JsonLecture.Lire("﻿{\"a\":[1,2.5,-3e2,true,false,null,\"x\\u00e9\\n\"],\"b\":{\"c\":\"d\"}}"));
            var a = JsonLecture.Tab(o["a"]);
            Assert.Equal(1.0, (double)a[0]); Assert.Equal(2.5, (double)a[1]); Assert.Equal(-300.0, (double)a[2]);
            Assert.Equal(true, a[3]); Assert.Equal(false, a[4]); Assert.Null(a[5]); Assert.Equal("xé\n", (string)a[6]);
            Assert.Equal("d", (string)JsonLecture.Obj(o["b"])["c"]);
        }

        [Theory]
        [InlineData("")]
        [InlineData("{")]
        [InlineData("{\"a\":}")]
        [InlineData("{\"a\":1,}")]
        [InlineData("[1 2]")]
        [InlineData("{\"a\":1} x")]
        [InlineData("\"non terminé")]
        [InlineData("{\"a\":1e999}")]
        public void LecteurJsonRefuseLeJsonInvalide(string txt) { Assert.Throws<FormatException>(() => JsonLecture.Lire(txt)); }

        [Fact]
        public void LecteurJsonRefuseUneImbricationExcessive()
        {
            string t = new string('[', 200) + new string(']', 200);
            Assert.Throws<FormatException>(() => JsonLecture.Lire(t));
        }

        /* ---------- résultats ---------- */
        public static string ResultatsJson(string lignes)
        {
            return "{\"format\":\"bina-revit-resultats\",\"version\":\"1.0\",\"source\":{\"outil\":\"Bina\"},\"date_export\":\"2026-12-01T10:00:00Z\",\"projet\":{\"nom\":\"Exemple Revit\"},\"lignes\":[" + lignes + "]}";
        }
        const string L1 = "{\"uid\":\"u1\",\"ouvrage\":\"P1\",\"parametre\":\"Bina_As_cm2\",\"valeur\":11.31,\"unite\":\"cm2\"}";
        const string L2 = "{\"uid\":\"u2\",\"ouvrage\":\"P2\",\"parametre\":\"Bina_As_cm2\",\"valeur\":9.5,\"unite\":\"cm2\"}";
        const string L3 = "{\"uid\":\"u1\",\"ouvrage\":\"P1\",\"parametre\":\"Bina_Etat\",\"valeur\":\"calculé\"}";

        [Fact]
        public void ResultatsLisibles()
        {
            var r = ResultatsLecture.Lire(ResultatsJson(L1 + "," + L2 + "," + L3));
            Assert.True(r.Ok, string.Join("|", r.Erreurs));
            Assert.Equal(3, r.Doc.Lignes.Count);
            Assert.Equal(11.31, (double)r.Doc.Lignes[0].Valeur);
            Assert.Equal("calculé", (string)r.Doc.Lignes[2].Valeur);
            Assert.Equal("cm2", r.Doc.Lignes[1].Unite);
        }

        [Fact]
        public void FichierExempleResultatsLisible()
        {
            var r = ResultatsLecture.Lire(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "exemple-resultats.json")));
            Assert.True(r.Ok, string.Join("|", r.Erreurs));
            Assert.True(r.Doc.Lignes.Count >= 3);
        }

        [Theory]
        [InlineData("{\"format\":\"autre\",\"version\":\"1.0\",\"lignes\":[]}", "pas un fichier de résultats")]
        [InlineData("{\"format\":\"bina-revit-resultats\",\"lignes\":[]}", "version")]
        [InlineData("{\"format\":\"bina-revit-resultats\",\"version\":\"2.0\",\"lignes\":[]}", "non prise en charge")]
        [InlineData("{\"format\":\"bina-revit-resultats\",\"version\":\"1.0\"}", "lignes")]
        [InlineData("{\"format\":\"bina-revit-resultats\",\"version\":\"1.0\",\"lignes\":[]}", "aucun résultat")]
        [InlineData("pas du json", "JSON")]
        public void ResultatsRefusesAvecMessageClair(string txt, string attendu)
        {
            var r = ResultatsLecture.Lire(txt);
            Assert.False(r.Ok);
            Assert.Contains(r.Erreurs, m => m.Contains(attendu));
        }

        [Theory]
        [InlineData("Largeur")]
        [InlineData("bina_x")]
        [InlineData("Bina_")]
        [InlineData("Bina_é")]
        [InlineData("Bina_a b")]
        public void NomDeParametreNonReserveRefuse(string nom)
        {
            string l = "{\"uid\":\"u1\",\"parametre\":\"" + nom + "\",\"valeur\":1}";
            var r = ResultatsLecture.Lire(ResultatsJson(l));
            Assert.False(r.Ok);
            Assert.Contains(r.Erreurs, m => m.Contains("Bina_"));
        }

        [Fact]
        public void ValeurNonNumeriqueNiTexteRefusee()
        {
            Assert.False(ResultatsLecture.Lire(ResultatsJson("{\"uid\":\"u1\",\"parametre\":\"Bina_X\",\"valeur\":true}")).Ok);
            Assert.False(ResultatsLecture.Lire(ResultatsJson("{\"uid\":\"u1\",\"parametre\":\"Bina_X\",\"valeur\":null}")).Ok);
            Assert.False(ResultatsLecture.Lire(ResultatsJson("{\"uid\":\"u1\",\"parametre\":\"Bina_X\",\"valeur\":\"\"}")).Ok);
            Assert.False(ResultatsLecture.Lire(ResultatsJson("{\"uid\":\"\",\"parametre\":\"Bina_X\",\"valeur\":1}")).Ok);
        }

        [Fact]
        public void DoublonUidEtParametreRefuse()
        {
            var r = ResultatsLecture.Lire(ResultatsJson(L1 + "," + L1));
            Assert.False(r.Ok);
            Assert.Contains(r.Erreurs, m => m.Contains("deux fois"));
        }

        [Fact]
        public void VersionMineureRecenteEstUnAvertissement()
        {
            var r = ResultatsLecture.Lire(ResultatsJson(L1).Replace("\"1.0\"", "\"1.4\""));
            Assert.True(r.Ok);
            Assert.Contains(r.Avertissements, m => m.Contains("1.4"));
        }

        /* ---------- plan d'application ---------- */
        static Func<string, CibleElement> Modele()
        {
            return uid =>
            {
                if (uid == "u1") return new CibleElement { Etiquette = "Poteaux · P1 [1001]", Categorie = "Poteaux porteurs" };
                if (uid == "u2") return new CibleElement { Etiquette = "Poteaux · P2 [1002]", Categorie = "Poteaux porteurs", Verrouille = true, RaisonVerrou = "verrouillé par un autre utilisateur" };
                return null;
            };
        }

        [Fact]
        public void PlanListeEcrituresEtProblemes()
        {
            var r = ResultatsLecture.Lire(ResultatsJson(L1 + "," + L2 + "," + L3 + ",{\"uid\":\"u3\",\"ouvrage\":\"X\",\"parametre\":\"Bina_As_cm2\",\"valeur\":1}"));
            var plan = ApplicationResultats.Construire(r.Doc, Modele());
            Assert.Equal(2, plan.Ecritures.Count);
            Assert.Equal(1, plan.NbElements);
            Assert.Equal(2, plan.Problemes.Count);
            Assert.Contains(plan.Problemes, p => p.Uid == "u2" && p.Raison.Contains("verrouillé"));
            Assert.Contains(plan.Problemes, p => p.Uid == "u3" && p.Raison.Contains("introuvable"));
            Assert.True(plan.Parametres["Bina_As_cm2"].Nombre);
            Assert.False(plan.Parametres["Bina_Etat"].Nombre);
            Assert.Contains("Poteaux porteurs", plan.Parametres["Bina_As_cm2"].Categories);
        }

        [Fact]
        public void TexteDeConfirmationDitCeQuiEstEcritEtCeQuiNeLEstPas()
        {
            var r = ResultatsLecture.Lire(ResultatsJson(L1 + "," + L2 + "," + L3));
            string t = ApplicationResultats.Construire(r.Doc, Modele()).Texte();
            Assert.Contains("Voici ce qui sera écrit", t);
            Assert.Contains("Aucun paramètre d'origine de Revit n'est modifié", t);
            Assert.Contains("Ctrl+Z", t);
            Assert.Contains("Bina_As_cm2 = 11.31 cm2", t);
            Assert.Contains("Bina_Etat = calculé", t);
            Assert.Contains("Ne sera PAS écrit (1)", t);
        }

        [Fact]
        public void ParametreMelangeantNombreEtTexteNEstPasEcrit()
        {
            string l = L1 + ",{\"uid\":\"u2\",\"parametre\":\"Bina_As_cm2\",\"valeur\":\"texte\"}";
            var r = ResultatsLecture.Lire(ResultatsJson(l));
            var plan = ApplicationResultats.Construire(r.Doc, uid => new CibleElement { Etiquette = uid, Categorie = "C" });
            Assert.Empty(plan.Ecritures);
            Assert.Equal(2, plan.Problemes.Count);
        }
    }
}
