using Microsoft.AspNetCore.Identity;
using ShiftMate.Server.Data;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Services;

public class StaffService(
    UserManager<IdentityUser> userManager,
    AppDbContext db)
{
    public async Task<CreateStaffResult> CreateStaffAsync(CreateStaffRequest request)
    {
        if (await userManager.FindByEmailAsync(request.Email) is not null)
        {
            return CreateStaffResult.Conflict();
        }

        if (!Enum.TryParse<StaffRole>(request.Role, ignoreCase: true, out var staffRole))
        {
            return CreateStaffResult.Failed(["Role must be one of: Server, Cook, Manager."]);
        }

        var user = new IdentityUser
        {
            UserName = request.Name,
            Email = request.Email,
            EmailConfirmed = true
        };

        // Wrap Identity user creation and the linked Staff row in one transaction —
        // both share this scoped AppDbContext, so a failure partway through rolls
        // back cleanly instead of leaving an IdentityUser with no Staff record
        // (login and /me both assume that pairing always exists).
        using var transaction = await db.Database.BeginTransactionAsync();

        var createResult = await userManager.CreateAsync(user, request.Password);
        if (!createResult.Succeeded)
        {
            return CreateStaffResult.Failed(createResult.Errors.Select(e => e.Description));
        }

        // Every staff account created here gets the Employee access role — Admin
        // is reserved for the seeded account only. The caller-supplied Role is a
        // job title (Server/Cook/Manager) and must never grant Admin access.
        var roleResult = await userManager.AddToRoleAsync(user, nameof(Role.Employee));
        if (!roleResult.Succeeded)
        {
            return CreateStaffResult.Failed(roleResult.Errors.Select(e => e.Description));
        }

        var staff = new Staff
        {
            Name = request.Name,
            Role = staffRole,
            PhoneNumber = request.PhoneNumber,
            IsActive = true,
            IdentityUserId = user.Id
        };
        db.Staff.Add(staff);
        await db.SaveChangesAsync();

        await transaction.CommitAsync();

        return CreateStaffResult.Success(new StaffResponse
        {
            Id = staff.Id,
            Name = staff.Name,
            Email = user.Email ?? string.Empty,
            Role = staff.Role.ToString(),
            PhoneNumber = staff.PhoneNumber,
            IsActive = staff.IsActive
        });
    }
}
