using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using ShiftMate.Server.Models;

namespace ShiftMate.Server.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options)
    : IdentityDbContext<IdentityUser, IdentityRole, string>(options)
{
    public DbSet<Staff> Staff => Set<Staff>();
    public DbSet<Shift> Shifts => Set<Shift>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<Staff>(entity =>
        {
            entity.Property(s => s.Role)
                .HasConversion<string>()
                .HasMaxLength(20);

            entity.HasIndex(s => s.IdentityUserId)
                .IsUnique();

            entity.HasOne(s => s.IdentityUser)
                .WithOne()
                .HasForeignKey<Staff>(s => s.IdentityUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<Shift>(entity =>
        {
            entity.Property(s => s.RequiredRole)
                .HasConversion<string>()
                .HasMaxLength(20);

            entity.HasOne(s => s.AssignedStaff)
                .WithMany(s => s.Shifts)
                .HasForeignKey(s => s.AssignedStaffId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(s => s.StartTime);
            entity.HasIndex(s => new { s.AssignedStaffId, s.StartTime });

            entity.ToTable(t => t.HasCheckConstraint("CK_Shift_EndAfterStart", "\"EndTime\" > \"StartTime\""));
        });
    }
}
