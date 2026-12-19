using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MimeKit;

namespace RootMail;

internal sealed class MailIndexEntry
{
    public string Id { get; set; } = "";
    public string Folder { get; set; } = "inbox";
    public string From { get; set; } = "";
    public List<string> To { get; set; } = new();
    public string Subject { get; set; } = "";
    public DateTimeOffset ReceivedUtc { get; set; }
    public int Size { get; set; }
    public bool Unread { get; set; } = true;
    public int Uid { get; set; }
    public string BlobName { get; set; } = "";
}

internal sealed class MailboxFile
{
    public string Address { get; set; } = "";
    public List<MailIndexEntry> Messages { get; set; } = new();
}

internal sealed class MailStore
{
    public const string Domain = MailAddress.Domain;
    public const int ApiKeyDays = 31;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly MailCrypto crypto;
    private readonly object gate = new();

    public MailStore(string root)
    {
        RootPath = root;
        Directory.CreateDirectory(root);
        var keyPath = Path.Combine(root, "key.sealed");
        var created = !File.Exists(keyPath);
        crypto = MailCrypto.Open(keyPath);
        CreatedNewKey = created;
        var probe = crypto.Encrypt(new byte[] { 1, 2, 3, 4 });
        var back = crypto.Decrypt(probe);
        if (back.Length != 4 || back[0] != 1)
        {
            throw new InvalidOperationException("Mail encryption failed its startup check.");
        }
    }

    public string RootPath { get; }

    public bool CreatedNewKey { get; }

    public bool Owns(string? address)
    {
        return MailAddress.ParseMailbox(address) != null;
    }

    public string OpenWallet(string wallet)
    {
        var mailbox = MailAddress.Mailbox(wallet);
        EnsureMailbox(mailbox);
        return mailbox;
    }

    public string IssueToken(string wallet)
    {
        return crypto.IssueToken(wallet);
    }

    public bool TrySession(string? header, out string wallet)
    {
        wallet = "";
        var value = Bearer(header);
        return value.Length > 0 && crypto.TryReadToken(value, out wallet);
    }

    public bool TryAuthorize(string? header, out string wallet)
    {
        if (TrySession(header, out wallet))
        {
            return true;
        }

        return TryApiKey(Bearer(header), out wallet);
    }

