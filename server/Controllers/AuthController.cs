using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AuthService authService) : ControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        var result = await authService.LoginAsync(request.Email, request.Password);
        return result.Succeeded
            ? Ok(result.User)
            : Unauthorized(new { error = "Invalid credentials." });
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout()
    {
        await authService.LogoutAsync();
        return Ok();
    }

    [HttpGet("me")]
    [AllowAnonymous]
    public async Task<IActionResult> Me()
    {
        // Anonymous + always 200: this runs on every page load (including
        // /login) to restore session state, so a signed-out visit is the
        // common case, not an error — a 401 here would show up as a failed
        // request in the browser's network log on every anonymous visit.
        // The client still tells "signed out" (200, null body) apart from a
        // real failure (non-2xx, or the request not completing at all).
        var user = await authService.GetCurrentUserAsync(User);
        return Ok(user);
    }
}
