using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography.X509Certificates;
using SmtpServer;

namespace RootMail;

internal static class Program
{
    public static async Task<int> Main(string[] args)
    {
        if (args.Any(arg => string.Equals(arg, "--self-test", StringComparison.OrdinalIgnoreCase)))
        {
            return await SelfTest.Run().ConfigureAwait(false);
        }

        var smtpPort = ReadPort(args, "--smtp", 2525);
        var httpPort = ReadPort(args, "--http", 8787);
        var imapPort = ReadPort(args, "--imap", 0);
        var submitPort = ReadPort(args, "--submit", 0);
        var publicHost = Environment.GetEnvironmentVariable("ROOT_MAIL_PUBLIC_HOST");
        if (string.IsNullOrWhiteSpace(publicHost))
        {
            publicHost = "57.129.151.80";
        }
        var dataRoot = Environment.GetEnvironmentVariable("ROOT_MAIL_DATA");
        if (string.IsNullOrWhiteSpace(dataRoot))
        {
            dataRoot = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "root",
                "data",
                "mail");
        }

        MailStore store;
        try
        {
            store = new MailStore(dataRoot);
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine(ex.Message);
            return 1;
        }

        var messageStore = new RootMessageStore(store);
        var filter = new RootMailboxFilter(store);
        var services = new SmtpServer.ComponentModel.ServiceProvider();
        services.Add(messageStore);
        services.Add(filter);

        var options = new SmtpServerOptionsBuilder()
            .ServerName(MailStore.Domain)
            .Endpoint(endpoint => endpoint
                .Endpoint(new IPEndPoint(IPAddress.Loopback, smtpPort))
                .AllowUnsecureAuthentication(true))
            .Build();

        var smtp = new SmtpServer.SmtpServer(options, services);
        using var stop = new CancellationTokenSource();
        var smtpTask = Task.Run(() => smtp.StartAsync(stop.Token), stop.Token);
        X509Certificate2? certificate = null;
        if (imapPort > 0 || submitPort > 0)
        {
            certificate = MailTls.Load(store.RootPath, publicHost);
        }

        if (imapPort > 0)
        {
            var imap = new ImapServer(store, certificate!, imapPort);
            _ = Task.Run(() => imap.RunAsync(stop.Token), stop.Token);
        }

