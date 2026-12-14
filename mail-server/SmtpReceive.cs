using System.Buffers;
using MimeKit;
using SmtpServer;
using SmtpServer.Mail;
using SmtpServer.Protocol;
using SmtpServer.Storage;

namespace RootMail;

internal sealed class RootMessageStore : MessageStore
{
    private readonly MailStore store;

    public RootMessageStore(MailStore store)
    {
        this.store = store;
    }

    public override async Task<SmtpResponse> SaveAsync(
        ISessionContext context,
        IMessageTransaction transaction,
        ReadOnlySequence<byte> buffer,
        CancellationToken cancellationToken)
    {
        try
        {
            if (buffer.Length > 25 * 1024 * 1024)
            {
                return new SmtpResponse(SmtpReplyCode.SizeLimitExceeded, "Message is larger than 25 MB.");
            }

            var raw = buffer.ToArray();
            using var stream = new MemoryStream(raw, writable: false);
            var message = await MimeMessage.LoadAsync(stream, cancellationToken).ConfigureAwait(false);
            var recipients = LocalRecipients(transaction, message);
            if (recipients.Count == 0)
            {
                return SmtpResponse.MailboxUnavailable;
            }

            foreach (var recipient in recipients)
            {
                var saved = store.SaveIncoming(recipient, message, raw);
                Console.WriteLine(
                    "inbox  " + recipient + "  " + saved.Id + "  " + (saved.Subject.Length == 0 ? "(no subject)" : saved.Subject));
            }

            return SmtpResponse.Ok;
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine("store failed: " + ex.Message);
            return new SmtpResponse(SmtpReplyCode.TransactionFailed, "Could not store the message.");
        }
    }

    private List<string> LocalRecipients(IMessageTransaction transaction, MimeMessage message)
    {
        var found = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        void Consider(string? address)
        {
            if (string.IsNullOrWhiteSpace(address) || !store.Owns(address))
            {
                return;
            }

            var normal = address.Trim().ToLowerInvariant();
            if (seen.Add(normal))
            {
                found.Add(normal);
            }
        }

        foreach (var mailbox in transaction.To)
        {
            Consider(mailbox.AsAddress());
        }

        if (found.Count == 0)
        {
            foreach (var mailbox in message.To.Mailboxes)
            {
                Consider(mailbox.Address);
            }
        }

        return found;
    }
}

internal sealed class RootMailboxFilter : IMailboxFilter
{
    private readonly MailStore store;

    public RootMailboxFilter(MailStore store)
    {
        this.store = store;
    }

    public Task<bool> CanAcceptFromAsync(
        ISessionContext context,
        IMailbox from,
        int size,
        CancellationToken cancellationToken)
    {
        return Task.FromResult(true);
    }

    public Task<bool> CanDeliverToAsync(
        ISessionContext context,
        IMailbox to,
        IMailbox from,
        CancellationToken cancellationToken)
    {
        var address = to == null ? "" : to.AsAddress();
        return Task.FromResult(store.Owns(address));
    }
}
