using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Controllers;

// Mutations stay strictly JSON-bodied ([FromBody] rejects form posts with 415),
// since SameSite=Lax cookies are the only CSRF defense in place.
[ApiController]
[Route("api/shifts")]
[Authorize(Roles = nameof(Role.Admin))]
public class ShiftsController(ShiftService shiftService) : ControllerBase
{
    // weekStart is any date in the wanted week (restaurant time); omit it for
    // the current week. The response echoes the week's Monday.
    [HttpGet]
    public async Task<IActionResult> Week(
        [FromQuery] DateOnly? weekStart, CancellationToken cancellationToken)
    {
        return Ok(await shiftService.GetWeekAsync(weekStart, cancellationToken));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateShiftRequest request)
    {
        var result = await shiftService.CreateShiftAsync(request);
        if (result.Succeeded)
        {
            return StatusCode(StatusCodes.Status201Created, result.Shift);
        }
        if (result.OverlappingStaffName is { } name)
        {
            return Conflict(new { error = $"{name} already has a shift that overlaps this time." });
        }
        return BadRequest(new { errors = result.Errors });
    }
}
