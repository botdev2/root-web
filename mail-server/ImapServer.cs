using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.RegularExpressions;
using MimeKit;

namespace RootMail;

internal sealed class ImapServer
{
    private static readonly string[] Months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    private static readonly Regex SectionPattern = new(@"BODY(?:\.PEEK)?\[[^\]]*\]|RFC822(?:\.PEEK)?", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private readonly MailStore store;
    private readonly X509Certificate2 certificate;
    private readonly int port;

    public ImapServer(MailStore store, X509Certificate2 certificate, int port)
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
            await using var stream = client.GetStream();
            SslStream? ssl = null;
            try
            {
                ssl = new SslStream(stream, leaveInnerStreamOpen: false);
                await ssl.AuthenticateAsServerAsync(new SslServerAuthenticationOptions
                {
                    ServerCertificate = certificate,
                    ClientCertificateRequired = false,
                    EnabledSslProtocols = SslProtocols.Tls12 | SslProtocols.Tls13,
                    CertificateRevocationCheckMode = X509RevocationMode.NoCheck
                }, cancellationToken).ConfigureAwait(false);
                var session = new Session(store, ssl);
                await session.RunAsync(cancellationToken).ConfigureAwait(false);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                Console.Error.WriteLine("imap closed: " + ex.Message);
            }
            finally
            {
                if (ssl != null)
                {
                    await ssl.DisposeAsync().ConfigureAwait(false);
                }
            }
        }
    }

    private sealed class Session
    {
        private readonly MailStore store;
        private readonly Stream stream;
        private readonly List<byte> pending = new();
        private string wallet = "";
        private string folder = "";
        private List<MailIndexEntry> rows = new();

        public Session(MailStore store, Stream stream)
        {
            this.store = store;
            this.stream = stream;
        }

        public async Task RunAsync(CancellationToken cancellationToken)
        {
            await WriteAsync("* OK " + MailAddress.Domain + " IMAP ready\r\n").ConfigureAwait(false);
            while (!cancellationToken.IsCancellationRequested)
            {
                var line = await ReadCommandAsync(cancellationToken).ConfigureAwait(false);
                if (line == null)
                {
                    return;
                }

                if (line.Length == 0)
                {
                    continue;
                }

                var tag = NextToken(line, 0, out var afterTag);
                var verb = NextToken(line, afterTag, out var afterVerb).ToUpperInvariant();
                var args = afterVerb < line.Length ? line.Substring(afterVerb).Trim() : "";
                var byUid = false;
                if (verb == "UID")
                {
                    byUid = true;
                    verb = NextToken(args, 0, out var afterUid).ToUpperInvariant();
                    args = afterUid < args.Length ? args.Substring(afterUid).Trim() : "";
                }

                try
                {
                    var done = await DispatchAsync(tag, verb, args, byUid).ConfigureAwait(false);
                    if (done)
                    {
                        return;
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    await WriteAsync(tag + " BAD " + One(ex.Message) + "\r\n").ConfigureAwait(false);
                }
            }
        }

        private async Task<bool> DispatchAsync(string tag, string verb, string args, bool byUid)
        {
            switch (verb)
            {
                case "CAPABILITY":
                    await WriteAsync("* CAPABILITY IMAP4rev1\r\n" + tag + " OK CAPABILITY completed\r\n").ConfigureAwait(false);
                    return false;
                case "NOOP":
                    await WriteAsync(tag + " OK NOOP completed\r\n").ConfigureAwait(false);
                    return false;
                case "LOGOUT":
                    await WriteAsync("* BYE Root Mail\r\n" + tag + " OK LOGOUT completed\r\n").ConfigureAwait(false);
                    return true;
                case "LOGIN":
                    await LoginAsync(tag, args).ConfigureAwait(false);
                    return false;
                case "LIST":
                case "LSUB":
                    await ListAsync(tag).ConfigureAwait(false);
                    return false;
                case "SELECT":
                case "EXAMINE":
                    await SelectAsync(tag, args).ConfigureAwait(false);
                    return false;
                case "STATUS":
                    await StatusAsync(tag, args).ConfigureAwait(false);
                    return false;
                case "FETCH":
                    await FetchAsync(tag, args, byUid, markSeen: true).ConfigureAwait(false);
                    return false;
                case "SEARCH":
                    await SearchAsync(tag, args, byUid).ConfigureAwait(false);
                    return false;
                case "STORE":
                    await StoreAsync(tag, args, byUid).ConfigureAwait(false);
                    return false;
                case "CLOSE":
                case "EXPUNGE":
                case "CHECK":
                    await WriteAsync(tag + " OK " + verb + " completed\r\n").ConfigureAwait(false);
                    return false;
                default:
                    await WriteAsync(tag + " BAD Unsupported command\r\n").ConfigureAwait(false);
                    return false;
            }
        }

        private async Task LoginAsync(string tag, string args)
        {
            var user = ReadAstring(args, 0, out var next);
            var password = ReadAstring(args, next, out _);
            var mailbox = MailAddress.ParseMailbox(user);
            if (mailbox == null || !store.TryAuthorize("Bearer " + password, out var owner) || !string.Equals(MailAddress.Mailbox(owner), mailbox, StringComparison.OrdinalIgnoreCase))
            {
                await WriteAsync(tag + " NO Login failed\r\n").ConfigureAwait(false);
                return;
            }

            wallet = mailbox;
            await WriteAsync(tag + " OK LOGIN completed\r\n").ConfigureAwait(false);
        }

        private async Task ListAsync(string tag)
        {
            await WriteAsync("* LIST (\\HasNoChildren) \"/\" \"INBOX\"\r\n* LIST (\\HasNoChildren) \"/\" \"Sent\"\r\n" + tag + " OK LIST completed\r\n").ConfigureAwait(false);
        }

        private async Task SelectAsync(string tag, string args)
        {
            if (!Authed(tag))
            {
                await WriteAsync(tag + " NO Login first\r\n").ConfigureAwait(false);
                return;
            }

            var name = FolderName(ReadAstring(args, 0, out _));
            if (name == null)
            {
                await WriteAsync(tag + " NO Unknown mailbox\r\n").ConfigureAwait(false);
                return;
            }

            folder = name;
            rows = store.ImapFolder(wallet, name).ToList();
            var next = rows.Count == 0 ? 1 : rows[^1].Uid + 1;
            var unseen = rows.FindIndex(item => item.Unread);
            var unseenLine = unseen >= 0 ? "* OK [UNSEEN " + (unseen + 1) + "]\r\n" : "";
            await WriteAsync(
                "* FLAGS (\\Seen)\r\n* OK [PERMANENTFLAGS (\\Seen)]\r\n* " + rows.Count + " EXISTS\r\n* 0 RECENT\r\n* OK [UIDVALIDITY 1]\r\n* OK [UIDNEXT " + next + "]\r\n" +
                unseenLine +
                tag + " OK [READ-WRITE] SELECT completed\r\n").ConfigureAwait(false);
        }

        private async Task StatusAsync(string tag, string args)
        {
            if (!Authed(tag))
            {
                await WriteAsync(tag + " NO Login first\r\n").ConfigureAwait(false);
                return;
            }

            var name = FolderName(ReadAstring(args, 0, out _));
            if (name == null)
            {
                await WriteAsync(tag + " NO Unknown mailbox\r\n").ConfigureAwait(false);
                return;
            }

            var list = store.ImapFolder(wallet, name);
            var unseen = list.Count(item => item.Unread);
            var next = list.Count == 0 ? 1 : list[^1].Uid + 1;
            await WriteAsync("* STATUS \"" + (name == "inbox" ? "INBOX" : "Sent") + "\" (MESSAGES " + list.Count + " UNSEEN " + unseen + " UIDNEXT " + next + " UIDVALIDITY 1)\r\n" + tag + " OK STATUS completed\r\n").ConfigureAwait(false);
        }

        private async Task FetchAsync(string tag, string args, bool byUid, bool markSeen)
        {
            if (folder.Length == 0)
            {
                await WriteAsync(tag + " NO Select a mailbox\r\n").ConfigureAwait(false);
                return;
            }

            var set = NextToken(args, 0, out var afterSet);
            var spec = afterSet < args.Length ? args.Substring(afterSet).Trim() : "FLAGS";
            if (spec.StartsWith('(') && spec.EndsWith(')'))
            {
                spec = spec.Substring(1, spec.Length - 2).Trim();
            }

            foreach (var index in Expand(set, rows, byUid))
            {
                var row = rows[index];
                var parts = new List<string>();
                if (byUid || spec.Contains("UID", StringComparison.OrdinalIgnoreCase))
                {
                    parts.Add("UID " + row.Uid);
                }

                if (spec.Contains("FLAGS", StringComparison.OrdinalIgnoreCase))
                {
                    parts.Add(row.Unread ? "FLAGS ()" : "FLAGS (\\Seen)");
                }

                if (spec.Contains("INTERNALDATE", StringComparison.OrdinalIgnoreCase))
                {
                    parts.Add("INTERNALDATE \"" + ImapDate(row.ReceivedUtc) + "\"");
                }

                if (spec.Contains("RFC822.SIZE", StringComparison.OrdinalIgnoreCase))
                {
                    parts.Add("RFC822.SIZE " + row.Size);
                }

                if (spec.Contains("ENVELOPE", StringComparison.OrdinalIgnoreCase))
                {
                    parts.Add(Envelope(row));
                }

                var sections = new List<(string Token, byte[] Bytes)>();
                foreach (Match match in SectionPattern.Matches(spec))
                {
                    var token = match.Value;
                    var bytes = SectionBytes(row, token);
                    var peek = token.Contains("PEEK", StringComparison.OrdinalIgnoreCase);
                    if (markSeen && !peek && row.Unread)
                    {
                        store.SetUnread(wallet, row.Id, false);
                        row.Unread = false;
                    }

                    sections.Add((token, bytes));
                }

                var head = "* " + (index + 1) + " FETCH (" + string.Join(" ", parts);
                await WriteAsync(head).ConfigureAwait(false);
                foreach (var section in sections)
                {
                    var label = section.Token.Replace(".PEEK", "", StringComparison.OrdinalIgnoreCase);
                    await WriteAsync(" " + label + " {" + section.Bytes.Length + "}\r\n").ConfigureAwait(false);
                    await stream.WriteAsync(section.Bytes).ConfigureAwait(false);
                }

                await WriteAsync(")\r\n").ConfigureAwait(false);
            }

            await WriteAsync(tag + " OK FETCH completed\r\n").ConfigureAwait(false);
        }

        private async Task SearchAsync(string tag, string args, bool byUid)
        {
            if (folder.Length == 0)
            {
                await WriteAsync(tag + " NO Select a mailbox\r\n").ConfigureAwait(false);
                return;
            }

            var query = args.ToUpperInvariant();
            var hits = new List<string>();
            for (var i = 0; i < rows.Count; i++)
            {
                var row = rows[i];
                var unseenOnly = query.Contains("UNSEEN", StringComparison.Ordinal);
                if (unseenOnly && !row.Unread)
                {
                    continue;
                }

                hits.Add((byUid ? row.Uid : i + 1).ToString());
            }

            await WriteAsync("* SEARCH " + string.Join(" ", hits) + "\r\n" + tag + " OK SEARCH completed\r\n").ConfigureAwait(false);
        }

        private async Task StoreAsync(string tag, string args, bool byUid)
        {
            if (folder.Length == 0)
            {
                await WriteAsync(tag + " NO Select a mailbox\r\n").ConfigureAwait(false);
                return;
            }

            var set = NextToken(args, 0, out var afterSet);
            var rest = args.Substring(afterSet).ToUpperInvariant();
            var silent = rest.Contains("SILENT", StringComparison.Ordinal);
            var addSeen = rest.Contains("\\SEEN", StringComparison.Ordinal) && !rest.TrimStart().StartsWith("-FLAGS", StringComparison.Ordinal);
            var removeSeen = rest.Contains("-FLAGS", StringComparison.Ordinal) && rest.Contains("\\SEEN", StringComparison.Ordinal);
            foreach (var index in Expand(set, rows, byUid))
            {
                var row = rows[index];
                if (addSeen && row.Unread)
                {
                    store.SetUnread(wallet, row.Id, false);
                    row.Unread = false;
                }

                if (removeSeen && !row.Unread)
                {
                    store.SetUnread(wallet, row.Id, true);
                    row.Unread = true;
                }

                if (!silent)
                {
                    await WriteAsync("* " + (index + 1) + " FETCH (UID " + row.Uid + " " + (row.Unread ? "FLAGS ()" : "FLAGS (\\Seen)") + ")\r\n").ConfigureAwait(false);
                }
            }

            await WriteAsync(tag + " OK STORE completed\r\n").ConfigureAwait(false);
        }

        private byte[] SectionBytes(MailIndexEntry row, string token)
        {
            var raw = store.ReadRaw(wallet, row.Id) ?? Array.Empty<byte>();
            var upper = token.ToUpperInvariant();
            if (upper.Contains("[HEADER.FIELDS"))
            {
                return HeaderFields(raw, token);
            }

            if (upper.Contains("[HEADER]"))
            {
                return SplitHeader(raw);
            }

            if (upper.Contains("[TEXT]"))
            {
                var header = SplitHeader(raw);
                return raw.Length > header.Length ? raw.AsSpan(header.Length).ToArray() : Array.Empty<byte>();
            }

            return raw;
        }

        private static byte[] SplitHeader(byte[] raw)
        {
            var marker = Encoding.ASCII.GetBytes("\r\n\r\n");
            for (var i = 0; i + marker.Length <= raw.Length; i++)
            {
                var match = true;
                for (var j = 0; j < marker.Length; j++)
                {
                    if (raw[i + j] != marker[j])
                    {
                        match = false;
                        break;
                    }
                }

                if (match)
                {
                    var header = new byte[i + marker.Length];
                    Buffer.BlockCopy(raw, 0, header, 0, header.Length);
                    return header;
                }
            }

            return raw;
        }

        private static byte[] HeaderFields(byte[] raw, string token)
        {
            var open = token.IndexOf('(');
            var close = token.IndexOf(')');
            var wanted = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (open >= 0 && close > open)
            {
                foreach (var name in token.Substring(open + 1, close - open - 1).Split(' ', StringSplitOptions.RemoveEmptyEntries))
                {
                    wanted.Add(name);
                }
            }

            var header = Encoding.UTF8.GetString(SplitHeader(raw));
            var keep = new StringBuilder();
            var lines = header.Replace("\r\n", "\n").Split('\n');
            string? current = null;
            var body = new StringBuilder();
            void Flush()
            {
                if (current != null && wanted.Contains(current))
                {
                    keep.Append(body);
                }
            }

            foreach (var line in lines)
            {
                if (line.Length == 0)
                {
                    continue;
                }

                if (line[0] is ' ' or '\t')
                {
                    body.Append(line).Append("\r\n");
                    continue;
                }

                Flush();
                var colon = line.IndexOf(':');
                current = colon > 0 ? line.Substring(0, colon) : null;
                body.Clear();
                body.Append(line).Append("\r\n");
            }

            Flush();
            keep.Append("\r\n");
            return Encoding.UTF8.GetBytes(keep.ToString());
        }

        private static string Envelope(MailIndexEntry row)
        {
            var date = Quote(ImapDate(row.ReceivedUtc));
            var subject = Quote(row.Subject ?? "");
            var from = AddressList(string.IsNullOrWhiteSpace(row.From) ? Array.Empty<string>() : new[] { row.From });
            var to = AddressList(row.To);
            return "ENVELOPE (" + date + " " + subject + " " + from + " " + from + " " + from + " " + to + " NIL NIL NIL NIL)";
        }

        private static string AddressList(IReadOnlyList<string> values)
        {
            var parts = new List<string>();
            foreach (var value in values)
            {
                var at = value.IndexOf('@');
                if (at <= 0)
                {
                    continue;
                }

                parts.Add("(NIL NIL " + Quote(value.Substring(0, at)) + " " + Quote(value.Substring(at + 1)) + ")");
            }

            return parts.Count == 0 ? "NIL" : "(" + string.Join(" ", parts) + ")";
        }

        private bool Authed(string tag)
        {
            return wallet.Length > 0;
        }

        private static string? FolderName(string value)
        {
            if (string.Equals(value, "INBOX", StringComparison.OrdinalIgnoreCase))
            {
                return "inbox";
            }

            if (string.Equals(value, "Sent", StringComparison.OrdinalIgnoreCase))
            {
                return "sent";
            }

            return null;
        }

        private static List<int> Expand(string set, IReadOnlyList<MailIndexEntry> rows, bool byUid)
        {
            var found = new List<int>();
            var max = byUid ? (rows.Count == 0 ? 0 : rows.Max(item => item.Uid)) : rows.Count;
            if (string.IsNullOrWhiteSpace(set))
            {
                set = "1:*";
            }

            foreach (var part in set.Split(',', StringSplitOptions.RemoveEmptyEntries))
            {
                var piece = part.Trim();
                int start;
                int end;
                var colon = piece.IndexOf(':');
                if (colon < 0)
                {
                    start = end = piece == "*" ? max : int.Parse(piece);
                }
                else
                {
                    var left = piece.Substring(0, colon);
                    var right = piece.Substring(colon + 1);
                    start = left == "*" ? max : int.Parse(left);
                    end = right == "*" ? max : int.Parse(right);
                }

                if (start > end)
                {
                    (start, end) = (end, start);
                }

                for (var i = 0; i < rows.Count; i++)
                {
                    var number = byUid ? rows[i].Uid : i + 1;
                    if (number >= start && number <= end)
                    {
                        found.Add(i);
                    }
                }
            }

            return found.Distinct().ToList();
        }

        private static string ImapDate(DateTimeOffset value)
        {
            var utc = value.UtcDateTime;
            return utc.ToString("dd") + "-" + Months[utc.Month - 1] + "-" + utc.ToString("yyyy HH:mm:ss") + " +0000";
        }

        private static string Quote(string value)
        {
            return "\"" + (value ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
        }

        private static string One(string value)
        {
            var text = (value ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
            return text.Length == 0 ? "error" : text;
        }

        private async Task<string?> ReadCommandAsync(CancellationToken cancellationToken)
        {
            var builder = new StringBuilder();
            while (true)
            {
                var line = await ReadLineAsync(cancellationToken).ConfigureAwait(false);
                if (line == null)
                {
                    return builder.Length == 0 ? null : builder.ToString();
                }

                var mark = line.LastIndexOf('{');
                if (mark >= 0 && line.EndsWith('}') && int.TryParse(line.Substring(mark + 1).TrimEnd('+').TrimEnd('}'), out var size) && size >= 0 && size < 2_000_000)
                {
                    builder.Append(line.AsSpan(0, mark));
                    if (!line.Substring(mark).Contains('+'))
                    {
                        await WriteAsync("+ \r\n").ConfigureAwait(false);
                    }

                    var bytes = await ReadExactAsync(size, cancellationToken).ConfigureAwait(false);
                    builder.Append(Encoding.UTF8.GetString(bytes));
                    continue;
                }

                builder.Append(line);
                return builder.ToString();
            }
        }

        private async Task<string?> ReadLineAsync(CancellationToken cancellationToken)
        {
            while (true)
            {
                var end = pending.IndexOf((byte)'\n');
                if (end >= 0)
                {
                    var length = end > 0 && pending[end - 1] == (byte)'\r' ? end - 1 : end;
                    var line = Encoding.UTF8.GetString(pending.GetRange(0, length).ToArray());
                    pending.RemoveRange(0, end + 1);
                    return line;
                }

                var buffer = new byte[4096];
                var read = await stream.ReadAsync(buffer, cancellationToken).ConfigureAwait(false);
                if (read == 0)
                {
                    return null;
                }

                pending.AddRange(buffer.AsSpan(0, read).ToArray());
            }
        }

        private async Task<byte[]> ReadExactAsync(int size, CancellationToken cancellationToken)
        {
            while (pending.Count < size)
            {
                var buffer = new byte[4096];
                var read = await stream.ReadAsync(buffer, cancellationToken).ConfigureAwait(false);
                if (read == 0)
                {
                    break;
                }

                pending.AddRange(buffer.AsSpan(0, read).ToArray());
            }

            var take = Math.Min(size, pending.Count);
            var bytes = pending.GetRange(0, take).ToArray();
            pending.RemoveRange(0, take);
            return bytes;
        }

        private async Task WriteAsync(string text)
        {
            var bytes = Encoding.UTF8.GetBytes(text);
            await stream.WriteAsync(bytes).ConfigureAwait(false);
            await stream.FlushAsync().ConfigureAwait(false);
        }
    }

    private static string NextToken(string text, int start, out int next)
    {
        while (start < text.Length && text[start] == ' ')
        {
            start++;
        }

        if (start >= text.Length)
        {
            next = start;
            return "";
        }

        if (text[start] == '"')
        {
            return ReadAstring(text, start, out next);
        }

        var end = start;
        while (end < text.Length && text[end] != ' ')
        {
            end++;
        }

        next = end;
        return text.Substring(start, end - start);
    }

    private static string ReadAstring(string text, int start, out int next)
    {
        while (start < text.Length && text[start] == ' ')
        {
            start++;
        }

        if (start >= text.Length)
        {
            next = start;
            return "";
        }

        if (text[start] != '"')
        {
            return NextToken(text, start, out next);
        }

        var builder = new StringBuilder();
        var i = start + 1;
        while (i < text.Length)
        {
            var ch = text[i];
            if (ch == '\\' && i + 1 < text.Length)
            {
                builder.Append(text[i + 1]);
                i += 2;
                continue;
            }

            if (ch == '"')
            {
                next = i + 1;
                return builder.ToString();
            }

            builder.Append(ch);
            i++;
        }

        next = text.Length;
        return builder.ToString();
    }
}
