using System.Text.RegularExpressions;

namespace ShiftMate.Server.Services;

// ShiftMate serves a single North American location, so phone numbers are
// validated against the North American Numbering Plan and stored in one
// canonical E.164 form (+1XXXXXXXXXX) regardless of how they were typed.
public static partial class PhoneNumberNormalizer
{
    public const string InvalidMessage =
        "Phone number must be a valid 10-digit North American number, e.g. (416) 555-0123.";

    // Area code and exchange can't start with 0 or 1.
    [GeneratedRegex(@"^1?([2-9]\d{2}[2-9]\d{6})$")]
    private static partial Regex NanpDigits();

    [GeneratedRegex(@"^\+?[\d\s().-]+$")]
    private static partial Regex AllowedCharacters();

    public static bool TryNormalize(string? input, out string normalized)
    {
        normalized = string.Empty;
        if (string.IsNullOrWhiteSpace(input) || !AllowedCharacters().IsMatch(input))
        {
            return false;
        }

        var digits = new string(input.Where(char.IsAsciiDigit).ToArray());
        var match = NanpDigits().Match(digits);
        if (!match.Success)
        {
            return false;
        }

        normalized = "+1" + match.Groups[1].Value;
        return true;
    }
}
