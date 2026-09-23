using System.ComponentModel.DataAnnotations;

namespace ShiftMate.Server.Models;

// Dates and times are restaurant-local (RestaurantOptions.TimeZoneId), not the
// admin's browser time. They're strings so ShiftService can reject bad input
// with a readable message instead of a JSON deserialization error.
public class CreateShiftRequest
{
    // yyyy-MM-dd
    [Required]
    public string Date { get; set; } = string.Empty;

    // HH:mm, 24-hour. An end earlier than the start ends the next day.
    [Required]
    public string StartTime { get; set; } = string.Empty;

    [Required]
    public string EndTime { get; set; } = string.Empty;

    // One of "Server", "Cook", "Manager" (StaffRole enum name, case-insensitive).
    [Required]
    public string Role { get; set; } = string.Empty;

    // Omit to leave the shift unassigned.
    public int? AssignedStaffId { get; set; }
}
