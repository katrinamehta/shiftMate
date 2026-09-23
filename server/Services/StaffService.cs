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
        // Deactivated staff are soft-deleted: kept for their past shifts, but
        // never listed.
        var query = db.Staff.AsNoTracking().Where(s => s.IsActive);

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

        var adminIds = (await userManager.GetUsersInRoleAsync(nameof(Role.Admin)))
            .Select(u => u.Id)
            .ToList();

        return await query
            .OrderBy(s => s.Name)
            .Select(s => new StaffResponse
            {
                Id = s.Id,
                Name = s.Name,
                Email = s.IdentityUser!.Email ?? string.Empty,
                Role = s.Role.ToString(),
                PhoneNumber = s.PhoneNumber,
                IsActive = s.IsActive,
                IsAdmin = adminIds.Contains(s.IdentityUserId)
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

    public async Task<UpdateStaffResult> UpdateStaffAsync(int id, UpdateStaffRequest request)
    {
        var staff = await db.Staff
            .Include(s => s.IdentityUser)
            .SingleOrDefaultAsync(s => s.Id == id);
        // Deactivated staff are soft-deleted, so they can't be edited either.
        if (staff is not { IsActive: true, IdentityUser: { } user })
        {
            return UpdateStaffResult.NotFound();
        }

        var emailOwner = await userManager.FindByEmailAsync(request.Email);
        if (emailOwner is not null && emailOwner.Id != user.Id)
        {
            return UpdateStaffResult.Conflict();
        }

        if (!Enum.TryParse<StaffRole>(request.Role, ignoreCase: true, out var staffRole))
        {
            return UpdateStaffResult.Failed(["Role must be one of: Server, Cook, Manager."]);
        }

        if (!PhoneNumberNormalizer.TryNormalize(request.PhoneNumber, out var phoneNumber))
        {
            return UpdateStaffResult.Failed([PhoneNumberNormalizer.InvalidMessage]);
        }

        // Same reasoning as create: the Identity changes and the Staff row share
        // this AppDbContext, so any failure rolls everything back together.
        using var transaction = await db.Database.BeginTransactionAsync();

        // Assigning Email directly (rather than SetEmailAsync) keeps EmailConfirmed
        // set; UpdateAsync still refreshes NormalizedEmail, which login looks up by.
        user.Email = request.Email;
        var updateResult = await userManager.UpdateAsync(user);
        if (!updateResult.Succeeded)
        {
            return UpdateStaffResult.Failed(updateResult.Errors.Select(e => e.Description));
        }

        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            // No token providers are registered, so ResetPasswordAsync isn't
            // available. AddPasswordAsync runs the password validators, and both
            // calls rotate the SecurityStamp, so the member's existing sessions
            // are rejected at the next validation interval.
            var removeResult = await userManager.RemovePasswordAsync(user);
            if (!removeResult.Succeeded)
            {
                return UpdateStaffResult.Failed(removeResult.Errors.Select(e => e.Description));
            }

            var addResult = await userManager.AddPasswordAsync(user, request.Password);
            if (!addResult.Succeeded)
            {
                return UpdateStaffResult.Failed(addResult.Errors.Select(e => e.Description));
            }
        }

        staff.Name = request.Name;
        staff.Role = staffRole;
        staff.PhoneNumber = phoneNumber;
        await db.SaveChangesAsync();

        await transaction.CommitAsync();

        return UpdateStaffResult.Success(new StaffResponse
        {
            Id = staff.Id,
            Name = staff.Name,
            Email = user.Email ?? string.Empty,
            Role = staff.Role.ToString(),
            PhoneNumber = staff.PhoneNumber,
            IsActive = staff.IsActive,
            IsAdmin = await userManager.IsInRoleAsync(user, nameof(Role.Admin))
        });
    }

    // Soft delete: the Staff row and its past shift assignments are kept, but the
    // member can no longer sign in, is dropped from future shifts, and is hidden
    // from every other staff endpoint.
    public async Task<DeactivateStaffResult> DeactivateStaffAsync(int id)
    {
        var staff = await db.Staff
            .Include(s => s.IdentityUser)
            .SingleOrDefaultAsync(s => s.Id == id);
        if (staff is not { IsActive: true, IdentityUser: { } user })
        {
            return DeactivateStaffResult.NotFound();
        }

        // Gated on the Auth Role, never the StaffRole job title — a "Manager"
        // employee can be deactivated like anyone else.
        if (await userManager.IsInRoleAsync(user, nameof(Role.Admin)))
        {
            return DeactivateStaffResult.IsAdminAccount();
        }

        using var transaction = await db.Database.BeginTransactionAsync();

        staff.IsActive = false;
        await db.SaveChangesAsync();

        // StartTime is stored as UTC, so "future" needs no timezone conversion.
        // Shifts already under way stay assigned, like past ones.
        var now = DateTime.UtcNow;
        await db.Shifts
            .Where(s => s.AssignedStaffId == id && s.StartTime > now)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.AssignedStaffId, (int?)null));

        // Rotating the stamp makes SecurityStampValidator reject any cookie the
        // member already holds at its next check (30s, Program.cs); login itself
        // is blocked by AuthService's IsActive check.
        var stampResult = await userManager.UpdateSecurityStampAsync(user);
        if (!stampResult.Succeeded)
        {
            throw new InvalidOperationException(
                $"Failed to rotate security stamp: {string.Join(", ", stampResult.Errors.Select(e => e.Description))}");
        }

        await transaction.CommitAsync();

        return DeactivateStaffResult.Success(new StaffResponse
        {
            Id = staff.Id,
            Name = staff.Name,
            Email = user.Email ?? string.Empty,
            Role = staff.Role.ToString(),
            PhoneNumber = staff.PhoneNumber,
            IsActive = staff.IsActive,
            IsAdmin = false
        });
    }
}
