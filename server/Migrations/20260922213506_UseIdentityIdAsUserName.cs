using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ShiftMate.Server.Migrations
{
    /// <summary>
    /// Data-only migration: existing accounts used the person's name as their
    /// Identity username, which required allowing spaces and broke when two staff
    /// shared a name. Rewrite every username to the user's own Id, matching what
    /// StaffService and SeedData now assign. NormalizedUserName mirrors Identity's
    /// default UpperInvariantLookupNormalizer.
    /// </summary>
    public partial class UseIdentityIdAsUserName : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                UPDATE "AspNetUsers"
                SET "UserName" = "Id",
                    "NormalizedUserName" = UPPER("Id");
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Irreversible: the previous name-based usernames aren't retained, and
            // nothing reads UserName, so rolling back leaves the Id-based values.
        }
    }
}
