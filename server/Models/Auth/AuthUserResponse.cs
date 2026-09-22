using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Models.Auth;

public class AuthUserResponse
{
    public int StaffId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;

    // Controls what the user can access.
    public Role AccessRole { get; set; }

    // The staff member's job title. Never grants Admin access.
    public StaffRole JobRole { get; set; }
}
