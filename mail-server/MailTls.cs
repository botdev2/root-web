using System.Net;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace RootMail;

internal static class MailTls
{
    public static X509Certificate2 Load(string root, string publicIp)
    {
        Directory.CreateDirectory(root);
        var path = Path.Combine(root, "mail-tls.pfx");
        var passPath = Path.Combine(root, "mail-tls.pass");
        if (File.Exists(path) && File.Exists(passPath))
        {
            return new X509Certificate2(path, File.ReadAllText(passPath).Trim(), X509KeyStorageFlags.Exportable);
        }

        using var rsa = RSA.Create(2048);
        var request = new CertificateRequest("CN=mail.useroot.sh", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        var names = new SubjectAlternativeNameBuilder();
        names.AddDnsName("mail.useroot.sh");
        names.AddDnsName("useroot.sh");
        names.AddDnsName("localhost");
        names.AddIpAddress(IPAddress.Loopback);
        if (IPAddress.TryParse(publicIp, out var ip))
        {
            names.AddIpAddress(ip);
        }

        request.CertificateExtensions.Add(names.Build());
        request.CertificateExtensions.Add(new X509BasicConstraintsExtension(false, false, 0, false));
        request.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.DigitalSignature | X509KeyUsageFlags.KeyEncipherment, false));
        request.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection { new Oid("1.3.6.1.5.5.7.3.1") }, false));
        var issued = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddYears(2));
        var password = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        File.WriteAllBytes(path, issued.Export(X509ContentType.Pfx, password));
        File.WriteAllText(passPath, password);
        TryPrivate(path);
        TryPrivate(passPath);
        return new X509Certificate2(path, password, X509KeyStorageFlags.Exportable);
    }

    private static void TryPrivate(string path)
    {
        try
        {
            File.SetUnixFileMode(path, UnixFileMode.UserRead | UnixFileMode.UserWrite);
        }
        catch (PlatformNotSupportedException)
        {
        }
    }
}
