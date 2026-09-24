using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ShiftMate.Server.Data;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Auth;
using ShiftMate.Server.Models.Enums;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Tests;

[Collection(DatabaseCollection.Name)]
public class StaffServiceTests(DatabaseFixture fixture) : IAsyncLifetime
{
    private IServiceScope scope = null!;
    private StaffService staffService = null!;
    private ShiftService shiftService = null!;
    private AuthService authService = null!;
    private UserManager<IdentityUser> userManager = null!;
    private AppDbContext db = null!;

    public async Task InitializeAsync()
    {
        await fixture.ResetAsync();
        scope = fixture.Services.CreateScope();
        staffService = scope.ServiceProvider.GetRequiredService<StaffService>();
        shiftService = scope.ServiceProvider.GetRequiredService<ShiftService>();
        authService = scope.ServiceProvider.GetRequiredService<AuthService>();
        userManager = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
        db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    }

    public Task DisposeAsync()
    {
        scope.Dispose();
        return Task.CompletedTask;
    }

    [Fact]
    public async Task CreateStaff_RejectsDuplicateEmail()
    {
        var email = $"dup-{Guid.NewGuid():N}@example.com";
        var first = await staffService.CreateStaffAsync(NewStaffRequest(email));
        Assert.True(first.Succeeded);

        var second = await staffService.CreateStaffAsync(NewStaffRequest(email));

        Assert.False(second.Succeeded);
        Assert.True(second.EmailAlreadyRegistered);
    }

    [Fact]
    public async Task CreateStaff_CreatesStaffAndLinkedIdentityAccountTogether()
    {
        var request = NewStaffRequest();

        var result = await staffService.CreateStaffAsync(request);

        Assert.True(result.Succeeded);

        var staff = await db.Staff.AsNoTracking().SingleAsync(s => s.Id == result.Staff!.Id);
        var user = await userManager.FindByEmailAsync(request.Email);

        Assert.NotNull(user);
        Assert.Equal(user!.Id, staff.IdentityUserId);
        Assert.True(await userManager.IsInRoleAsync(user, nameof(Role.Employee)));
    }

    [Fact]
    public async Task DeactivateStaff_DisablesLoginAndUnassignsFutureShifts()
    {
        var email = $"deactivate-{Guid.NewGuid():N}@example.com";
        var staff = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server, email);

        var futureShift = await shiftService.CreateShiftAsync(
            TestData.FutureShiftRequest(StaffRole.Server, assignedStaffId: staff.Id));
        Assert.True(futureShift.Succeeded);

        var deactivation = await staffService.DeactivateStaffAsync(staff.Id);
        Assert.True(deactivation.Succeeded);

        var login = await authService.LoginAsync(email, TestData.DefaultPassword);
        Assert.False(login.Succeeded);

        var reloadedShift = await db.Shifts.AsNoTracking().SingleAsync(s => s.Id == futureShift.Shift!.Id);
        Assert.Null(reloadedShift.AssignedStaffId);
    }

    [Fact]
    public async Task DeactivateStaff_PreservesPastShiftAssignments()
    {
        var staff = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server);

        // CreateShiftAsync refuses past shifts, so this one is inserted directly
        // to simulate a shift that already happened.
        var pastShift = new Shift
        {
            StartTime = DateTime.UtcNow.AddDays(-1),
            EndTime = DateTime.UtcNow.AddDays(-1).AddHours(4),
            RequiredRole = StaffRole.Server,
            AssignedStaffId = staff.Id
        };
        db.Shifts.Add(pastShift);
        await db.SaveChangesAsync();

        var deactivation = await staffService.DeactivateStaffAsync(staff.Id);
        Assert.True(deactivation.Succeeded);

        var reloaded = await db.Shifts.AsNoTracking().SingleAsync(s => s.Id == pastShift.Id);
        Assert.Equal(staff.Id, reloaded.AssignedStaffId);
    }

    private static CreateStaffRequest NewStaffRequest(string? email = null) => new()
    {
        Email = email ?? $"{Guid.NewGuid():N}@example.com",
        Password = TestData.DefaultPassword,
        Name = "Test Staff",
        PhoneNumber = "416-555-0123",
        Role = StaffRole.Server.ToString()
    };
}
