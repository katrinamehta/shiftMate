namespace ShiftMate.Server.Models;

// Shared by DeleteShiftAsync and UnassignShiftAsync — actions that don't run the
// full create/edit validation, just the "does it exist, has it started" checks.
public class ShiftActionResult
{
    public bool Succeeded { get; private init; }
    // Populated for Unassign (the updated shift); left null for Delete.
    public ShiftResponse? Shift { get; private init; }
    public bool ShiftNotFound { get; private init; }
    public bool ShiftAlreadyStarted { get; private init; }

    public static ShiftActionResult Success(ShiftResponse? shift = null) =>
        new() { Succeeded = true, Shift = shift };

    public static ShiftActionResult NotFound() =>
        new() { Succeeded = false, ShiftNotFound = true };

    public static ShiftActionResult AlreadyStarted() =>
        new() { Succeeded = false, ShiftAlreadyStarted = true };
}
