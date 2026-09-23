namespace ShiftMate.Server.Models;

public class DeactivateStaffResult
{
    public bool Succeeded { get; private init; }
    public StaffResponse? Staff { get; private init; }
    public bool StaffNotFound { get; private init; }
    public bool IsAdmin { get; private init; }

    public static DeactivateStaffResult Success(StaffResponse staff) =>
        new() { Succeeded = true, Staff = staff };

    public static DeactivateStaffResult NotFound() =>
        new() { Succeeded = false, StaffNotFound = true };

    public static DeactivateStaffResult IsAdminAccount() =>
        new() { Succeeded = false, IsAdmin = true };
}
