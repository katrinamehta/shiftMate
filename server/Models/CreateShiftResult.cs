namespace ShiftMate.Server.Models;

public class CreateShiftResult
{
    public bool Succeeded { get; private init; }
    public ShiftResponse? Shift { get; private init; }
    // Name of the assignee whose existing shift overlaps, when that's why it failed.
    public string? OverlappingStaffName { get; private init; }
    public IEnumerable<string> Errors { get; private init; } = [];

    public static CreateShiftResult Success(ShiftResponse shift) =>
        new() { Succeeded = true, Shift = shift };

    public static CreateShiftResult Overlap(string staffName) =>
        new() { Succeeded = false, OverlappingStaffName = staffName };

    public static CreateShiftResult Failed(params string[] errors) =>
        new() { Succeeded = false, Errors = errors };
}
