using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Threading;

namespace Bina.Revit.Maj
{
    public class ReseauException : Exception { public ReseauException(string m, Exception i = null) : base(m, i) { } }

    public interface IRecuperateur { byte[] Telecharger(Uri adresse, long maxOctets, int delaiSec); }

    /* Règle d'origine épinglée : HTTPS seulement, même hôte et même port que le manifeste. En production http est interdit ; seul un test peut autoriser http://127.0.0.1. */
    public class Politique
    {
        readonly Uri origine; readonly bool httpLocal;
        public Politique(string manifesteUrl, bool autoriserHttpLocal)
        {
            origine = new Uri(manifesteUrl); httpLocal = autoriserHttpLocal;
            if (!Schemaok(origine)) throw new ArgumentException("L'adresse du manifeste doit être en HTTPS.");
        }

        bool Schemaok(Uri u) { return u.Scheme == Uri.UriSchemeHttps || (httpLocal && u.Scheme == Uri.UriSchemeHttp && u.IsLoopback); }

        public bool Autorise(Uri u)
        {
            return u != null && u.IsAbsoluteUri && Schemaok(u) && string.IsNullOrEmpty(u.UserInfo) &&
                   string.Equals(u.Host, origine.Host, StringComparison.OrdinalIgnoreCase) && u.Port == origine.Port;
        }

        public Uri Resoudre(string relatifOuAbsolu)
        {
            Uri u;
            if (!Uri.TryCreate(origine, relatifOuAbsolu, out u) || !Autorise(u)) throw new ReseauException("Adresse refusée (hors de l'origine autorisée ou non HTTPS).");
            return u;
        }
    }

    public class HttpRecuperateur : IRecuperateur
    {
        readonly Politique politique;
        public HttpRecuperateur(Politique p) { politique = p; }

        public byte[] Telecharger(Uri adresse, long maxOctets, int delaiSec)
        {
            if (!politique.Autorise(adresse)) throw new ReseauException("Adresse refusée par la règle d'origine.");
            try { ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072; } catch (Exception) { }
            using (var cts = new CancellationTokenSource(TimeSpan.FromSeconds(delaiSec)))
            using (var h = new HttpClientHandler { AllowAutoRedirect = false, UseProxy = true })
            using (var c = new HttpClient(h) { Timeout = TimeSpan.FromSeconds(delaiSec) })
            {
                try
                {
                    using (var r = c.GetAsync(adresse, HttpCompletionOption.ResponseHeadersRead, cts.Token).GetAwaiter().GetResult())
                    {
                        if ((int)r.StatusCode >= 300 && (int)r.StatusCode < 400) throw new ReseauException("Redirection refusée (le serveur doit répondre directement).");
                        if (!r.IsSuccessStatusCode) throw new ReseauException("Le serveur a répondu " + (int)r.StatusCode + ".");
                        long? len = r.Content.Headers.ContentLength;
                        if (len.HasValue && len.Value > maxOctets) throw new ReseauException("Fichier trop gros.");
                        using (var s = r.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                        using (var ms = new MemoryStream())
                        {
                            var buf = new byte[81920]; int n;
                            while ((n = s.ReadAsync(buf, 0, buf.Length, cts.Token).GetAwaiter().GetResult()) > 0)
                            {
                                ms.Write(buf, 0, n);
                                if (ms.Length > maxOctets) throw new ReseauException("Fichier trop gros.");
                            }
                            return ms.ToArray();
                        }
                    }
                }
                catch (ReseauException) { throw; }
                catch (Exception ex) { throw new ReseauException("Serveur injoignable ou trop lent : " + ex.GetType().Name, ex); }
            }
        }
    }
}
