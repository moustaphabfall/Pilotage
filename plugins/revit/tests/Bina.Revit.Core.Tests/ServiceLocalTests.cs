using System;
using System.Linq;
using System.Net.Http;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Bina.Revit.Core;
using Xunit;

namespace Bina.Revit.Core.Tests
{
    public class ServiceLocalTests : IDisposable
    {
        const string Orig = "https://been11.com";
        readonly ServiceLocal s; readonly HttpClient c = new HttpClient(); readonly string baseUrl;
        public static int Compteur;

        public ServiceLocalTests()
        {
            s = new ServiceLocal(async q =>
            {
                await Task.Yield();
                if (q.Type == ContratPont.VuesListe) return PontMessages.Ok(q.Id, PontMessages.Vues(new[] { new VueInfo { Id = "v1", Nom = "Niveau 1", Type = "plan", Ouverte = true, Active = true } }));
                if (q.Type == ContratPont.ElementsLire) return PontMessages.Ok(q.Id, ElementsEcriture.Ecrire(ElementsTests.Exemple()));
                if (q.Type == "boom") throw new Exception("x");
                return PontMessages.Erreur(q.Id, "non géré");
            }, new[] { Orig }, "jeton-de-test") { VersionPlugin = "0.4.0", VersionOutil = "2025", Document = "Maquette" };
            s.Demarrer(ContratPasserelle.PortMin + 10, ContratPasserelle.PortMax);
            baseUrl = "http://127.0.0.1:" + s.Port;
        }

        public void Dispose() { s.Dispose(); c.Dispose(); }

        HttpRequestMessage Req(string methode, string chemin, string origine = Orig, string jeton = null, string corps = null)
        {
            var r = new HttpRequestMessage(new HttpMethod(methode), baseUrl + chemin);
            if (origine != null) r.Headers.TryAddWithoutValidation("Origin", origine);
            if (jeton != null) r.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
            if (corps != null) r.Content = new StringContent(corps, Encoding.UTF8, "application/json");
            return r;
        }

        [Fact]
        public async Task PingDonneLHoteEtLeJetonALOrigineAutorisee()
        {
            var rep = await c.SendAsync(Req("GET", "/ping"));
            Assert.Equal(200, (int)rep.StatusCode);
            Assert.Equal(Orig, rep.Headers.GetValues("Access-Control-Allow-Origin").Single());
            using (var d = JsonDocument.Parse(await rep.Content.ReadAsStringAsync()))
            {
                Assert.True(d.RootElement.GetProperty("bina").GetBoolean()); Assert.Equal("revit", d.RootElement.GetProperty("hote").GetString());
                Assert.Equal("jeton-de-test", d.RootElement.GetProperty("jeton").GetString()); Assert.Equal(s.Port, d.RootElement.GetProperty("port").GetInt32());
                Assert.Equal("1.0", d.RootElement.GetProperty("passerelle").GetString()); Assert.Equal("Maquette", d.RootElement.GetProperty("document").GetString());
            }
        }

        [Fact]
        public async Task PingSansOrigineNeDonneAucunJeton()
        {
            var rep = await c.SendAsync(Req("GET", "/ping", null));
            Assert.Equal(200, (int)rep.StatusCode);
            string t = await rep.Content.ReadAsStringAsync();
            Assert.DoesNotContain("jeton-de-test", t); Assert.Contains("Passerelle Bina active", t);
            Assert.False(rep.Headers.Contains("Access-Control-Allow-Origin"));
        }

        [Theory]
        [InlineData("https://evil.example")]
        [InlineData("http://been11.com")]
        [InlineData("https://been11.com.evil.example")]
        [InlineData("null")]
        public async Task MauvaiseOrigineRefusee(string origine)
        {
            var rep = await c.SendAsync(Req("GET", "/ping", origine));
            Assert.Equal(403, (int)rep.StatusCode); Assert.False(rep.Headers.Contains("Access-Control-Allow-Origin"));
            Assert.DoesNotContain("jeton-de-test", await rep.Content.ReadAsStringAsync());
            var post = await c.SendAsync(Req("POST", "/pont", origine, "jeton-de-test", "{\"id\":1,\"type\":\"vues.liste\"}"));
            Assert.Equal(403, (int)post.StatusCode);
            var opt = await c.SendAsync(Req("OPTIONS", "/pont", origine));
            Assert.Equal(403, (int)opt.StatusCode);
        }

        [Fact]
        public async Task PreflightAutoriseLeReseauPrive()
        {
            var r = Req("OPTIONS", "/pont"); r.Headers.TryAddWithoutValidation("Access-Control-Request-Method", "POST"); r.Headers.TryAddWithoutValidation("Access-Control-Request-Private-Network", "true");
            var rep = await c.SendAsync(r);
            Assert.Equal(204, (int)rep.StatusCode);
            Assert.Equal("true", rep.Headers.GetValues("Access-Control-Allow-Private-Network").Single());
            Assert.Contains("Authorization", rep.Headers.GetValues("Access-Control-Allow-Headers").Single());
            Assert.Equal(Orig, rep.Headers.GetValues("Access-Control-Allow-Origin").Single());
        }