    public IReadOnlyList<MailApiKeyPublic> ListKeys(string wallet)
    {
        var owner = MailAddress.NormalizeWallet(wallet) ?? "";
        lock (gate)
        {
            return LoadKeys()
                .Where(row => string.Equals(row.Wallet, owner, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(row => row.CreatedUtc)
                .Select(MailApiKeyPublic.From)
                .ToList();
        }
    }

    public MailApiKeyCreated CreateKey(string wallet)
    {
        var owner = MailAddress.NormalizeWallet(wallet);
        if (owner == null)
        {
            throw new InvalidOperationException("Use the wallet address that owns this mailbox.");
        }

        lock (gate)
        {
            var all = LoadKeys();
            var active = all.Count(row =>
                string.Equals(row.Wallet, owner, StringComparison.OrdinalIgnoreCase) &&
                row.ExpiresUtc > DateTimeOffset.UtcNow);
            if (active >= 5)
            {
                throw new InvalidOperationException("Five keys are already active. Revoke one first.");
            }

            var secret = "rm_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
            var row = new MailApiKeyRecord
            {
                Id = Guid.NewGuid().ToString("N")[..12],
                Wallet = owner,
                Hash = HashSecret(secret),
                Prefix = secret[..7],
                CreatedUtc = DateTimeOffset.UtcNow,
                ExpiresUtc = DateTimeOffset.UtcNow.AddDays(ApiKeyDays)
            };
            all.Add(row);
            SaveKeys(all);
            return new MailApiKeyCreated
            {
                Secret = secret,
                Id = row.Id,
                Prefix = row.Prefix,
                ExpiresUtc = row.ExpiresUtc
            };
        }
    }

    public object ReadAccountData(string wallet)
    {
        var owner = MailAddress.NormalizeWallet(wallet) ?? "";
        var mailbox = MailAddress.Mailbox(owner);
        var messages = List(mailbox, null);
        var keys = ListKeys(owner);
        var oldest = messages.Count == 0 ? "" : messages.Min(item => item.ReceivedUtc).ToString("O");
        var newest = messages.Count == 0 ? "" : messages.Max(item => item.ReceivedUtc).ToString("O");
        return new
        {
            address = owner,
            host = "Mail",
            stores = new object[]
            {
                new
                {
                    id = "mailbox",
                    host = "Mail",
                    label = "Mailbox",
                    kept = "Encrypted message blobs plus an index of from, to, subject, folder, and time. Message bodies are not listed here.",
                    count = messages.Count,
                    bytes = messages.Sum(item => item.Size),
                    oldest,
                    newest,
                    naturalWipe = "No calendar wipe. Mail stays until this wipe.",
                    items = messages.Select(item => new
                    {
                        id = item.Id,
                        title = string.IsNullOrWhiteSpace(item.Subject) ? "(no subject)" : item.Subject,
                        detail = item.Folder + ", " + item.From,
                        at = item.ReceivedUtc.ToString("O")
                    }).ToArray()
                },
                new
                {
                    id = "keys",
                    host = "Mail",
                    label = "Email API keys",
                    kept = "Key id, prefix, and expiry. The secret itself is not shown.",
                    count = keys.Count,
                    bytes = keys.Count * 96,
                    oldest = keys.Count == 0 ? "" : keys.Min(item => item.CreatedUtc).ToString("O"),
                    newest = keys.Count == 0 ? "" : keys.Max(item => item.CreatedUtc).ToString("O"),
                    naturalWipe = "Each key expires 31 days after it is made. Expired keys stay listed until they are revoked or this wipe.",
                    items = keys.Select(item => new
                    {
                        id = item.Id,
                        title = item.Prefix,
                        detail = item.Expired ? "expired" : "expires " + item.ExpiresUtc.ToString("O"),
                        at = item.CreatedUtc.ToString("O")
                    }).ToArray()
                },
                new
                {
                    id = "session",
                    host = "Mail",
                    label = "Mail session",
                    kept = "A mailbox token derived from this address. The token itself is not shown.",
                    count = 1,
                    bytes = 80,
                    oldest = "",
                    newest = "",
                    naturalWipe = "The server token does not expire. The browser drops its copy after 12 hours.",
                    items = new object[]
                    {
                        new { id = "mail-session", title = mailbox, detail = "HMAC session for this address", at = "" }
                    }
                }
            }
        };
    }

    public object WipeAccount(string wallet, string[]? stores = null)
    {
        var owner = MailAddress.NormalizeWallet(wallet) ?? "";
        var mailbox = MailAddress.Mailbox(owner);
        var wantMail = stores == null || stores.Contains("mailbox");
        var wantKeys = stores == null || stores.Contains("keys");
        var removedMessages = 0;
        var removedKeys = 0;
        lock (gate)
        {
            if (wantMail)
            {
                var box = Load(mailbox);
                removedMessages = box.Messages.Count;
                var dir = MailboxDir(mailbox);
                if (Directory.Exists(dir))
                {
                    Directory.Delete(dir, recursive: true);
                }
            }

            if (wantKeys)
            {
                var all = LoadKeys();
                removedKeys = all.RemoveAll(row => string.Equals(row.Wallet, owner, StringComparison.OrdinalIgnoreCase));
                SaveKeys(all);
            }
        }

        return new { messages = removedMessages, keys = removedKeys };
    }

    public bool RevokeKey(string wallet, string id)
    {
        var owner = MailAddress.NormalizeWallet(wallet) ?? "";
        lock (gate)
        {
            var all = LoadKeys();
            var removed = all.RemoveAll(row =>
                string.Equals(row.Id, id, StringComparison.OrdinalIgnoreCase) &&
                string.Equals(row.Wallet, owner, StringComparison.OrdinalIgnoreCase));
            if (removed == 0)
            {
                return false;
            }

            SaveKeys(all);
            return true;
        }
    }

    public async Task<string> SendAsync(string fromWallet, string toAddress, string subject, string text, CancellationToken cancellationToken)
    {
        var to = MailAddress.ParseDestination(toAddress, out var local);
        if (to == null)
        {
            throw new InvalidOperationException("Use an email address, or a wallet @" + Domain + ".");
        }

        if ((subject ?? "").IndexOfAny(['\r', '\n']) >= 0)
        {
            throw new InvalidOperationException("The subject cannot contain a line break.");
        }

        if ((text ?? "").Length > 1_000_000)
        {
            throw new InvalidOperationException("That message is too long.");
        }

        var from = MailAddress.Mailbox(fromWallet);
        var message = new MimeMessage();
        message.From.Add(new MailboxAddress("", from));
        message.To.Add(new MailboxAddress("", to));
        message.Subject = subject ?? "";
        message.Date = DateTimeOffset.UtcNow;
        message.MessageId = Guid.NewGuid().ToString("N") + "@" + Domain;
        message.Body = new TextPart("plain") { Text = text ?? "" };
        if (!local)
        {
            await OutboundMail.SendAsync(fromWallet, message, cancellationToken).ConfigureAwait(false);
        }

        using var stream = new MemoryStream();
        message.WriteTo(stream);
        var raw = stream.ToArray();
        if (local)
        {
            SaveIncoming(to, message, raw, "inbox", true);
        }

        SaveIncoming(from, message, raw, "sent", false);
        return local ? "local" : "smtp";
    }

    public IReadOnlyList<MailIndexEntry> ImapFolder(string mailbox, string folder)
    {
        lock (gate)
        {
            var box = Load(Normalize(mailbox));
            var next = 1;
            foreach (var item in box.Messages)
            {
                if (item.Uid >= next)
                {
                    next = item.Uid + 1;
                }
            }

            var changed = false;
            foreach (var item in box.Messages)
            {
                if (item.Uid <= 0)
                {
                    item.Uid = next++;
                    changed = true;
                }
            }

            if (changed)
            {
                Save(box);
            }

            return box.Messages
                .Where(item => string.Equals(item.Folder, folder, StringComparison.OrdinalIgnoreCase))
                .OrderBy(item => item.Uid)
                .Select(CloneMail)
                .ToArray();
        }
    }

    public byte[]? ReadRaw(string mailbox, string id)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            return null;
        }

        var address = Normalize(mailbox);
        lock (gate)
        {
            var box = Load(address);
            var entry = box.Messages.FirstOrDefault(item => string.Equals(item.Id, id, StringComparison.OrdinalIgnoreCase));
            if (entry == null || string.IsNullOrWhiteSpace(entry.BlobName))
            {
                return null;
            }

            var blobPath = Path.Combine(MailboxDir(address), "blobs", entry.BlobName);
            if (!File.Exists(blobPath))
            {
                return null;
            }

            return crypto.Decrypt(File.ReadAllBytes(blobPath));
        }
    }

