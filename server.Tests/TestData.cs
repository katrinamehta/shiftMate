using Microsoft.Extensions.DependencyInjection;
using ShiftMate.Server.Models;
using ShiftMate.Server.Models.Enums;
using ShiftMate.Server.Services;

namespace ShiftMate.Server.Tests;

// Shared fixtures for building valid requests, so each test only spells out
// the field(s) it actually cares about.
internal static class TestData
{
    public const string DefaultPassword = "Password123!";

    public static async Task<StaffResponse> CreateStaffAsync(
        IServiceProvider services, StaffRole role, string? email = null, string? name = null)
    {
        var staffService = services.GetRequiredService<StaffService>();
        var result = await staffService.CreateStaffAsync(new CreateStaffRequest
        {
            Email = email ?? $"{Guid.NewGuid():N}@example.com",
            Password = DefaultPassword,
            Name = name ?? $"{role} Testperson",
            PhoneNumber = "416-555-0123",
            Role = role.ToString()
        });

        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                $"Failed to create test staff: {string.Join(", ", result.Errors)}");
        }

        return result.Staff!;
    }

    // A shift request that's always safely in the future regardless of when
    // the test runs, so it never trips the "can't be created in the past" rule.
    public static CreateShiftRequest FutureShiftRequest(
        StaffRole role,
        int? assignedStaffId = null,
        int daysFromNow = 3,
        string startTime = "10:00",
        string endTime = "18:00")
    {
        var date = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(daysFromNow));
        return new CreateShiftRequest
        {
            Date = date.ToString("yyyy-MM-dd"),
            StartTime = startTime,
            EndTime = endTime,
            Role = role.ToString(),
            AssignedStaffId = assignedStaffId
        };
    }
}
