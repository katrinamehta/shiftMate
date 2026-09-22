namespace ShiftMate.Server.Models;

public class UpdateStaffResult
{
    public bool Succeeded { get; private init; }
    public StaffResponse? Staff { get; private init; }
    public bool StaffNotFound { get; private init; }
    public bool EmailAlreadyRegistered { get; private init; }
    public IEnumerable<string> Errors { get; private init; } = [];

    public static UpdateStaffResult Success(StaffResponse staff) =>
        new() { Succeeded = true, Staff = staff };

    public static UpdateStaffResult NotFound() =>
        new() { Succeeded = false, StaffNotFound = true };

    public static UpdateStaffResult Conflict() =>
        new() { Succeeded = false, EmailAlreadyRegistered = true };

    public static UpdateStaffResult Failed(IEnumerable<string> errors) =>
        new() { Succeeded = false, Errors = errors };
}
