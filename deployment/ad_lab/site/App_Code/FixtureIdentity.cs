using System;
using System.Security.Principal;

public static class FixtureIdentity
{
    // Receives OS-authenticated identity only. Never use browser headers.
    public static string Resolve(bool authenticated, bool enabled, string name,
        string sid, string teacherSid, string leaderSid)
    {
        if (!authenticated || !enabled || String.IsNullOrEmpty(name) ||
            String.IsNullOrEmpty(sid) || String.IsNullOrEmpty(teacherSid) ||
            String.IsNullOrEmpty(leaderSid) || teacherSid == leaderSid)
            return null;
        try {
            new SecurityIdentifier(sid);
            new SecurityIdentifier(teacherSid);
            new SecurityIdentifier(leaderSid);
        } catch (ArgumentException) { return null; }
        if (String.Equals(name, @"ROLLFLOW\fictional.teacher", StringComparison.OrdinalIgnoreCase)
            && sid == teacherSid) return "FAKE001";
        if (String.Equals(name, @"ROLLFLOW\fictional.leader", StringComparison.OrdinalIgnoreCase)
            && sid == leaderSid) return "FAKE002";
        return null;
    }
}
