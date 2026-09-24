using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ShiftMate.Server.Data;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Enums;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Tests;

[Collection(DatabaseCollection.Name)]
public class ShiftServiceTests(DatabaseFixture fixture) : IAsyncLifetime
{
    private IServiceScope scope = null!;
    private ShiftService shiftService = null!;
    private StaffService staffService = null!;
    private AppDbContext db = null!;

    public async Task InitializeAsync()
    {
        await fixture.ResetAsync();
        scope = fixture.Services.CreateScope();
        shiftService = scope.ServiceProvider.GetRequiredService<ShiftService>();
        staffService = scope.ServiceProvider.GetRequiredService<StaffService>();
        db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    }

    public Task DisposeAsync()
    {
        scope.Dispose();
        return Task.CompletedTask;
    }

    [Fact]
    public async Task CreateShift_RejectsEndTimeNotAfterStartTime()
    {
        var request = TestData.FutureShiftRequest(StaffRole.Server, startTime: "10:00", endTime: "10:00");

        var result = await shiftService.CreateShiftAsync(request);

        Assert.False(result.Succeeded);
        Assert.Contains(result.Errors, e => e.Contains("different from the start time"));
    }

    [Fact]
    public async Task CreateShift_RejectsPastDate()
    {
        var pastDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
        var request = new CreateShiftRequest
        {
            Date = pastDate.ToString("yyyy-MM-dd"),
            StartTime = "10:00",
            EndTime = "18:00",
            Role = StaffRole.Server.ToString()
        };

        var result = await shiftService.CreateShiftAsync(request);

        Assert.False(result.Succeeded);
        Assert.Contains(result.Errors, e => e.Contains("past"));
    }

    [Fact]
    public async Task CreateShift_RejectsInactiveAssignee()
    {
        var staff = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server);
        var deactivation = await staffService.DeactivateStaffAsync(staff.Id);
        Assert.True(deactivation.Succeeded);

        var request = TestData.FutureShiftRequest(StaffRole.Server, assignedStaffId: staff.Id);

        var result = await shiftService.CreateShiftAsync(request);

        Assert.False(result.Succeeded);
        Assert.Contains(result.Errors, e => e.Contains("not found"));
    }

    [Fact]
    public async Task CreateShift_RejectsRoleMismatch()
    {
        var cook = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Cook);
        var request = TestData.FutureShiftRequest(StaffRole.Server, assignedStaffId: cook.Id);

        var result = await shiftService.CreateShiftAsync(request);

        Assert.False(result.Succeeded);
        Assert.Contains(result.Errors, e => e.Contains("is a Cook"));
    }

    [Fact]
    public async Task CreateShift_RejectsOverlapForSameStaff()
    {
        var server = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server);
        var first = TestData.FutureShiftRequest(
            StaffRole.Server, assignedStaffId: server.Id, startTime: "10:00", endTime: "18:00");
        var firstResult = await shiftService.CreateShiftAsync(first);
        Assert.True(firstResult.Succeeded);

        var overlapping = TestData.FutureShiftRequest(
            StaffRole.Server, assignedStaffId: server.Id, startTime: "16:00", endTime: "20:00");

        var result = await shiftService.CreateShiftAsync(overlapping);

        Assert.False(result.Succeeded);
        Assert.Equal(server.Name, result.OverlappingStaffName);
    }

    [Fact]
    public async Task CreateShift_AllowsUnassignedShift()
    {
        var request = TestData.FutureShiftRequest(StaffRole.Server);

        var result = await shiftService.CreateShiftAsync(request);

        Assert.True(result.Succeeded);
        Assert.Null(result.Shift!.AssignedStaffId);
        Assert.Equal(ShiftStatus.Unassigned, result.Shift.Status);
    }

    [Fact]
    public async Task CreateShift_AllowsValidAssignment()
    {
        var server = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server);
        var request = TestData.FutureShiftRequest(StaffRole.Server, assignedStaffId: server.Id);

        var result = await shiftService.CreateShiftAsync(request);

        Assert.True(result.Succeeded);
        Assert.Equal(server.Id, result.Shift!.AssignedStaffId);
        Assert.Equal(ShiftStatus.Assigned, result.Shift.Status);

        var persisted = await db.Shifts.AsNoTracking().SingleAsync(s => s.Id == result.Shift.Id);
        Assert.Equal(server.Id, persisted.AssignedStaffId);
    }
}
