namespace ShiftMate.Server.Models;

public class CreateStaffResult
{
    public bool Succeeded { get; private init; }
    public StaffResponse? Staff { get; private init; }
    public bool EmailAlreadyRegistered { get; private init; }
    public IEnumerable<string> Errors { get; private init; } = [];

    public static CreateStaffResult Success(StaffResponse staff) =>
        new() { Succeeded = true, Staff = staff };

    public static CreateStaffResult Conflict() =>
        new() { Succeeded = false, EmailAlreadyRegistered = true };

    public static CreateStaffResult Failed(IEnumerable<string> errors) =>
        new() { Succeeded = false, Errors = errors };
}
