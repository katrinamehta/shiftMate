using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Data;
using ShiftMate.Server.Options;
using ShiftMate.Server.Services;

var builder = WebApplication.CreateBuilder(args);

const string ClientCorsPolicy = "ClientCorsPolicy";

// Add services to the container.

builder.Services.AddControllers()
    .AddJsonOptions(options =>
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.Configure<RestaurantOptions>(
    builder.Configuration.GetSection(RestaurantOptions.SectionName));

builder.Services.AddIdentityCore<IdentityUser>(options =>
    {
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(5);
        options.Lockout.AllowedForNewUsers = true;
    })
    .AddRoles<IdentityRole>()
    .AddSignInManager()
    .AddEntityFrameworkStores<AppDbContext>();

builder.Services
    .AddAuthentication(IdentityConstants.ApplicationScheme)
    .AddIdentityCookies();

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "ShiftMate.Auth";
    options.Cookie.HttpOnly = true;
    // Client and server share a site (localhost) but differ by port during local
    // dev and Docker Compose, both of which run over plain HTTP — SameSite=None
    // would require Secure, which browsers won't send over HTTP. Lax still works
    // for same-site cross-port fetch/XHR with credentials.
    options.Cookie.SameSite = SameSiteMode.Lax;
    // Outside Development there's no plain-HTTP constraint, so require the
    // cookie be sent only over HTTPS.
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest
        : CookieSecurePolicy.Always;
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.SlidingExpiration = true;

    // No client login page exists yet — return status codes instead of
    // redirecting, so the API behaves correctly for curl/manual testing and for
    // the SPA once it's built.
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };

    // Replaces Identity's default (SecurityStampValidator alone): rejects a
    // revoked session on the very next request, then defers to the default
    // validator for periodic claim refreshes.
    options.Events.OnValidatePrincipal = ActiveSessionValidator.ValidatePrincipalAsync;
});

builder.Services.Configure<SecurityStampValidatorOptions>(options =>
{
    // Revocation (deactivation, password change) is enforced on every request
    // by ActiveSessionValidator. This interval only governs how often the
    // cookie's claims — e.g. a granted or removed Admin role — are refreshed.
    options.ValidationInterval = TimeSpan.FromSeconds(30);
});

builder.Services.AddAuthorization();

builder.Services.AddProblemDetails();

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    if (builder.Environment.IsProduction())
    {
        // Applies to every endpoint, partitioned per client IP, so one
        // abusive/misbehaving client can't degrade the API for everyone else.
        // Scoped to Production only so local dev and the Playwright E2E suite
        // (which can fire many requests back-to-back) aren't throttled.
        options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 100,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));
    }

    // The policy is always registered (EnableRateLimiting("login") on the
    // controller would throw if it weren't), but only actually throttles in
    // Production — same scoping as the global limiter above, and for the same
    // reason: local dev and the Playwright E2E suite can fire many login
    // requests back-to-back and shouldn't be throttled.
    options.AddFixedWindowLimiter("login", opt =>
    {
        opt.PermitLimit = builder.Environment.IsProduction() ? 5 : int.MaxValue;
        opt.Window = TimeSpan.FromMinutes(1);
        opt.QueueLimit = 0;
    });
});

builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<StaffService>();
builder.Services.AddScoped<ShiftService>();

builder.Services.AddHealthChecks()
    .AddNpgSql(builder.Configuration.GetConnectionString("DefaultConnection")!);

builder.Services.AddCors(options =>
{
    options.AddPolicy(ClientCorsPolicy, policy =>
    {
        policy.WithOrigins(builder.Configuration["Cors:ClientOrigin"]!)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
else
{
    app.UseHsts();
}

// An opaque problem-details 500 in every environment, including Development:
// this is an API with no server-rendered page for a human to read the
// framework's own developer exception page on, so there's no audience for
// leaking exception details to the client. Full details still reach the
// server's own console/log output (see the exception logged just above this
// middleware's response in the terminal running `dotnet run`).
app.UseExceptionHandler();

app.UseCors(ClientCorsPolicy);

app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapHealthChecks("/health");

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();

    if (builder.Configuration.GetValue<bool>("SeedDemoData"))
    {
        await SeedData.SeedAsync(scope.ServiceProvider);
    }
}

app.Run();

// Exposes the top-level statements' generated Program class to
// Microsoft.AspNetCore.Mvc.Testing's WebApplicationFactory<Program> in
// server.Tests, which otherwise has no accessible type to reference.
public partial class Program;
