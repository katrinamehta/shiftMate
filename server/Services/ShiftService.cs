using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ShiftMate.Server.Data;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Enums;
using ShiftMate.Server.Options;

namespace ShiftMate.Server.Services;

public class ShiftService(AppDbContext db, IOptions<RestaurantOptions> restaurantOptions)
{
    private const string DateFormat = "yyyy-MM-dd";
    private const string TimeFormat = "HH:mm";

    // Shifts are stored in UTC, but everything the API accepts or returns —
    // dates, times, week boundaries — is in the restaurant's own timezone.
    private readonly TimeZoneInfo timeZone =
        TimeZoneInfo.FindSystemTimeZoneById(restaurantOptions.Value.TimeZoneId);

    public async Task<WeekScheduleResponse> GetWeekAsync(
        DateOnly? weekStart, CancellationToken cancellationToken = default)
    {
        var monday = StartOfWeek(weekStart ?? Today());
        var startUtc = ToUtc(monday, TimeOnly.MinValue);
        var endUtc = ToUtc(monday.AddDays(7), TimeOnly.MinValue);

        // A shift belongs to the week it starts in, so an overnight shift that
        // crosses into next Monday still shows on this week's Sunday.
        var shifts = await db.Shifts
            .AsNoTracking()
            .Include(s => s.AssignedStaff)
            .Where(s => s.StartTime >= startUtc && s.StartTime < endUtc)
            .OrderBy(s => s.StartTime)
            .ToListAsync(cancellationToken);

        return new WeekScheduleResponse
        {
            WeekStart = monday.ToString(DateFormat, CultureInfo.InvariantCulture),
            Shifts = shifts.Select(ToResponse).ToList()
        };
    }

    // Same week/timezone logic as GetWeekAsync, but scoped to one staff member's
    // own shifts — staffId must come from the authenticated caller, never a
    // query/route parameter (BOLA defense).
    public async Task<WeekScheduleResponse> GetMyWeekAsync(
        int staffId, DateOnly? weekStart, CancellationToken cancellationToken = default)
    {
        var monday = StartOfWeek(weekStart ?? Today());
        var startUtc = ToUtc(monday, TimeOnly.MinValue);
        var endUtc = ToUtc(monday.AddDays(7), TimeOnly.MinValue);

        var shifts = await db.Shifts
            .AsNoTracking()
            .Include(s => s.AssignedStaff)
            .Where(s => s.StartTime >= startUtc && s.StartTime < endUtc && s.AssignedStaffId == staffId)
            .OrderBy(s => s.StartTime)
            .ToListAsync(cancellationToken);

        return new WeekScheduleResponse
        {
            WeekStart = monday.ToString(DateFormat, CultureInfo.InvariantCulture),
            Shifts = shifts.Select(ToResponse).ToList()
        };
    }

    public async Task<CreateShiftResult> CreateShiftAsync(CreateShiftRequest request)
    {
        if (!DateOnly.TryParseExact(request.Date, DateFormat, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var date))
        {
            return CreateShiftResult.Failed("Date must be in the format YYYY-MM-DD.");
        }

        if (!TimeOnly.TryParseExact(request.StartTime, TimeFormat, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var startTime)
            || !TimeOnly.TryParseExact(request.EndTime, TimeFormat, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var endTime))
        {
            return CreateShiftResult.Failed("Start and end times must be in the format HH:mm.");
        }

        if (!Enum.TryParse<StaffRole>(request.Role, ignoreCase: true, out var role))
        {
            return CreateShiftResult.Failed("Role must be one of: Server, Cook, Manager.");
        }

        if (endTime == startTime)
        {
            return CreateShiftResult.Failed("End time must be different from the start time.");
        }

        // An end time earlier than the start is a closing shift that runs past midnight.
        var endDate = endTime < startTime ? date.AddDays(1) : date;

        if (IsInvalidLocalTime(date, startTime) || IsInvalidLocalTime(endDate, endTime))
        {
            return CreateShiftResult.Failed(
                "That time doesn't exist on this date because of the daylight saving change.");
        }

        var startUtc = ToUtc(date, startTime);
        var endUtc = ToUtc(endDate, endTime);

        if (startUtc <= DateTime.UtcNow)
        {
            return CreateShiftResult.Failed("Shifts can't be created in the past.");
        }

        using var transaction = await db.Database.BeginTransactionAsync();

        Staff? assignee = null;
        if (request.AssignedStaffId is { } staffId)
        {
            // Locking the staff row serializes concurrent assignments to the same
            // person, so two overlapping shifts can't both pass the overlap check
            // below. Not composed further, so EF runs the SQL as written.
            assignee = (await db.Staff
                    .FromSql($"SELECT * FROM \"Staff\" WHERE \"Id\" = {staffId} FOR UPDATE")
                    .ToListAsync())
                .SingleOrDefault();

            // Deactivated staff are never offered as assignees, and never accepted.
            if (assignee is not { IsActive: true })
            {
                return CreateShiftResult.Failed("Staff member not found.");
            }

            if (assignee.Role != role)
            {
                return CreateShiftResult.Failed(
                    $"{assignee.Name} is a {assignee.Role}, but this shift needs a {role}.");
            }

            var overlaps = await db.Shifts.AnyAsync(s =>
                s.AssignedStaffId == staffId && s.StartTime < endUtc && s.EndTime > startUtc);
            if (overlaps)
            {
                return CreateShiftResult.Overlap(assignee.Name);
            }
        }

        var shift = new Shift
        {
            StartTime = startUtc,
            EndTime = endUtc,
            RequiredRole = role,
            AssignedStaffId = assignee?.Id,
            AssignedStaff = assignee
        };
        db.Shifts.Add(shift);
        await db.SaveChangesAsync();

        await transaction.CommitAsync();

        return CreateShiftResult.Success(ToResponse(shift));
    }

