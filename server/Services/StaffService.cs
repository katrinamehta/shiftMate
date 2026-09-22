using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Data;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Services;

public class StaffService(
    UserManager<IdentityUser> userManager,
    AppDbContext db)
{
    // Returns null when roleFilter isn't a valid StaffRole name, so the caller
    // can reject the request rather than silently ignoring the filter.
    public async Task<List<StaffResponse>?> ListStaffAsync(
        string? search, string? roleFilter, CancellationToken cancellationToken = default)
    {
        var query = db.Staff.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(roleFilter))
        {
            if (!Enum.TryParse<StaffRole>(roleFilter, ignoreCase: true, out var role))
            {
                return null;
            }
            query = query.Where(s => s.Role == role);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            // Contains translates to a parameterized strpos/LIKE with wildcards
            // escaped, so user input like "%" or "_" matches literally.
            var term = search.Trim().ToLower();
            query = query.Where(s => s.Name.ToLower().Contains(term));
        }

        return await query
            .OrderByDescending(s => s.IsActive)
            .ThenBy(s => s.Name)
            .Select(s => new StaffResponse
            {
                Id = s.Id,
                Name = s.Name,
                Email = s.IdentityUser!.Email ?? string.Empty,
                Role = s.Role.ToString(),
                PhoneNumber = s.PhoneNumber,
                IsActive = s.IsActive
            })
            .ToListAsync(cancellationToken);
    }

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

        if (!PhoneNumberNormalizer.TryNormalize(request.PhoneNumber, out var phoneNumber))
        {
            return CreateStaffResult.Failed([PhoneNumberNormalizer.InvalidMessage]);
        }

        var user = new IdentityUser
        {
            Email = request.Email,
            EmailConfirmed = true
        };
        // Identity requires a unique username, but nothing in ShiftMate reads it —
        // login is by email and the display name lives on Staff. Using the user's
        // own immutable Id keeps it unique (staff names can repeat) and means an
        // email change never has to be mirrored into the username.
        user.UserName = user.Id;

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
            PhoneNumber = phoneNumber,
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
