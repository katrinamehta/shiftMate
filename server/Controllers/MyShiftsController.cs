using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Data;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Controllers;

// Read-only, self-scoped schedule for the signed-in staff member. The staff ID
// is always resolved from the authenticated principal below — never accepted
// from the caller — so one employee can't request another's shifts (BOLA
// defense per implementation-plan.md Phase 6 security review notes).
[ApiController]
[Route("api/shifts/mine")]
[Authorize]
public class MyShiftsController(
    ShiftService shiftService, UserManager<IdentityUser> userManager, AppDbContext db) : ControllerBase
{
    // weekStart is any date in the wanted week (restaurant time); omit it for
    // the current week. The response echoes the week's Monday.
    [HttpGet]
    public async Task<IActionResult> Week(
        [FromQuery] DateOnly? weekStart, CancellationToken cancellationToken)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null)
        {
            return Unauthorized();
        }

        var staff = await db.Staff
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.IdentityUserId == user.Id, cancellationToken);
        if (staff is null)
        {
            return NotFound();
        }

        return Ok(await shiftService.GetMyWeekAsync(staff.Id, weekStart, cancellationToken));
    }
}
