using Nethereum.Signer;

namespace RootMail;

internal static class MailSignature
{
    public static bool Matches(string message, string? signature, string wallet)
    {
        if (string.IsNullOrWhiteSpace(signature) || string.IsNullOrWhiteSpace(wallet))
        {
            return false;
        }

        try
        {
            var signer = new EthereumMessageSigner();
            var recovered = signer.EncodeUTF8AndEcRecover(message, signature.Trim());
            return string.Equals(recovered, wallet, StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }
}