        if (submitPort > 0)
        {
            var submit = new SmtpSubmit(store, certificate!, submitPort);
            _ = Task.Run(() => submit.RunAsync(stop.Token), stop.Token);
        }
        var smtpReady = await WaitForPortAsync(smtpPort, TimeSpan.FromSeconds(8), smtpTask).ConfigureAwait(false);
        if (!smtpReady)
        {
            stop.Cancel();
            Console.Error.WriteLine(DescribeSmtpFailure(smtpTask, smtpPort));
            TryShutdown(smtp);
            return 1;
        }

        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            Args = Array.Empty<string>(),
            ContentRootPath = AppContext.BaseDirectory
        });
        builder.Logging.SetMinimumLevel(LogLevel.Warning);
        builder.WebHost.UseUrls("http://127.0.0.1:" + httpPort);
        var app = builder.Build();
        app.Use(async (context, next) =>
        {
            var origin = context.Request.Headers.Origin.ToString();
            if (AllowedOrigin(origin))
            {
                context.Response.Headers.AccessControlAllowOrigin = origin;
                context.Response.Headers.AccessControlAllowHeaders = "authorization,content-type";
                context.Response.Headers.AccessControlAllowMethods = "GET,POST,DELETE,OPTIONS";
                context.Response.Headers.Vary = "Origin";
            }

            if (HttpMethods.IsOptions(context.Request.Method))
            {
                context.Response.StatusCode = StatusCodes.Status204NoContent;
                return;
            }

            await next().ConfigureAwait(false);
        });
        app.MapGet("/health", () => Results.Json(new
        {
            ok = true,
            name = "Root Mail",
            domain = MailStore.Domain,
            smtp = "127.0.0.1:" + smtpPort,
            http = "http://127.0.0.1:" + httpPort,
            address = "wallet@" + MailStore.Domain,
            encrypted = true,
            imap = imapPort,
            submit = submitPort,
            host = publicHost
        }));
        app.MapPost("/v1/session", (SessionBody body) =>
        {
            var wallet = MailAddress.NormalizeWallet(body.Address);
            if (wallet == null)
            {
                return Results.BadRequest(new { error = "Use the wallet address that should own this mailbox." });
            }

            var message = MailAddress.LoginMessage(wallet);
            if (!MailSignature.Matches(message, body.Signature, wallet))
            {
                return Results.Json(new { error = "That signature does not match this wallet." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            var mailbox = store.OpenWallet(wallet);
            return Results.Json(new
            {
                token = store.IssueToken(wallet),
                address = wallet,
                mailbox,
                domain = MailStore.Domain
            });
        });
        app.MapGet("/v1/messages", (HttpRequest request, string? folder) =>
        {
            if (!store.TryAuthorize(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            try
            {
                var mailbox = MailAddress.Mailbox(wallet);
                var name = string.IsNullOrWhiteSpace(folder) ? "inbox" : folder;
                return Results.Json(new
                {
                    mailbox,
                    folder = name,
                    messages = store.List(mailbox, name)
                });
            }
            catch (Exception ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        });
        app.MapGet("/v1/messages/{id}", (string id, HttpRequest request) =>
        {
            if (!store.TryAuthorize(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            try
            {
                var message = store.Read(MailAddress.Mailbox(wallet), id);
                return message == null ? Results.NotFound() : Results.Json(message);
            }
            catch (Exception ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        });
        app.MapPost("/v1/send", async (SendBody body, HttpRequest request) =>
        {
            if (!store.TryAuthorize(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            if (string.IsNullOrWhiteSpace(body.Text) && string.IsNullOrWhiteSpace(body.Subject))
            {
                return Results.BadRequest(new { error = "Write a subject or a message." });
            }

            try
            {
                var via = await store.SendAsync(wallet, body.To ?? "", body.Subject ?? "", body.Text ?? "", request.HttpContext.RequestAborted).ConfigureAwait(false);
                return Results.Json(new { ok = true, to = body.To, via });
            }
            catch (Exception ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        });
        app.MapGet("/v1/keys", (HttpRequest request) =>
        {
            if (!store.TrySession(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            return Results.Json(new { keys = store.ListKeys(wallet), days = MailStore.ApiKeyDays });
        });
        app.MapPost("/v1/keys", (HttpRequest request) =>
        {
            if (!store.TrySession(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            try
            {
                var created = store.CreateKey(wallet);
                return Results.Json(new
                {
                    key = created.Secret,
                    id = created.Id,
                    prefix = created.Prefix,
                    expiresAt = created.ExpiresUtc,
                    days = MailStore.ApiKeyDays
                });
            }
            catch (Exception ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        });
        app.MapGet("/v1/account/data", (HttpRequest request) =>
        {
            if (!store.TrySession(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            return Results.Json(store.ReadAccountData(wallet));
        });
        app.MapPost("/v1/account/wipe", async (HttpRequest request) =>
        {
            if (!store.TrySession(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            string[]? stores = null;
            if (request.HasJsonContentType())
            {
                var body = await request.ReadFromJsonAsync<WipeBody>();
                stores = body?.Stores;
            }

            return Results.Json(new { ok = true, removed = store.WipeAccount(wallet, stores) });
        });
        app.MapDelete("/v1/keys/{id}", (string id, HttpRequest request) =>
        {
            if (!store.TrySession(request.Headers.Authorization.ToString(), out var wallet))
            {
                return Results.Json(new { error = "Open the mailbox with your wallet first." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            return store.RevokeKey(wallet, id)
                ? Results.Json(new { ok = true })
                : Results.NotFound();
        });

        app.Lifetime.ApplicationStopping.Register(() =>
        {
            stop.Cancel();
            TryShutdown(smtp);
        });

        try
        {
            await app.StartAsync().ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine("HTTP did not start on 127.0.0.1:" + httpPort + ". " + ex.Message);
            stop.Cancel();
            TryShutdown(smtp);
            return 1;
        }

        WriteServerFile(store.RootPath, smtpPort, httpPort);
        Console.WriteLine("Root mail is up");
        Console.WriteLine("  SMTP   127.0.0.1:" + smtpPort + "   (" + MailStore.Domain + ")");
        Console.WriteLine("  HTTP   http://127.0.0.1:" + httpPort + "/health");
        if (imapPort > 0)
        {
            Console.WriteLine("  IMAP   " + publicHost + ":" + imapPort);
        }

        if (submitPort > 0)
        {
            Console.WriteLine("  Submit " + publicHost + ":" + submitPort);
        }

        Console.WriteLine("  Address  wallet@" + MailStore.Domain);
        Console.WriteLine("  Store  " + store.RootPath);
        if (store.CreatedNewKey)
        {
            Console.WriteLine("  Key    sealed for this Windows user");
        }

        Console.WriteLine("A mailbox is the wallet address @" + MailStore.Domain + ". Messages are encrypted on disk.");
        await app.WaitForShutdownAsync().ConfigureAwait(false);
        try
        {
            await smtpTask.ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
        }

        return 0;
    }

    private static bool AllowedOrigin(string origin)
    {
        if (string.IsNullOrWhiteSpace(origin))
        {
            return false;
        }

        if (string.Equals(origin, "https://useroot.sh", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(origin, "https://www.useroot.sh", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(origin, "https://chat.useroot.sh", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
        {
            return false;
        }

        var host = uri.Host;
        var local = string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase) || host == "127.0.0.1";
        return local && (uri.Scheme == "http" || uri.Scheme == "https");
    }

    private static int ReadPort(string[] args, string flag, int fallback)
    {
        for (var i = 0; i < args.Length - 1; i++)
        {
            if (!string.Equals(args[i], flag, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (int.TryParse(args[i + 1], out var port) && port is > 0 and <= 65535)
            {
                return port;
            }
        }

        return fallback;
    }

    private static async Task<bool> WaitForPortAsync(int port, TimeSpan timeout, Task smtpTask)
    {
        var deadline = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < deadline)
        {
            if (smtpTask.IsFaulted || smtpTask.IsCanceled)
            {
                return false;
            }

            if (PortOpen(port))
            {
                return true;
            }

            await Task.Delay(100).ConfigureAwait(false);
        }

        return PortOpen(port);
    }

    private static bool PortOpen(int port)
    {
        try
        {
            using var client = new TcpClient();
            var connect = client.ConnectAsync(IPAddress.Loopback, port);
            return connect.Wait(200) && client.Connected;
        }
        catch
        {
            return false;
        }
    }

    private static string DescribeSmtpFailure(Task smtpTask, int port)
    {
        if (smtpTask.IsFaulted)
        {
            return "SMTP did not start. " + smtpTask.Exception?.GetBaseException().Message;
        }

        return "SMTP did not bind 127.0.0.1:" + port + ".";
    }

    private static void TryShutdown(SmtpServer.SmtpServer smtp)
    {
        try
        {
            smtp.Shutdown();
        }
        catch
        {
        }
    }

    private static void WriteServerFile(string root, int smtpPort, int httpPort)
    {
        var path = Path.Combine(root, "server.json");
        var json = "{\n" +
                   "  \"name\": \"Root Mail\",\n" +
                   "  \"domain\": \"" + MailStore.Domain + "\",\n" +
                   "  \"smtp\": \"127.0.0.1:" + smtpPort + "\",\n" +
                   "  \"http\": \"http://127.0.0.1:" + httpPort + "\",\n" +
                   "  \"address\": \"wallet@" + MailStore.Domain + "\"\n" +
                   "}\n";
        File.WriteAllText(path, json);
    }
}

internal sealed class SessionBody
{
    public string? Address { get; set; }
    public string? Signature { get; set; }
}

internal sealed class SendBody
{
    public string? To { get; set; }
    public string? Subject { get; set; }
    public string? Text { get; set; }
}

internal sealed class WipeBody
{
    public string[]? Stores { get; set; }
}
