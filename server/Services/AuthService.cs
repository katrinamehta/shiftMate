using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Data;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;

namespace ShiftMate.Server.Services;

public class AuthService(
    SignInManager<IdentityUser> signInManager,
    UserManager<IdentityUser> userManager,
    AppDbContext db)
{
    public async Task<AuthLoginResult> LoginAsync(string email, string password)
    {
        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
        {
            return AuthLoginResult.Fail();
        }

        // Check the password without establishing a cookie yet, so we never sign
        // in a deactivated staff member even momentarily.
        var passwordCheck = await signInManager.CheckPasswordSignInAsync(
            user, password, lockoutOnFailure: false);
        if (!passwordCheck.Succeeded)
        {
            return AuthLoginResult.Fail();
        }

        var staff = await db.Staff
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.IdentityUserId == user.Id);
        if (staff is null || !staff.IsActive)
        {
            return AuthLoginResult.Fail();
        }

        await signInManager.SignInAsync(user, isPersistent: true);

        return AuthLoginResult.Success(await BuildResponseAsync(user, staff));
    }

    public Task LogoutAsync() => signInManager.SignOutAsync();

    public async Task<AuthUserResponse?> GetCurrentUserAsync(ClaimsPrincipal principal)
    {
        var user = await userManager.GetUserAsync(principal);
        if (user is null)
        {
            return null;
        }

        var staff = await db.Staff
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.IdentityUserId == user.Id);
        if (staff is null)
        {
            return null;
        }

        return await BuildResponseAsync(user, staff);
    }

    private async Task<AuthUserResponse> BuildResponseAsync(IdentityUser user, Staff staff)
    {
        var roleNames = await userManager.GetRolesAsync(user);

        // Each staff account is assigned exactly one access role (Admin or
        // Employee) — see StaffService.CreateStaffAsync and SeedData. Parse
        // rather than default: Role.Admin is enum value 0, so silently
        // falling back on a missing/invalid role name would grant Admin.
        if (roleNames.FirstOrDefault() is not { } roleName || !Enum.TryParse<Role>(roleName, out var accessRole))
        {
            throw new InvalidOperationException($"Identity user '{user.Id}' has no valid access role assigned.");
        }

        return new AuthUserResponse
        {
            StaffId = staff.Id,
            Name = staff.Name,
            Email = user.Email ?? string.Empty,
            AccessRole = accessRole,
            JobRole = staff.Role
        };
    }
}