    public async Task<ShiftMutationResult> UpdateShiftAsync(int id, CreateShiftRequest request)
    {
        var shift = await db.Shifts.SingleOrDefaultAsync(s => s.Id == id);
        if (shift is null)
        {
            return ShiftMutationResult.NotFound();
        }
        if (shift.StartTime <= DateTime.UtcNow)
        {
            return ShiftMutationResult.AlreadyStarted();
        }

        if (!DateOnly.TryParseExact(request.Date, DateFormat, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var date))
        {
            return ShiftMutationResult.Failed("Date must be in the format YYYY-MM-DD.");
        }

        if (!TimeOnly.TryParseExact(request.StartTime, TimeFormat, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var startTime)
            || !TimeOnly.TryParseExact(request.EndTime, TimeFormat, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var endTime))
        {
            return ShiftMutationResult.Failed("Start and end times must be in the format HH:mm.");
        }

        if (!Enum.TryParse<StaffRole>(request.Role, ignoreCase: true, out var role))
        {
            return ShiftMutationResult.Failed("Role must be one of: Server, Cook, Manager.");
        }

        if (endTime == startTime)
        {
            return ShiftMutationResult.Failed("End time must be different from the start time.");
        }

        // An end time earlier than the start is a closing shift that runs past midnight.
        var endDate = endTime < startTime ? date.AddDays(1) : date;

        if (IsInvalidLocalTime(date, startTime) || IsInvalidLocalTime(endDate, endTime))
        {
            return ShiftMutationResult.Failed(
                "That time doesn't exist on this date because of the daylight saving change.");
        }

        var startUtc = ToUtc(date, startTime);
        var endUtc = ToUtc(endDate, endTime);

        if (startUtc <= DateTime.UtcNow)
        {
            return ShiftMutationResult.Failed("Shifts can't be created in the past.");
        }

        using var transaction = await db.Database.BeginTransactionAsync();

        Staff? assignee = null;
        if (request.AssignedStaffId is { } staffId)
        {
            // Locking the staff row serializes concurrent assignments to the same
            // person, so two overlapping shifts can't both pass the overlap check
            // below. Not composed further, so EF runs the SQL as written.
            assignee = (await db.Staff
                    .FromSql($"SELECT * FROM \"Staff\" WHERE \"Id\" = {staffId} FOR UPDATE")
                    .ToListAsync())
                .SingleOrDefault();

            if (assignee is not { IsActive: true })
            {
                return ShiftMutationResult.Failed("Staff member not found.");
            }

            if (assignee.Role != role)
            {
                return ShiftMutationResult.Failed(
                    $"{assignee.Name} is a {assignee.Role}, but this shift needs a {role}.");
            }

            // Excludes this same shift from the overlap check, so keeping (or
            // changing) its own time range doesn't conflict with itself.
            var overlaps = await db.Shifts.AnyAsync(s =>
                s.Id != id && s.AssignedStaffId == staffId && s.StartTime < endUtc && s.EndTime > startUtc);
            if (overlaps)
            {
                return ShiftMutationResult.Overlap(assignee.Name);
            }
        }

        shift.StartTime = startUtc;
        shift.EndTime = endUtc;
        shift.RequiredRole = role;
        shift.AssignedStaffId = assignee?.Id;
        shift.AssignedStaff = assignee;
        await db.SaveChangesAsync();

        await transaction.CommitAsync();

        return ShiftMutationResult.Success(ToResponse(shift));
    }

