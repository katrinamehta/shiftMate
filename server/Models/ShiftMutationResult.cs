namespace ShiftMate.Server.Models;

// Shared by UpdateShiftAsync and AssignShiftAsync — both can fail the same ways
// CreateShiftAsync can (validation, overlap), plus two failures unique to acting
// on an existing shift: it doesn't exist, or it's already started.
public class ShiftMutationResult
{
    public bool Succeeded { get; private init; }
    public ShiftResponse? Shift { get; private init; }
    public bool ShiftNotFound { get; private init; }
    public bool ShiftAlreadyStarted { get; private init; }
    // Name of the assignee whose existing shift overlaps, when that's why it failed.
    public string? OverlappingStaffName { get; private init; }
    public IEnumerable<string> Errors { get; private init; } = [];

    public static ShiftMutationResult Success(ShiftResponse shift) =>
        new() { Succeeded = true, Shift = shift };

    public static ShiftMutationResult NotFound() =>
        new() { Succeeded = false, ShiftNotFound = true };

    public static ShiftMutationResult AlreadyStarted() =>
        new() { Succeeded = false, ShiftAlreadyStarted = true };

    public static ShiftMutationResult Overlap(string staffName) =>
        new() { Succeeded = false, OverlappingStaffName = staffName };

    public static ShiftMutationResult Failed(params string[] errors) =>
        new() { Succeeded = false, Errors = errors };
}
