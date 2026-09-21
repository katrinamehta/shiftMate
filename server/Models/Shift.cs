using System.ComponentModel.DataAnnotations.Schema;
using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Models;

public class Shift
{
    public int Id { get; set; }

    // Stored as UTC (DateTimeKind.Utc) — Npgsql maps this to "timestamp with time zone".
    // Callers must normalize incoming local times to UTC, and convert through the
    // configured RestaurantOptions.TimeZoneId to interpret "past" correctly.
    public DateTime StartTime { get; set; }
    public DateTime EndTime { get; set; }

    public StaffRole RequiredRole { get; set; }

    public int? AssignedStaffId { get; set; }
    public Staff? AssignedStaff { get; set; }

    [NotMapped]
    public ShiftStatus Status =>
        AssignedStaffId.HasValue ? ShiftStatus.Assigned : ShiftStatus.Unassigned;
}
