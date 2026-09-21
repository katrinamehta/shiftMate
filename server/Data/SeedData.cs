using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Data;

// Not invoked anywhere yet. Intended future call site (before app.Run()):
//   using var scope = app.Services.CreateScope();
//   await SeedData.SeedAsync(scope.ServiceProvider);
public static class SeedData
{
    private const string AdminEmail = "manager@shiftmate.com";
    private const string AdminPassword = "Admin123!";

    public static async Task SeedAsync(IServiceProvider services)
    {
        var userManager = services.GetRequiredService<UserManager<IdentityUser>>();
        var db = services.GetRequiredService<AppDbContext>();

        var adminUser = await userManager.FindByEmailAsync(AdminEmail);
        if (adminUser is null)
        {
            adminUser = new IdentityUser
            {
                UserName = AdminEmail,
                Email = AdminEmail,
                EmailConfirmed = true
            };

            var result = await userManager.CreateAsync(adminUser, AdminPassword);
            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Failed to seed admin user: {string.Join(", ", result.Errors.Select(e => e.Description))}");
            }
        }

        var staffExists = await db.Staff.AnyAsync(s => s.IdentityUserId == adminUser.Id);
        if (!staffExists)
        {
            db.Staff.Add(new Staff
            {
                Name = "Restaurant Manager",
                Role = StaffRole.Manager,
                PhoneNumber = "555-000-0000",
                IsActive = true,
                IdentityUserId = adminUser.Id
            });
            await db.SaveChangesAsync();
        }
    }
}
