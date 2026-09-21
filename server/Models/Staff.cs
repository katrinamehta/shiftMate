using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using ShiftMate.Server.Models.Enums;

namespace ShiftMate.Server.Models;

public class Staff
{
    public int Id { get; set; }

    [Required, MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    public StaffRole Role { get; set; }

    [Required, Phone, MaxLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    // FK to AspNetUsers.Id. Identity remains the source of truth for email/login —
    // not duplicated on this entity.
    [Required]
    public string IdentityUserId { get; set; } = string.Empty;

    public IdentityUser? IdentityUser { get; set; }

    public ICollection<Shift> Shifts { get; set; } = new List<Shift>();
}
