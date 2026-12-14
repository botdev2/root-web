using System.Net;
using System.Net.Sockets;
using DnsClient;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace RootMail;

internal static class OutboundMail
{
    public static string? SinkDirectory { get; set; }

    private static string Ehlo =>
        string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ROOT_MAIL_EHLO"))
            ? "vps-5b3f7518.vps.ovh.net"
            : Environment.GetEnvironmentVariable("ROOT_MAIL_EHLO")!;

    private static readonly LookupClient Dns = new(new LookupClientOptions
    {
        UseCache = true,
        Timeout = TimeSpan.FromSeconds(5),
        Retries = 1
    });

    private static readonly object Gate = new();
    private static readonly Dictionary<string, Queue<DateTimeOffset>> Recent = new(StringComparer.Ordinal);

    public static async Task SendAsync(string fromWallet, MimeMessage message, CancellationToken cancellationToken)
    {
        var recipient = message.To.Mailboxes.FirstOrDefault()?.Address ?? "";
        var at = recipient.LastIndexOf('@');
        var domain = at > 0 ? recipient.Substring(at + 1) : "";
        if (domain.Length == 0)
        {
            throw new InvalidOperationException("That address has no domain.");
        }

        Admit(fromWallet);
        if (!string.IsNullOrWhiteSpace(SinkDirectory))
        {
            Directory.CreateDirectory(SinkDirectory);
            var path = Path.Combine(SinkDirectory, Guid.NewGuid().ToString("N") + ".eml");
            await message.WriteToAsync(path, cancellationToken).ConfigureAwait(false);
            return;
        }

        var hosts = await LookupMxAsync(domain, cancellationToken).ConfigureAwait(false);
        Exception? last = null;
        foreach (var host in hosts)
        {
            try
            {
                var ip = await Ipv4Async(host, cancellationToken).ConfigureAwait(false);
                var socket = new Socket(ip.AddressFamily, SocketType.Stream, ProtocolType.Tcp);
                try
                {
                    await socket.ConnectAsync(ip, 25, cancellationToken).ConfigureAwait(false);
                }
                catch
                {
                    socket.Dispose();
                    throw;
                }

                using var client = new SmtpClient();
                client.Timeout = 25000;
                client.LocalDomain = Ehlo;
                await client.ConnectAsync(socket, host, 25, SecureSocketOptions.StartTlsWhenAvailable, cancellationToken).ConfigureAwait(false);
                await client.SendAsync(message, cancellationToken).ConfigureAwait(false);
                await client.DisconnectAsync(true, cancellationToken).ConfigureAwait(false);
                Console.WriteLine("outbound  " + domain + "  via  " + host);
                return;
            }
            catch (SmtpCommandException ex) when ((int)ex.StatusCode >= 500)
            {
                throw new InvalidOperationException(OneLine(ex.Message));
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                last = ex;
            }
        }

        var reason = last == null ? "no mail server answered" : OneLine(last.Message);
        if (last is SocketException)
        {
            reason = "port 25 did not connect. " + reason;
        }

        throw new InvalidOperationException("Could not deliver to " + domain + ". " + reason);
    }

    private static void Admit(string wallet)
    {
        var now = DateTimeOffset.UtcNow;
        lock (Gate)
        {
            if (!Recent.TryGetValue(wallet, out var queue))
            {
                queue = new Queue<DateTimeOffset>();
                Recent[wallet] = queue;
            }

            while (queue.Count > 0 && now - queue.Peek() > TimeSpan.FromHours(1))
            {
                queue.Dequeue();
            }

            if (queue.Count >= 30)
            {
                throw new InvalidOperationException("Too many outside messages this hour.");
            }

            queue.Enqueue(now);
        }
    }

    private static async Task<IReadOnlyList<string>> LookupMxAsync(string domain, CancellationToken cancellationToken)
    {
        var result = await Dns.QueryAsync(domain, QueryType.MX, cancellationToken: cancellationToken).ConfigureAwait(false);
        var hosts = result.Answers.MxRecords()
            .OrderBy(item => item.Preference)
            .Select(item => item.Exchange.Value.TrimEnd('.'))
            .Where(item => item.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        return hosts.Length == 0 ? new[] { domain } : hosts;
    }

    private static async Task<IPAddress> Ipv4Async(string host, CancellationToken cancellationToken)
    {
        var addresses = await System.Net.Dns.GetHostAddressesAsync(host, cancellationToken).ConfigureAwait(false);
        var ip = addresses.FirstOrDefault(item => item.AddressFamily == AddressFamily.InterNetwork);
        if (ip == null)
        {
            throw new InvalidOperationException(host + " has no IPv4 address.");
        }

        return ip;
    }

    private static string OneLine(string value)
    {
        var text = (value ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        return text.Length <= 180 ? text : text.Substring(0, 180);
    }
}
