using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Models;

// Times are restaurant-local, so the client can display them without any
// timezone conversion of its own.
public class ShiftResponse
{
    public int Id { get; set; }
    // yyyy-MM-dd the shift starts on.
    public string Date { get; set; } = string.Empty;
    // HH:mm
    public string StartTime { get; set; } = string.Empty;
    public string EndTime { get; set; } = string.Empty;
    public bool EndsNextDay { get; set; }
    public string Role { get; set; } = string.Empty;
    public int? AssignedStaffId { get; set; }
    public string? AssignedStaffName { get; set; }
    // Serialized as its enum member name (e.g. "Assigned") via the global
    // JsonStringEnumConverter configured in Program.cs.
    public ShiftStatus Status { get; set; }
}
