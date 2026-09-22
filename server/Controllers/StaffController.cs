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
}
