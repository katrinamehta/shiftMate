using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ShiftMate.Server.Data;

namespace ShiftMate.Server.Services;

// Runs on every request that carries the auth cookie. Identity's built-in
// SecurityStampValidator only re-checks the stamp once per ValidationInterval,
// so a revoked session (deactivation, password change) would stay usable for up
// to that long. This check is one small query per request, which a
// single-restaurant app can easily afford, and rejects the cookie immediately.
public static class ActiveSessionValidator
{
    public static async Task ValidatePrincipalAsync(CookieValidatePrincipalContext context)
    {
        if (!await IsSessionCurrentAsync(context))
        {
            context.RejectPrincipal();
            await context.HttpContext.SignOutAsync(IdentityConstants.ApplicationScheme);
            return;
        }

        // Still delegate to Identity's validator, which refreshes the cookie's
        // claims (e.g. an added/removed Admin role) once per ValidationInterval.
        await SecurityStampValidator.ValidatePrincipalAsync(context);
    }

    private static async Task<bool> IsSessionCurrentAsync(CookieValidatePrincipalContext context)
    {
        var services = context.HttpContext.RequestServices;
        var claimTypes = services.GetRequiredService<IOptions<IdentityOptions>>().Value.ClaimsIdentity;

        var userId = context.Principal?.FindFirstValue(claimTypes.UserIdClaimType);
        var cookieStamp = context.Principal?.FindFirstValue(claimTypes.SecurityStampClaimType);
        if (userId is null || cookieStamp is null)
        {
            return false;
        }

        // Checking IsActive as well as the stamp means a deactivated staff member
        // is locked out even if their stamp somehow wasn't rotated (e.g. the row
        // was changed directly in the database).
        var db = services.GetRequiredService<AppDbContext>();
        var account = await db.Staff
            .AsNoTracking()
            .Where(s => s.IdentityUserId == userId)
            .Select(s => new { s.IsActive, s.IdentityUser!.SecurityStamp })
            .SingleOrDefaultAsync(context.HttpContext.RequestAborted);

        return account is { IsActive: true } && account.SecurityStamp == cookieStamp;
    }
}