    public void SetUnread(string mailbox, string id, bool unread)
    {
        var address = Normalize(mailbox);
        lock (gate)
        {
            var box = Load(address);
            var entry = box.Messages.FirstOrDefault(item => string.Equals(item.Id, id, StringComparison.OrdinalIgnoreCase));
            if (entry == null || entry.Unread == unread)
            {
                return;
            }

            entry.Unread = unread;
            Save(box);
        }
    }

    public MailIndexEntry SaveIncoming(string mailbox, MimeMessage message, byte[] raw)
    {
        return SaveIncoming(mailbox, message, raw, "inbox", true);
    }

    public MailIndexEntry SaveIncoming(string mailbox, MimeMessage message, byte[] raw, string folder, bool unread)
    {
        var address = Normalize(mailbox);
        if (!Owns(address))
        {
            throw new InvalidOperationException("Root mail only accepts a wallet address @" + Domain + ".");
        }

        var entry = new MailIndexEntry
        {
            Id = Guid.NewGuid().ToString("N"),
            Folder = string.IsNullOrWhiteSpace(folder) ? "inbox" : folder.Trim().ToLowerInvariant(),
            From = message.From.Mailboxes.FirstOrDefault()?.Address ?? "",
            To = message.To.Mailboxes.Select(item => item.Address).Where(item => item.Length > 0).ToList(),
            Subject = message.Subject ?? "",
            ReceivedUtc = DateTimeOffset.UtcNow,
            Size = raw.Length,
            Unread = unread,
            BlobName = ""
        };
        if (entry.To.Count == 0)
        {
            entry.To.Add(address);
        }

        var blob = crypto.Encrypt(raw);
        lock (gate)
        {
            var box = Load(address);
            var blobName = entry.Id + ".bin";
            var blobPath = Path.Combine(MailboxDir(address), "blobs", blobName);
            Directory.CreateDirectory(Path.GetDirectoryName(blobPath)!);
            File.WriteAllBytes(blobPath, blob);
            entry.BlobName = blobName;
            box.Messages.Add(entry);
            Save(box);
        }

        return entry;
    }

