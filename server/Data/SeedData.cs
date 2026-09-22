using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Data;

public static class SeedData
{
    private const string AdminName = "John Doe";
    private const string AdminEmail = "manager@shiftmate.com";
    private const string AdminPassword = "Admin123!";

    public static async Task SeedAsync(IServiceProvider services)
    {
        var userManager = services.GetRequiredService<UserManager<IdentityUser>>();
        var roleManager = services.GetRequiredService<RoleManager<IdentityRole>>();
        var db = services.GetRequiredService<AppDbContext>();

        foreach (var role in Enum.GetValues<Role>())
        {
            await EnsureRoleAsync(roleManager, role);
        }

        var adminUser = await userManager.FindByEmailAsync(AdminEmail);
        if (adminUser is null)
        {
            adminUser = new IdentityUser
            {
                Email = AdminEmail,
                EmailConfirmed = true
            };
            // Same convention as StaffService.CreateStaffAsync: username = Id.
            adminUser.UserName = adminUser.Id;

            var result = await userManager.CreateAsync(adminUser, AdminPassword);
            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Failed to seed admin user: {string.Join(", ", result.Errors.Select(e => e.Description))}");
            }
        }

        if (!await userManager.IsInRoleAsync(adminUser, nameof(Role.Admin)))
        {
            var roleResult = await userManager.AddToRoleAsync(adminUser, nameof(Role.Admin));
            if (!roleResult.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Failed to assign admin role: {string.Join(", ", roleResult.Errors.Select(e => e.Description))}");
            }
        }

        var staffExists = await db.Staff.AnyAsync(s => s.IdentityUserId == adminUser.Id);
        if (!staffExists)
        {
            db.Staff.Add(new Staff
            {
                Name = AdminName,
                Role = StaffRole.Manager,
                PhoneNumber = "555-000-0000",
                IsActive = true,
                IdentityUserId = adminUser.Id
            });
            await db.SaveChangesAsync();
        }
    }

    private static async Task EnsureRoleAsync(RoleManager<IdentityRole> roleManager, Role role)
    {
        var roleName = role.ToString();
        if (!await roleManager.RoleExistsAsync(roleName))
        {
            var result = await roleManager.CreateAsync(new IdentityRole(roleName));
            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Failed to seed role '{roleName}': {string.Join(", ", result.Errors.Select(e => e.Description))}");
            }
        }
    }
}
