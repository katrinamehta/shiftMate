using System.ComponentModel.DataAnnotations;

namespace ShiftMate.Server.Models;

public class UpdateStaffRequest
{
    [Required, EmailAddress]
    public string Email { get; set; } = string.Empty;

    // Optional: null or blank leaves the current password unchanged.
    public string? Password { get; set; }

    [Required, MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    // Format is validated and normalized to E.164 by StaffService (PhoneNumberNormalizer).
    [Required, MaxLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;

    // One of "Server", "Cook", "Manager" (StaffRole enum name, case-insensitive).
    // This is the staff's job role — it never grants Admin access.
    [Required]
    public string Role { get; set; } = string.Empty;
}