        [Theory]
        [InlineData(null)]
        [InlineData("mauvais")]
        [InlineData("jeton-de-tes")]
        public async Task JetonFauxOuAbsentRefuse(string jeton)
        {
            var rep = await c.SendAsync(Req("POST", "/pont", Orig, jeton, "{\"id\":1,\"type\":\"vues.liste\"}"));
            Assert.Equal(401, (int)rep.StatusCode); Assert.Contains("jeton_invalide", await rep.Content.ReadAsStringAsync());
        }

        [Fact]
        public async Task VuesEtElementsParLaPasserelle()
        {
            var rep = await c.SendAsync(Req("POST", "/pont", Orig, "jeton-de-test", "{\"id\":5,\"type\":\"vues.liste\"}"));
            Assert.Equal(200, (int)rep.StatusCode);
            using (var d = JsonDocument.Parse(await rep.Content.ReadAsStringAsync())) { Assert.Equal(5, d.RootElement.GetProperty("id").GetInt32()); Assert.Equal("v1", d.RootElement.GetProperty("data").GetProperty("vues")[0].GetProperty("id").GetString()); }
            var el = await c.SendAsync(Req("POST", "/pont", Orig, "jeton-de-test", "{\"id\":6,\"type\":\"elements.lire\",\"vues\":[\"v1\"]}"));
            using (var d = JsonDocument.Parse(await el.Content.ReadAsStringAsync())) Assert.Equal("bina-revit-elements", d.RootElement.GetProperty("data").GetProperty("format").GetString());
            Assert.Equal("elements.lire", s.DerniereDemande); Assert.Equal(2, s.NbDemandes); Assert.NotNull(s.DerniereDemandeUtc);
        }

        [Fact]
        public async Task MessageInvalideEtErreurDuLogiciel()
        {
            var a = await c.SendAsync(Req("POST", "/pont", Orig, "jeton-de-test", "{\"id\":1,\"type\":\"supprimer.tout\"}"));
            Assert.Equal(400, (int)a.StatusCode); Assert.Contains("inconnu", await a.Content.ReadAsStringAsync());
            var b = await c.SendAsync(Req("POST", "/pont", Orig, "jeton-de-test", "pas du json"));
            Assert.Equal(400, (int)b.StatusCode);
        }

        [Fact]
        public async Task NomDHoteTiersRefuse()
        {
            using (var cl = new TcpClient("127.0.0.1", s.Port))
            {
                var f = cl.GetStream(); byte[] q = Encoding.ASCII.GetBytes("GET /ping HTTP/1.1\r\nHost: evil.example\r\nOrigin: " + Orig + "\r\n\r\n");
                await f.WriteAsync(q, 0, q.Length);
                var buf = new byte[4096]; int n = await f.ReadAsync(buf, 0, buf.Length);
                Assert.StartsWith("HTTP/1.1 403", Encoding.ASCII.GetString(buf, 0, n));
            }
        }

        [Fact]
        public async Task ChemininconnuEtMethodeInconnue()
        {
            Assert.Equal(404, (int)(await c.SendAsync(Req("GET", "/secret"))).StatusCode);
            Assert.Equal(404, (int)(await c.SendAsync(Req("GET", "/pont", Orig, "jeton-de-test"))).StatusCode);
        }

        [Fact]
        public async Task ServiceLocalEcouteSeulementSurLaBoucleLocale()
        {
            var ip = System.Net.Dns.GetHostAddresses(System.Net.Dns.GetHostName()).FirstOrDefault(a => a.AddressFamily == AddressFamily.InterNetwork && !System.Net.IPAddress.IsLoopback(a));
            if (ip == null) return;
            using (var cl = new TcpClient())
            {
                var t = cl.ConnectAsync(ip, s.Port);
                var fini = await Task.WhenAny(t, Task.Delay(1500));
                Assert.True(fini != t || t.IsFaulted, "le service ne doit pas répondre sur l'adresse réseau de la machine");
            }
        }

        [Fact]
        public void DeuxServicesPrennentDesPortsDifferents()
        {
            using (var s2 = new ServiceLocal(q => Task.FromResult(""), new[] { Orig }, "x"))
            {
                int p = s2.Demarrer(ContratPasserelle.PortMin + 10, ContratPasserelle.PortMax);
                Assert.NotEqual(s.Port, p);
            }
        }

        [Fact]
        public void PlageSansPortLibreEchoueProprement()
        {
            using (var s2 = new ServiceLocal(q => Task.FromResult(""), new[] { Orig }, "x"))
                Assert.Throws<InvalidOperationException>(() => s2.Demarrer(s.Port, s.Port));
        }

        [Fact]
        public void JetonAleatoireLongEtDifferent()
        {
            string a = ServiceLocal.NouveauJeton(), b = ServiceLocal.NouveauJeton();
            Assert.Equal(48, a.Length); Assert.NotEqual(a, b); Assert.Matches("^[0-9a-f]+$", a);
        }
    }
}
