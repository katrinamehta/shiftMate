using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ShiftMate.Server.Data;
using ShiftMate.Server.Models.Auth;

namespace ShiftMate.Server.Tests;

// Spins up the real ASP.NET app (Identity, EF Core, raw-SQL row locking and
// all) against the db-test Postgres instance from docker-compose.yml
// (localhost:5434/shiftmate_test) instead of mocking the stack, since the
// service layer relies on Postgres-specific behavior (FOR UPDATE row locks,
// the EndTime > StartTime check constraint) that in-memory providers can't
// exercise. Requires `docker compose up -d db-test` to be running first.
public class DatabaseFixture : WebApplicationFactory<Program>, IAsyncLifetime
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Development (not Testing) so ConfigureApplicationCookie's SecurePolicy
        // stays SameAsRequest — the test client talks plain HTTP, and a
        // Secure-only cookie would never round-trip back on later requests.
        builder.UseEnvironment("Development");

        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] =
                    "Host=localhost;Port=5434;Database=shiftmate_test;Username=shiftmate;Password=shiftmate_dev",
                ["Cors:ClientOrigin"] = "http://localhost:5173",
                ["SeedDemoData"] = "false",
                ["Restaurant:TimeZoneId"] = "America/New_York",
            });
        });
    }

    public async Task InitializeAsync()
    {
        using var scope = Services.CreateScope();

        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync();

        // Roles are global reference data, not per-test state, so they're
        // ensured once here rather than by ResetAsync.
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        foreach (var role in Enum.GetValues<Role>())
        {
            var roleName = role.ToString();
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                await roleManager.CreateAsync(new IdentityRole(roleName));
            }
        }
    }

    // Called before each test (see TestBase) to give every test a clean slate.
    // Deletion order respects FK constraints: Shifts before Staff (Staff is
    // Restrict, not cascade), Staff before AspNetUsers.
    public async Task ResetAsync()
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        await db.Shifts.ExecuteDeleteAsync();
        await db.Staff.ExecuteDeleteAsync();
        await db.Users.ExecuteDeleteAsync();
    }

    async Task IAsyncLifetime.DisposeAsync() => await base.DisposeAsync();
}

[CollectionDefinition(Name)]
public class DatabaseCollection : ICollectionFixture<DatabaseFixture>
{
    public const string Name = "Database";
}
