using System.Security.Cryptography;
using System.Text;

namespace RootMail;

/// <summary>
/// AES-GCM for message bytes. The 32-byte key is sealed with Windows DPAPI
/// for the current user, so the raw mailbox on disk is ciphertext.
/// </summary>
internal sealed class MailCrypto
{
    private const byte FormatVersion = 1;
    private static readonly byte[] Entropy = "root-mail-v1"u8.ToArray();

    private readonly byte[] key;

    private MailCrypto(byte[] key)
    {
        this.key = key;
    }

    public static MailCrypto Open(string sealedKeyPath)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(sealedKeyPath)!);
        if (OperatingSystem.IsWindows())
        {
            return OpenWindows(sealedKeyPath);
        }

        return OpenPortable(sealedKeyPath);
    }

    private static MailCrypto OpenWindows(string sealedKeyPath)
    {
        if (File.Exists(sealedKeyPath))
        {
            byte[] key;
            try
            {
                key = ProtectedData.Unprotect(File.ReadAllBytes(sealedKeyPath), Entropy, DataProtectionScope.CurrentUser);
            }
            catch (CryptographicException ex)
            {
                throw new InvalidOperationException(
                    "The mail key at " + sealedKeyPath + " could not be unsealed for this Windows user. " + ex.Message,
                    ex);
            }

            if (key.Length != 32)
            {
                throw new InvalidOperationException("The mail key is the wrong length.");
            }

            return new MailCrypto(key);
        }

        var created = new byte[32];
        RandomNumberGenerator.Fill(created);
        var sealedBytes = ProtectedData.Protect(created, Entropy, DataProtectionScope.CurrentUser);
        File.WriteAllBytes(sealedKeyPath, sealedBytes);
        return new MailCrypto(created);
    }

    private static MailCrypto OpenPortable(string sealedKeyPath)
    {
        if (File.Exists(sealedKeyPath))
        {
            var key = File.ReadAllBytes(sealedKeyPath);
            if (key.Length != 32)
            {
                throw new InvalidOperationException("The mail key is the wrong length.");
            }

            return new MailCrypto(key);
        }

        var created = new byte[32];
        RandomNumberGenerator.Fill(created);
        File.WriteAllBytes(sealedKeyPath, created);
        try
        {
            File.SetUnixFileMode(sealedKeyPath, UnixFileMode.UserRead | UnixFileMode.UserWrite);
        }
        catch (PlatformNotSupportedException)
        {
        }

        return new MailCrypto(created);
    }

    public byte[] Encrypt(ReadOnlySpan<byte> plaintext)
    {
        var nonce = new byte[12];
        RandomNumberGenerator.Fill(nonce);
        var cipher = new byte[plaintext.Length];
        var tag = new byte[16];
        using (var aes = new AesGcm(key, tag.Length))
        {
            aes.Encrypt(nonce, plaintext, cipher, tag);
        }

        var output = new byte[1 + nonce.Length + tag.Length + cipher.Length];
        output[0] = FormatVersion;
        nonce.CopyTo(output.AsSpan(1));
        tag.CopyTo(output.AsSpan(1 + nonce.Length));
        cipher.CopyTo(output.AsSpan(1 + nonce.Length + tag.Length));
        return output;
    }

    public byte[] Decrypt(ReadOnlySpan<byte> blob)
    {
        if (blob.Length < 1 + 12 + 16 || blob[0] != FormatVersion)
        {
            throw new InvalidOperationException("This message was not stored by Root mail.");
        }

        var nonce = blob.Slice(1, 12);
        var tag = blob.Slice(13, 16);
        var cipher = blob.Slice(29);
        var plain = new byte[cipher.Length];
        using (var aes = new AesGcm(key, 16))
        {
            aes.Decrypt(nonce, cipher, tag, plain);
        }

        return plain;
    }

    public string IssueToken(string wallet)
    {
        return wallet + "." + Convert.ToHexString(Mac(wallet)).ToLowerInvariant();
    }

    public bool TryReadToken(string token, out string wallet)
    {
        wallet = "";
        var dot = (token ?? "").LastIndexOf('.');
        if (dot <= 0 || dot == token!.Length - 1)
        {
            return false;
        }

        var candidate = MailAddress.NormalizeWallet(token.Substring(0, dot));
        if (candidate == null)
        {
            return false;
        }

        var expected = Convert.ToHexString(Mac(candidate)).ToLowerInvariant();
        var given = token.Substring(dot + 1).Trim().ToLowerInvariant();
        var expectedBytes = Encoding.UTF8.GetBytes(expected);
        var givenBytes = Encoding.UTF8.GetBytes(given);
        if (expectedBytes.Length != givenBytes.Length || !CryptographicOperations.FixedTimeEquals(expectedBytes, givenBytes))
        {
            return false;
        }

        wallet = candidate;
        return true;
    }

    private byte[] Mac(string wallet)
    {
        using var hmac = new HMACSHA256(key);
        return hmac.ComputeHash(Encoding.UTF8.GetBytes("root-mail-session:" + wallet));
    }
}
