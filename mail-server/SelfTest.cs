using MailKit;
using MailKit.Net.Imap;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace RootMail;

internal static class SelfTest
{
    public static async Task<int> Run()
    {
        var root = Path.Combine(Path.GetTempPath(), "root-mail-selftest-" + Guid.NewGuid().ToString("N"));
        var sink = Path.Combine(root, "sink");
        Directory.CreateDirectory(root);
        OutboundMail.SinkDirectory = sink;
        var store = new MailStore(root);
        var from = "0x1111111111111111111111111111111111111111";
        var other = "0x2222222222222222222222222222222222222222";
        store.OpenWallet(from);
        var token = store.IssueToken(from);
        var created = store.CreateKey(from);
        if (!created.Secret.StartsWith("rm_", StringComparison.Ordinal) || created.ExpiresUtc < DateTimeOffset.UtcNow.AddDays(30))
        {
            throw new InvalidOperationException("An API key should last 31 days.");
        }

        if (!store.TryAuthorize("Bearer " + created.Secret, out var keyed) || keyed != from)
        {
            throw new InvalidOperationException("The API key should open the mailbox.");
        }

        if (!store.TryAuthorize("Bearer " + token, out var still) || still != from)
        {
            throw new InvalidOperationException("The wallet session should still open the mailbox.");
        }

        if (!store.RevokeKey(from, created.Id) || store.TryAuthorize("Bearer " + created.Secret, out _))
        {
            throw new InvalidOperationException("A revoked API key should not open the mailbox.");
        }
        var certificate = MailTls.Load(root, "127.0.0.1");
        using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var imap = new ImapServer(store, certificate, 1993);
        var submit = new SmtpSubmit(store, certificate, 1587);
        var imapTask = Task.Run(() => imap.RunAsync(stop.Token));
        var submitTask = Task.Run(() => submit.RunAsync(stop.Token));
        await Task.Delay(300).ConfigureAwait(false);

        var mailbox = MailAddress.Mailbox(from);
        using (var client = new ImapClient())
        {
            client.ServerCertificateValidationCallback = (_, _, _, _) => true;
            client.CheckCertificateRevocation = false;
            await client.ConnectAsync("127.0.0.1", 1993, SecureSocketOptions.SslOnConnect).ConfigureAwait(false);
            await client.AuthenticateAsync(mailbox, token).ConfigureAwait(false);
            await client.Inbox.OpenAsync(MailKit.FolderAccess.ReadWrite).ConfigureAwait(false);
            if (client.Inbox.Count != 0)
            {
                throw new InvalidOperationException("A new inbox should be empty.");
            }

            await client.DisconnectAsync(true).ConfigureAwait(false);
        }

        await store.SendAsync(from, MailAddress.Mailbox(other), "local", "stays here", CancellationToken.None).ConfigureAwait(false);
        using (var smtp = new SmtpClient())
        {
            smtp.ServerCertificateValidationCallback = (_, _, _, _) => true;
            smtp.CheckCertificateRevocation = false;
            await smtp.ConnectAsync("127.0.0.1", 1587, SecureSocketOptions.StartTls).ConfigureAwait(false);
            await smtp.AuthenticateAsync(mailbox, token).ConfigureAwait(false);
            var message = new MimeMessage();
            message.From.Add(MailboxAddress.Parse(mailbox));
            message.To.Add(MailboxAddress.Parse("person@example.com"));
            message.Subject = "outside";
            message.Body = new TextPart("plain") { Text = "left the building" };
            await smtp.SendAsync(message).ConfigureAwait(false);
            await smtp.DisconnectAsync(true).ConfigureAwait(false);
        }

        var sent = store.ImapFolder(mailbox, "sent");
        if (sent.Count != 2)
        {
            throw new InvalidOperationException("Sent should hold the local copy and the outside copy.");
        }

        var inbox = store.ImapFolder(MailAddress.Mailbox(other), "inbox");
        if (inbox.Count != 1)
        {
            throw new InvalidOperationException("The other wallet should have the local message.");
        }

        if (Directory.GetFiles(sink, "*.eml").Length != 1)
        {
            throw new InvalidOperationException("The outside message was not handed to SMTP.");
        }

        using (var client = new ImapClient())
        {
            client.ServerCertificateValidationCallback = (_, _, _, _) => true;
            client.CheckCertificateRevocation = false;
            await client.ConnectAsync("127.0.0.1", 1993, SecureSocketOptions.SslOnConnect).ConfigureAwait(false);
            await client.AuthenticateAsync(mailbox, token).ConfigureAwait(false);
            var sentFolder = await client.GetFolderAsync("Sent").ConfigureAwait(false);
            await sentFolder.OpenAsync(MailKit.FolderAccess.ReadOnly).ConfigureAwait(false);
            if (sentFolder.Count != 2)
            {
                throw new InvalidOperationException("IMAP did not list the sent messages.");
            }

            var first = await sentFolder.GetMessageAsync(0).ConfigureAwait(false);
            var second = await sentFolder.GetMessageAsync(1).ConfigureAwait(false);
            if (string.IsNullOrWhiteSpace(first.Subject) || string.IsNullOrWhiteSpace(second.Subject))
            {
                throw new InvalidOperationException("IMAP did not return the sent envelopes.");
            }

            await client.DisconnectAsync(true).ConfigureAwait(false);
        }

        stop.Cancel();
        Console.WriteLine("self-test ok");
        try
        {
            await Task.WhenAll(imapTask, submitTask).ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
        }

        return 0;
    }
}
