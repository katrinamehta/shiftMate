using Microsoft.EntityFrameworkCore;

namespace ShiftMate.Server.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
}
