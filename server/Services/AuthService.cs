using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Data;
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
        // in a deactivated staff member even momentarily. lockoutOnFailure tracks
        // failed attempts here even though sign-in itself happens later below.
        var passwordCheck = await signInManager.CheckPasswordSignInAsync(
            user, password, lockoutOnFailure: true);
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

        return AuthLoginResult.Success(await BuildResponseAsync(user, staff.Name));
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

        return await BuildResponseAsync(user, staff.Name);
    }

    private async Task<AuthUserResponse> BuildResponseAsync(IdentityUser user, string staffName)
    {
        var roles = await userManager.GetRolesAsync(user);
        return new AuthUserResponse
        {
            Email = user.Email ?? string.Empty,
            StaffName = staffName,
            Roles = roles
        };
    }
}
