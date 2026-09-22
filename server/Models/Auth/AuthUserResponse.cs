namespace ShiftMate.Server.Models.Auth;

public class AuthUserResponse
{
    public string Email { get; set; } = string.Empty;
    public string StaffName { get; set; } = string.Empty;
    public IList<string> Roles { get; set; } = new List<string>();
}
