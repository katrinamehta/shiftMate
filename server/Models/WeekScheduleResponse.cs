namespace ShiftMate.Server.Models;

public class WeekScheduleResponse
{
    // yyyy-MM-dd of the week's Monday, in restaurant time.
    public string WeekStart { get; set; } = string.Empty;
    public List<ShiftResponse> Shifts { get; set; } = [];
}
