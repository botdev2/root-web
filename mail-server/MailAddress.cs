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
}
