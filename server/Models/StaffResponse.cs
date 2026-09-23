namespace ShiftMate.Server.Models;

public class StaffResponse
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    // True for the Admin auth-role account, which can't be deactivated.
    public bool IsAdmin { get; set; }
}