    public IReadOnlyList<string> Mailboxes()
    {
        lock (gate)
        {
            var dir = Path.Combine(RootPath, "mailboxes");
            if (!Directory.Exists(dir))
            {
                return Array.Empty<string>();
            }

            return Directory.GetDirectories(dir)
                .Select(path => Path.GetFileName(path) ?? "")
                .Where(name => name.Length > 0)
                .OrderBy(name => name, StringComparer.Ordinal)
                .ToArray();
        }
    }

    public IReadOnlyList<MailIndexEntry> List(string? mailbox, string? folder)
    {
        var address = Normalize(mailbox);
        lock (gate)
        {
            var box = Load(address);
            IEnumerable<MailIndexEntry> items = box.Messages;
            if (!string.IsNullOrWhiteSpace(folder))
            {
                items = items.Where(item => string.Equals(item.Folder, folder, StringComparison.OrdinalIgnoreCase));
            }

            return items
                .OrderByDescending(item => item.ReceivedUtc)
                .Select(ClonePublic)
                .ToArray();
        }
    }

    public MailReadResult? Read(string? mailbox, string id)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            return null;
        }

        var address = Normalize(mailbox);
        MailIndexEntry? entry;
        byte[] blob;
        lock (gate)
        {
            var box = Load(address);
            entry = box.Messages.FirstOrDefault(item => string.Equals(item.Id, id, StringComparison.OrdinalIgnoreCase));
            if (entry == null || string.IsNullOrWhiteSpace(entry.BlobName))
            {
                return null;
            }

            var blobPath = Path.Combine(MailboxDir(address), "blobs", entry.BlobName);
            if (!File.Exists(blobPath))
            {
                return null;
            }

            blob = File.ReadAllBytes(blobPath);
        }

        var raw = crypto.Decrypt(blob);
        using var stream = new MemoryStream(raw, writable: false);
        var message = MimeMessage.Load(stream);
        return new MailReadResult
        {
            Id = entry.Id,
            Folder = entry.Folder,
            From = entry.From,
            To = entry.To,
            Subject = entry.Subject,
            ReceivedUtc = entry.ReceivedUtc,
            Size = entry.Size,
            Text = message.TextBody ?? "",
            Html = message.HtmlBody ?? "",
            Encrypted = true
        };
    }

    public int Count(string mailbox, string folder)
    {
        return List(mailbox, folder).Count;
    }

    private void EnsureMailbox(string address)
    {
        lock (gate)
        {
            var box = Load(address);
            Save(box);
        }
    }

    private MailboxFile Load(string address)
    {
        var path = IndexPath(address);
        Directory.CreateDirectory(MailboxDir(address));
        Directory.CreateDirectory(Path.Combine(MailboxDir(address), "blobs"));
        if (!File.Exists(path))
        {
            return new MailboxFile { Address = address };
        }

        var json = File.ReadAllText(path);
        var box = JsonSerializer.Deserialize<MailboxFile>(json, JsonOptions);
        if (box == null)
        {
            throw new InvalidOperationException("Mailbox index is unreadable: " + path);
        }

        box.Address = address;
        box.Messages ??= new List<MailIndexEntry>();
        return box;
    }

    private void Save(MailboxFile box)
    {
        var path = IndexPath(box.Address);
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(box, JsonOptions));
        File.Move(tmp, path, overwrite: true);
    }

    private string MailboxDir(string address)
    {
        return Path.Combine(RootPath, "mailboxes", address);
    }

    private string IndexPath(string address)
    {
        return Path.Combine(MailboxDir(address), "index.json");
    }

    private string KeysPath => Path.Combine(RootPath, "api-keys.json");

    private static string Bearer(string? header)
    {
        if (string.IsNullOrWhiteSpace(header))
        {
            return "";
        }

        var value = header.Trim();
        if (value.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            value = value.Substring(7).Trim();
        }

        return value;
    }

    private bool TryApiKey(string secret, out string wallet)
    {
        wallet = "";
        if (!secret.StartsWith("rm_", StringComparison.Ordinal) || secret.Length < 16)
        {
            return false;
        }

        var hashBytes = Encoding.UTF8.GetBytes(HashSecret(secret));
        lock (gate)
        {
            foreach (var row in LoadKeys())
            {
                if (row.ExpiresUtc <= DateTimeOffset.UtcNow)
                {
                    continue;
                }

                var given = Encoding.UTF8.GetBytes(row.Hash ?? "");
                if (given.Length != hashBytes.Length || !CryptographicOperations.FixedTimeEquals(given, hashBytes))
                {
                    continue;
                }

                var owner = MailAddress.NormalizeWallet(row.Wallet);
                if (owner == null)
                {
                    return false;
                }

                wallet = owner;
                return true;
            }
        }

        return false;
    }

    private List<MailApiKeyRecord> LoadKeys()
    {
        if (!File.Exists(KeysPath))
        {
            return new List<MailApiKeyRecord>();
        }

        var json = File.ReadAllText(KeysPath);
        return JsonSerializer.Deserialize<List<MailApiKeyRecord>>(json, JsonOptions) ?? new List<MailApiKeyRecord>();
    }

    private void SaveKeys(List<MailApiKeyRecord> keys)
    {
        File.WriteAllText(KeysPath, JsonSerializer.Serialize(keys, JsonOptions));
    }

    private static string HashSecret(string secret)
    {
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(secret))).ToLowerInvariant();
    }

    private static string Normalize(string? address)
    {
        var value = MailAddress.ParseMailbox(address);
        if (value == null)
        {
            throw new InvalidOperationException("Use a wallet address @" + Domain + ".");
        }

        return value;
    }

    private static MailIndexEntry ClonePublic(MailIndexEntry entry)
    {
        return new MailIndexEntry
        {
            Id = entry.Id,
            Folder = entry.Folder,
            From = entry.From,
            To = entry.To.ToList(),
            Subject = entry.Subject,
            ReceivedUtc = entry.ReceivedUtc,
            Size = entry.Size,
            Unread = entry.Unread
        };
    }

    private static MailIndexEntry CloneMail(MailIndexEntry entry)
    {
        return new MailIndexEntry
        {
            Id = entry.Id,
            Folder = entry.Folder,
            From = entry.From,
            To = entry.To.ToList(),
            Subject = entry.Subject,
            ReceivedUtc = entry.ReceivedUtc,
            Size = entry.Size,
            Unread = entry.Unread,
            Uid = entry.Uid
        };
    }
}

