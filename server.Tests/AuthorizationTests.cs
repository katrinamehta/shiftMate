using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.DependencyInjection;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Enums;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Tests;

// Exercises the real HTTP pipeline (routing, [Authorize], cookie auth) rather
// than calling services directly, since access control is enforced by
// middleware/attributes that a service-level call bypasses entirely.
[Collection(DatabaseCollection.Name)]
public class AuthorizationTests(DatabaseFixture fixture) : IAsyncLifetime
{
    // The server serializes enums as strings (JsonStringEnumConverter registered
    // in Program.cs) — matched here since System.Net.Http.Json's defaults don't
    // pick that up automatically for the client side of a test.
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private IServiceScope scope = null!;

    public async Task InitializeAsync()
    {
        await fixture.ResetAsync();
        scope = fixture.Services.CreateScope();
    }

    public Task DisposeAsync()
    {
        scope.Dispose();
        return Task.CompletedTask;
    }

    [Fact]
    public async Task EmployeeCannotAccessAdminEndpoint()
    {
        var email = $"employee-{Guid.NewGuid():N}@example.com";
        await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server, email);

        using var client = fixture.CreateClient();
        var login = await client.PostAsJsonAsync(
            "/api/auth/login", new { email, password = TestData.DefaultPassword });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);

        var response = await client.GetAsync("/api/staff");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task MyShifts_ReturnsOnlyTheAuthenticatedEmployeesShifts()
    {
        var emailA = $"employee-a-{Guid.NewGuid():N}@example.com";
        var staffA = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server, emailA);
        var staffB = await TestData.CreateStaffAsync(scope.ServiceProvider, StaffRole.Server);

        var shiftService = scope.ServiceProvider.GetRequiredService<ShiftService>();
        var sharedDate = TestData.FutureShiftRequest(StaffRole.Server); // fixes the date used by both

        var mine = await shiftService.CreateShiftAsync(new CreateShiftRequest
        {
            Date = sharedDate.Date,
            StartTime = "10:00",
            EndTime = "14:00",
            Role = StaffRole.Server.ToString(),
            AssignedStaffId = staffA.Id
        });
        Assert.True(mine.Succeeded);

        var notMine = await shiftService.CreateShiftAsync(new CreateShiftRequest
        {
            Date = sharedDate.Date,
            StartTime = "15:00",
            EndTime = "19:00",
            Role = StaffRole.Server.ToString(),
            AssignedStaffId = staffB.Id
        });
        Assert.True(notMine.Succeeded);

        using var client = fixture.CreateClient();
        var login = await client.PostAsJsonAsync(
            "/api/auth/login", new { email = emailA, password = TestData.DefaultPassword });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);

        var response = await client.GetAsync($"/api/shifts/mine?weekStart={sharedDate.Date}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<WeekScheduleResponse>(JsonOptions);

        var shift = Assert.Single(body!.Shifts);
        Assert.Equal(staffA.Id, shift.AssignedStaffId);
    }

    [Fact]
    public async Task UnauthenticatedRequestsReturn401()
    {
        using var client = fixture.CreateClient();

        var response = await client.GetAsync("/api/staff");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
