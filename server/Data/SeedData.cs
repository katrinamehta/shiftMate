using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Models.Enums;
using ShiftMate.Server.Options;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Data;

public static class SeedData
{
    private const string AdminName = "John Doe";
    private const string AdminEmail = "manager@shiftmate.com";
    private const string AdminPassword = "Admin123!";

    private const string EmployeeName = "Jordan Lee";
    private const string EmployeeEmail = "employee@shiftmate.com";
    private const string EmployeePassword = "Employee123!";

    public static async Task SeedAsync(IServiceProvider services)
    {
        var userManager = services.GetRequiredService<UserManager<IdentityUser>>();
        var roleManager = services.GetRequiredService<RoleManager<IdentityRole>>();
        var db = services.GetRequiredService<AppDbContext>();

        foreach (var role in Enum.GetValues<Role>())
        {
            await EnsureRoleAsync(roleManager, role);
        }

        await EnsureStaffAsync(
            userManager,
            db,
            name: AdminName,
            email: AdminEmail,
            password: AdminPassword,
            authRole: Role.Admin,
            staffRole: StaffRole.Manager,
            phoneNumber: "+14165550100");

        var employeeStaff = await EnsureStaffAsync(
            userManager,
            db,
            name: EmployeeName,
            email: EmployeeEmail,
            password: EmployeePassword,
            authRole: Role.Employee,
            staffRole: StaffRole.Server,
            phoneNumber: "+14165550101");

        var restaurantOptions = services.GetRequiredService<IOptions<RestaurantOptions>>();
        await EnsureDemoShiftAsync(db, employeeStaff, restaurantOptions.Value);
    }

    // A single future shift for the demo Employee so a fresh evaluation
    // environment has something to look at in both the admin schedule and
    // "My Shifts". Guarded by checking for any shift already assigned to this
    // staff member (rather than a fixed date) so re-seeding on a later day
    // never produces a second demo shift.
    private static async Task EnsureDemoShiftAsync(AppDbContext db, Staff employeeStaff, RestaurantOptions restaurantOptions)
    {
        var alreadySeeded = await db.Shifts.AnyAsync(s => s.AssignedStaffId == employeeStaff.Id);
        if (alreadySeeded)
        {
            return;
        }

        var timeZone = TimeZoneInfo.FindSystemTimeZoneById(restaurantOptions.TimeZoneId);
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, timeZone));
        // A week out always lands in an upcoming schedule week, regardless of
        // what day the app happens to start on.
        var shiftDate = today.AddDays(7);

        var startUtc = TimeZoneInfo.ConvertTimeToUtc(
            shiftDate.ToDateTime(new TimeOnly(17, 0), DateTimeKind.Unspecified), timeZone);
        var endUtc = TimeZoneInfo.ConvertTimeToUtc(
            shiftDate.ToDateTime(new TimeOnly(22, 0), DateTimeKind.Unspecified), timeZone);

        db.Shifts.Add(new Shift
        {
            StartTime = startUtc,
            EndTime = endUtc,
            RequiredRole = StaffRole.Server,
            AssignedStaffId = employeeStaff.Id
        });
        await db.SaveChangesAsync();
    }

    private static async Task<Staff> EnsureStaffAsync(
        UserManager<IdentityUser> userManager,
        AppDbContext db,
        string name,
        string email,
        string password,
        Role authRole,
        StaffRole staffRole,
        string phoneNumber)
    {
        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
        {
            user = new IdentityUser
            {
                Email = email,
                EmailConfirmed = true
            };
            // Same convention as StaffService.CreateStaffAsync: username = Id.
            user.UserName = user.Id;

            var result = await userManager.CreateAsync(user, password);
            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Failed to seed user '{email}': {string.Join(", ", result.Errors.Select(e => e.Description))}");
            }
        }

        if (!await userManager.IsInRoleAsync(user, authRole.ToString()))
        {
            var roleResult = await userManager.AddToRoleAsync(user, authRole.ToString());
            if (!roleResult.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Failed to assign role '{authRole}' to '{email}': {string.Join(", ", roleResult.Errors.Select(e => e.Description))}");
            }
        }

        var staff = await db.Staff.SingleOrDefaultAsync(s => s.IdentityUserId == user.Id);
        if (staff is null)
        {
            staff = new Staff
            {
                Name = name,
                Role = staffRole,
                PhoneNumber = phoneNumber,
                IsActive = true,
                IdentityUserId = user.Id
            };
            db.Staff.Add(staff);
            await db.SaveChangesAsync();
        }
        else if (!PhoneNumberNormalizer.TryNormalize(staff.PhoneNumber, out _))
        {
            // Repairs rows seeded with an invalid number, which the edit form can't re-save.
            staff.PhoneNumber = phoneNumber;
            await db.SaveChangesAsync();
        }

        return staff;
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