internal sealed class MailApiKeyRecord
{
    public string Id { get; set; } = "";
    public string Wallet { get; set; } = "";
    public string Hash { get; set; } = "";
    public string Prefix { get; set; } = "";
    public DateTimeOffset CreatedUtc { get; set; }
    public DateTimeOffset ExpiresUtc { get; set; }
}

internal sealed class MailApiKeyPublic
{
    public string Id { get; set; } = "";
    public string Prefix { get; set; } = "";
    public DateTimeOffset CreatedUtc { get; set; }
    public DateTimeOffset ExpiresUtc { get; set; }
    public bool Expired { get; set; }

    public static MailApiKeyPublic From(MailApiKeyRecord row)
    {
        return new MailApiKeyPublic
        {
            Id = row.Id,
            Prefix = row.Prefix,
            CreatedUtc = row.CreatedUtc,
            ExpiresUtc = row.ExpiresUtc,
            Expired = row.ExpiresUtc <= DateTimeOffset.UtcNow
        };
    }
}

internal sealed class MailApiKeyCreated
{
    public string Secret { get; set; } = "";
    public string Id { get; set; } = "";
    public string Prefix { get; set; } = "";
    public DateTimeOffset ExpiresUtc { get; set; }
}

internal sealed class MailReadResult
{
    public string Id { get; set; } = "";
    public string Folder { get; set; } = "";
    public string From { get; set; } = "";
    public List<string> To { get; set; } = new();
    public string Subject { get; set; } = "";
    public DateTimeOffset ReceivedUtc { get; set; }
    public int Size { get; set; }
    public string Text { get; set; } = "";
    public string Html { get; set; } = "";
    public bool Encrypted { get; set; }
}
