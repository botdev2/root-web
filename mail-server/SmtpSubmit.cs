using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using MimeKit;

namespace RootMail;

internal sealed class SmtpSubmit
{
    private readonly MailStore store;
    private readonly X509Certificate2 certificate;
    private readonly int port;

    public SmtpSubmit(MailStore store, X509Certificate2 certificate, int port)
    {
        this.store = store;
        this.certificate = certificate;
        this.port = port;
    }

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var listener = new TcpListener(IPAddress.Any, port);
        listener.Start();
        try
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                var client = await listener.AcceptTcpClientAsync(cancellationToken).ConfigureAwait(false);
                _ = Task.Run(() => ServeAsync(client, cancellationToken), cancellationToken);
            }
        }
        catch (OperationCanceledException)
        {
        }
        finally
        {
            listener.Stop();
        }
    }

    private async Task ServeAsync(TcpClient client, CancellationToken cancellationToken)
    {
        using (client)
        {
            Stream stream = client.GetStream();
            var remote = client.Client.RemoteEndPoint as IPEndPoint;
            var loopback = remote != null && IPAddress.IsLoopback(remote.Address);
            var tls = false;
            string? wallet = null;
            string? from = null;
            string? to = null;
            try
            {
                await WriteAsync(stream, "220 " + MailAddress.Domain + " ESMTP\r\n").ConfigureAwait(false);
                while (!cancellationToken.IsCancellationRequested)
                {
                    var line = await ReadLineAsync(stream, cancellationToken).ConfigureAwait(false);
                    if (line == null)
                    {
                        return;
                    }

                    var verb = line.Split(' ', 2)[0].ToUpperInvariant();
                    var arg = line.Length > verb.Length ? line.Substring(verb.Length).Trim() : "";
                    if (verb == "EHLO" || verb == "HELO")
                    {
                        var extra = tls ? "" : "250-STARTTLS\r\n";
                        await WriteAsync(stream, "250-" + MailAddress.Domain + "\r\n" + extra + "250 AUTH PLAIN LOGIN\r\n").ConfigureAwait(false);
                        continue;
                    }

                    if (verb == "STARTTLS")
                    {
                        if (tls)
                        {
                            await WriteAsync(stream, "503 TLS already started\r\n").ConfigureAwait(false);
                            continue;
                        }

                        await WriteAsync(stream, "220 Ready\r\n").ConfigureAwait(false);
                        var ssl = new SslStream(stream, leaveInnerStreamOpen: false);
                        await ssl.AuthenticateAsServerAsync(new SslServerAuthenticationOptions
                        {
                            ServerCertificate = certificate,
                            ClientCertificateRequired = false,
                            EnabledSslProtocols = SslProtocols.Tls12 | SslProtocols.Tls13,
                            CertificateRevocationCheckMode = X509RevocationMode.NoCheck
                        }, cancellationToken).ConfigureAwait(false);
                        stream = ssl;
                        tls = true;
                        continue;
                    }

                    if (verb == "AUTH")
                    {
                        if (!tls && !loopback)
                        {
                            await WriteAsync(stream, "530 Must issue a STARTTLS command first\r\n").ConfigureAwait(false);
                            continue;
                        }

                        wallet = await AuthenticateAsync(stream, arg, cancellationToken).ConfigureAwait(false);
                        await WriteAsync(stream, wallet == null ? "535 Authentication failed\r\n" : "235 OK\r\n").ConfigureAwait(false);
                        continue;
                    }

                    if (verb == "MAIL")
                    {
                        if (wallet == null)
                        {
                            await WriteAsync(stream, "530 Authentication required\r\n").ConfigureAwait(false);
                            continue;
                        }

                        from = MailAddress.Mailbox(wallet);
                        await WriteAsync(stream, "250 OK\r\n").ConfigureAwait(false);
                        continue;
                    }

                    if (verb == "RCPT")
                    {
                        if (wallet == null)
                        {
                            await WriteAsync(stream, "530 Authentication required\r\n").ConfigureAwait(false);
                            continue;
                        }

                        var address = AddressOf(arg);
                        to = MailAddress.ParseDestination(address, out _);
                        await WriteAsync(stream, to == null ? "550 That address is not accepted\r\n" : "250 OK\r\n").ConfigureAwait(false);
                        continue;
                    }

                    if (verb == "DATA")
                    {
                        if (wallet == null || from == null || to == null)
                        {
                            await WriteAsync(stream, "503 Say who it is for first\r\n").ConfigureAwait(false);
                            continue;
                        }

                        await WriteAsync(stream, "354 End with a dot\r\n").ConfigureAwait(false);
                        var raw = await ReadDataAsync(stream, cancellationToken).ConfigureAwait(false);
                        if (raw.Length > 25 * 1024 * 1024)
                        {
                            await WriteAsync(stream, "552 Message is larger than 25 MB\r\n").ConfigureAwait(false);
                            continue;
                        }

                        MimeMessage message;
                        using (var memory = new MemoryStream(raw, writable: false))
                        {
                            message = await MimeMessage.LoadAsync(memory, cancellationToken).ConfigureAwait(false);
                        }

                        message.From.Clear();
                        message.From.Add(new MailboxAddress("", from));
                        if (!message.To.Mailboxes.Any(item => string.Equals(item.Address, to, StringComparison.OrdinalIgnoreCase)))
                        {
                            message.To.Add(new MailboxAddress("", to));
                        }

                        message.Date = DateTimeOffset.UtcNow;
                        if (string.IsNullOrWhiteSpace(message.MessageId))
                        {
                            message.MessageId = Guid.NewGuid().ToString("N") + "@" + MailAddress.Domain;
                        }

                        var text = message.TextBody ?? "";
                        var subject = message.Subject ?? "";
                        await store.SendAsync(wallet, to, subject, text, cancellationToken).ConfigureAwait(false);
                        await WriteAsync(stream, "250 Queued\r\n").ConfigureAwait(false);
                        from = null;
                        to = null;
                        continue;
                    }

                    if (verb == "RSET")
                    {
                        from = null;
                        to = null;
                        await WriteAsync(stream, "250 OK\r\n").ConfigureAwait(false);
                        continue;
                    }

                    if (verb == "NOOP")
                    {
                        await WriteAsync(stream, "250 OK\r\n").ConfigureAwait(false);
                        continue;
                    }

                    if (verb == "QUIT")
                    {
                        await WriteAsync(stream, "221 Bye\r\n").ConfigureAwait(false);
                        return;
                    }

                    await WriteAsync(stream, "502 Command not implemented\r\n").ConfigureAwait(false);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                try
                {
                    await WriteAsync(stream, "451 " + One(ex.Message) + "\r\n").ConfigureAwait(false);
                }
                catch
                {
                }
            }
        }
    }

    private async Task<string?> AuthenticateAsync(Stream stream, string arg, CancellationToken cancellationToken)
    {
        var parts = arg.Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        var mechanism = parts.Length == 0 ? "" : parts[0].ToUpperInvariant();
        string? blob = parts.Length == 2 ? parts[1] : null;
        if (mechanism == "PLAIN")
        {
            blob ??= await ChallengeAsync(stream, "", cancellationToken).ConfigureAwait(false);
            return Plain(blob);
        }

        if (mechanism == "LOGIN")
        {
            var user = Decode(await ChallengeAsync(stream, "Username:", cancellationToken).ConfigureAwait(false));
            var password = Decode(await ChallengeAsync(stream, "Password:", cancellationToken).ConfigureAwait(false));
            return Password(user, password);
        }

        return null;
    }

    private string? Plain(string blob)
    {
        var raw = Decode(blob);
        var pieces = raw.Split('\0');
        if (pieces.Length < 2)
        {
            return null;
        }

        var user = pieces.Length == 3 ? pieces[1] : pieces[0];
        var password = pieces.Length == 3 ? pieces[2] : pieces[1];
        return Password(user, password);
    }

    private string? Password(string user, string password)
    {
        var mailbox = MailAddress.ParseMailbox(user);
        if (mailbox == null || !store.TryAuthorize("Bearer " + password, out var wallet))
        {
            return null;
        }

        return string.Equals(MailAddress.Mailbox(wallet), mailbox, StringComparison.OrdinalIgnoreCase) ? wallet : null;
    }

    private static async Task<string> ChallengeAsync(Stream stream, string prompt, CancellationToken cancellationToken)
    {
        var text = Convert.ToBase64String(Encoding.UTF8.GetBytes(prompt));
        await WriteAsync(stream, "334 " + text + "\r\n").ConfigureAwait(false);
        return await ReadLineAsync(stream, cancellationToken).ConfigureAwait(false) ?? "";
    }

    private static string Decode(string value)
    {
        try
        {
            return Encoding.UTF8.GetString(Convert.FromBase64String(value.Trim()));
        }
        catch (FormatException)
        {
            return "";
        }
    }

    private static string AddressOf(string value)
    {
        var colon = value.IndexOf(':');
        return colon >= 0 ? value.Substring(colon + 1).Trim().Trim('<', '>') : value.Trim().Trim('<', '>');
    }

    private static async Task<byte[]> ReadDataAsync(Stream stream, CancellationToken cancellationToken)
    {
        using var body = new MemoryStream();
        while (true)
        {
            var line = await ReadLineAsync(stream, cancellationToken).ConfigureAwait(false) ?? ".";
            if (line == ".")
            {
                break;
            }

            if (line.StartsWith(".", StringComparison.Ordinal))
            {
                line = line.Substring(1);
            }

            var bytes = Encoding.UTF8.GetBytes(line);
            body.Write(bytes);
            body.Write(new byte[] { 13, 10 });
            if (body.Length > 25 * 1024 * 1024)
            {
                break;
            }
        }

        return body.ToArray();
    }

    private static async Task<string?> ReadLineAsync(Stream stream, CancellationToken cancellationToken)
    {
        using var line = new MemoryStream();
        var one = new byte[1];
        int previous = -1;
        while (true)
        {
            var read = await stream.ReadAsync(one, cancellationToken).ConfigureAwait(false);
            if (read == 0)
            {
                return line.Length == 0 ? null : Encoding.UTF8.GetString(line.ToArray());
            }

            if (one[0] == '\n')
            {
                var bytes = line.ToArray();
                var length = bytes.Length > 0 && previous == '\r' ? bytes.Length - 1 : bytes.Length;
                return Encoding.UTF8.GetString(bytes, 0, length);
            }

            line.WriteByte(one[0]);
            previous = one[0];
        }
    }

    private static async Task WriteAsync(Stream stream, string text)
    {
        var bytes = Encoding.UTF8.GetBytes(text);
        await stream.WriteAsync(bytes).ConfigureAwait(false);
        await stream.FlushAsync().ConfigureAwait(false);
    }

    private static string One(string value)
    {
        var text = (value ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        return text.Length <= 160 ? text : text.Substring(0, 160);
    }
}
