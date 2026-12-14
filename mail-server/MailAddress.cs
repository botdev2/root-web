using System.Text.RegularExpressions;

namespace RootMail;

internal static class MailAddress
{
    public const string Domain = "useroot.sh";

    private static readonly Regex WalletPattern = new(@"^0x[0-9a-f]{40}$", RegexOptions.Compiled);

    public static string? NormalizeWallet(string? value)
    {
        var text = (value ?? "").Trim().ToLowerInvariant();
        if (!WalletPattern.IsMatch(text))
        {
            return null;
        }

        return text;
    }

    public static string Mailbox(string wallet)
    {
        return wallet + "@" + Domain;
    }

    public static string LoginMessage(string wallet)
    {
        return "Root Mail\n\nOpen " + wallet + "@" + Domain;
    }

    public static string? ParseMailbox(string? value)
    {
        var text = (value ?? "").Trim().ToLowerInvariant();
        var at = text.LastIndexOf('@');
        if (at <= 0 || at == text.Length - 1)
        {
            return null;
        }

        if (!string.Equals(text.Substring(at + 1), Domain, StringComparison.Ordinal))
        {
            return null;
        }

        var wallet = NormalizeWallet(text.Substring(0, at));
        return wallet == null ? null : Mailbox(wallet);
    }

    public static string? ParseDestination(string? value, out bool localMailbox)
    {
        localMailbox = false;
        var text = Unwrap(value);
        if (text == null)
        {
            return null;
        }

        var at = text.IndexOf('@');
        var domain = text.Substring(at + 1);
        if (string.Equals(domain, Domain, StringComparison.Ordinal))
        {
            var wallet = ParseMailbox(text);
            if (wallet == null)
            {
                return null;
            }

            localMailbox = true;
            return wallet;
        }

        return text;
    }

    private static string? Unwrap(string? value)
    {
        var text = (value ?? "").Trim();
        var open = text.LastIndexOf('<');
        var close = text.LastIndexOf('>');
        if (open >= 0 && close > open)
        {
            text = text.Substring(open + 1, close - open - 1).Trim();
        }

        text = text.ToLowerInvariant();
        if (text.Length is < 3 or > 254 || text.IndexOfAny(['\r', '\n', '\0', ' ', '\t']) >= 0)
        {
            return null;
        }

        var at = text.IndexOf('@');
        if (at <= 0 || at != text.LastIndexOf('@'))
        {
            return null;
        }

        var local = text.Substring(0, at);
        var domain = text.Substring(at + 1);
        if (!ValidLocal(local) || !ValidDomain(domain))
        {
            return null;
        }

        return local + "@" + domain;
    }

    private static bool ValidLocal(string value)
    {
        if (value.Length is < 1 or > 64 || value[0] == '.' || value[^1] == '.')
        {
            return false;
        }

        foreach (var ch in value)
        {
            var ok = ch is >= 'a' and <= 'z' || ch is >= '0' and <= '9' || ch is '.' or '_' or '+' or '-';
            if (!ok)
            {
                return false;
            }
        }

        return true;
    }

    private static bool ValidDomain(string value)
    {
        if (value.Length is < 4 or > 253 || !value.Contains('.'))
        {
            return false;
        }

        var labels = value.Split('.');
        if (labels.Length < 2 || labels[^1].Length < 2)
        {
            return false;
        }

        foreach (var label in labels)
        {
            if (label.Length is < 1 or > 63 || label[0] == '-' || label[^1] == '-')
            {
                return false;
            }

            foreach (var ch in label)
            {
                var ok = ch is >= 'a' and <= 'z' || ch is >= '0' and <= '9' || ch == '-';
                if (!ok)
                {
                    return false;
                }
            }
        }

        return true;
    }
}