    // Hard delete — unlike staff, shifts don't carry a "preserve history" concern
    // once the shift record itself is gone.
    public async Task<ShiftActionResult> DeleteShiftAsync(int id)
    {
        var shift = await db.Shifts.SingleOrDefaultAsync(s => s.Id == id);
        if (shift is null)
        {
            return ShiftActionResult.NotFound();
        }
        if (shift.StartTime <= DateTime.UtcNow)
        {
            return ShiftActionResult.AlreadyStarted();
        }

        db.Shifts.Remove(shift);
        await db.SaveChangesAsync();

        return ShiftActionResult.Success();
    }

    public async Task<ShiftMutationResult> AssignShiftAsync(int id, int staffId)
    {
        var shift = await db.Shifts.SingleOrDefaultAsync(s => s.Id == id);
        if (shift is null)
        {
            return ShiftMutationResult.NotFound();
        }
        if (shift.StartTime <= DateTime.UtcNow)
        {
            return ShiftMutationResult.AlreadyStarted();
        }

        using var transaction = await db.Database.BeginTransactionAsync();

        // Same row-locking reasoning as CreateShiftAsync/UpdateShiftAsync.
        var assignee = (await db.Staff
                .FromSql($"SELECT * FROM \"Staff\" WHERE \"Id\" = {staffId} FOR UPDATE")
                .ToListAsync())
            .SingleOrDefault();

        if (assignee is not { IsActive: true })
        {
            return ShiftMutationResult.Failed("Staff member not found.");
        }

        if (assignee.Role != shift.RequiredRole)
        {
            return ShiftMutationResult.Failed(
                $"{assignee.Name} is a {assignee.Role}, but this shift needs a {shift.RequiredRole}.");
        }

        var overlaps = await db.Shifts.AnyAsync(s =>
            s.Id != id && s.AssignedStaffId == staffId
            && s.StartTime < shift.EndTime && s.EndTime > shift.StartTime);
        if (overlaps)
        {
            return ShiftMutationResult.Overlap(assignee.Name);
        }

        shift.AssignedStaffId = assignee.Id;
        shift.AssignedStaff = assignee;
        await db.SaveChangesAsync();

        await transaction.CommitAsync();

        return ShiftMutationResult.Success(ToResponse(shift));
    }

    public async Task<ShiftActionResult> UnassignShiftAsync(int id)
    {
        var shift = await db.Shifts.SingleOrDefaultAsync(s => s.Id == id);
        if (shift is null)
        {
            return ShiftActionResult.NotFound();
        }
        if (shift.StartTime <= DateTime.UtcNow)
        {
            return ShiftActionResult.AlreadyStarted();
        }

        shift.AssignedStaffId = null;
        shift.AssignedStaff = null;
        await db.SaveChangesAsync();

        return ShiftActionResult.Success(ToResponse(shift));
    }

    private ShiftResponse ToResponse(Shift shift)
    {
        var start = TimeZoneInfo.ConvertTimeFromUtc(shift.StartTime, timeZone);
        var end = TimeZoneInfo.ConvertTimeFromUtc(shift.EndTime, timeZone);
        return new ShiftResponse
        {
            Id = shift.Id,
            Date = start.ToString(DateFormat, CultureInfo.InvariantCulture),
            StartTime = start.ToString(TimeFormat, CultureInfo.InvariantCulture),
            EndTime = end.ToString(TimeFormat, CultureInfo.InvariantCulture),
            EndsNextDay = end.Date > start.Date,
            Role = shift.RequiredRole.ToString(),
            AssignedStaffId = shift.AssignedStaffId,
            AssignedStaffName = shift.AssignedStaff?.Name,
            Status = shift.Status
        };
    }

    private DateOnly Today() =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, timeZone));

    private static DateOnly StartOfWeek(DateOnly date) =>
        date.AddDays(-(((int)date.DayOfWeek + 6) % 7));

    private bool IsInvalidLocalTime(DateOnly date, TimeOnly time) =>
        timeZone.IsInvalidTime(date.ToDateTime(time, DateTimeKind.Unspecified));

    private DateTime ToUtc(DateOnly date, TimeOnly time) =>
        TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(time, DateTimeKind.Unspecified), timeZone);
}
