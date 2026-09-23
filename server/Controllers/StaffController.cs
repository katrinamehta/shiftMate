using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Controllers;

[ApiController]
[Route("api/staff")]
[Authorize(Roles = nameof(Role.Admin))]
public class StaffController(StaffService staffService) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? search, [FromQuery] string? role, CancellationToken cancellationToken)
    {
        // Bound to HttpContext.RequestAborted, so the query is cancelled when the
        // client aborts (e.g. the Staff page superseding a search as the user types).
        var staff = await staffService.ListStaffAsync(search, role, cancellationToken);
        return staff is null
            ? BadRequest(new { error = "Role must be one of: Server, Cook, Manager." })
            : Ok(staff);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateStaffRequest request)
    {
        var result = await staffService.CreateStaffAsync(request);
        if (result.Succeeded)
        {
            return StatusCode(StatusCodes.Status201Created, result.Staff);
        }
        if (result.EmailAlreadyRegistered)
        {
            return Conflict(new { error = "Email already registered." });
        }
        return BadRequest(new { errors = result.Errors });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateStaffRequest request)
    {
        var result = await staffService.UpdateStaffAsync(id, request);
        if (result.Succeeded)
        {
            return Ok(result.Staff);
        }
        if (result.StaffNotFound)
        {
            return NotFound(new { error = "Staff member not found." });
        }
        if (result.EmailAlreadyRegistered)
        {
            return Conflict(new { error = "Email already registered." });
        }
        return BadRequest(new { errors = result.Errors });
    }

    // A POST rather than DELETE: this is a soft delete that keeps the record.
    [HttpPost("{id:int}/deactivate")]
    public async Task<IActionResult> Deactivate(int id)
    {
        var result = await staffService.DeactivateStaffAsync(id);
        if (result.Succeeded)
        {
            return Ok(result.Staff);
        }
        if (result.IsAdmin)
        {
            return BadRequest(new { error = "The admin account can't be deactivated." });
        }
        return NotFound(new { error = "Staff member not found." });
    }
}
