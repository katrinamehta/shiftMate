namespace ShiftMate.Server.Models.Auth;

public class AuthLoginResult
{
    public bool Succeeded { get; private init; }
    public AuthUserResponse? User { get; private init; }

    public static AuthLoginResult Fail() => new() { Succeeded = false };

    public static AuthLoginResult Success(AuthUserResponse user) =>
        new() { Succeeded = true, User = user };
}
