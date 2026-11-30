<%@ Page Language="C#" %>
<%@ Import Namespace="System" %>
<%@ Import Namespace="System.Configuration" %>
<%@ Import Namespace="System.Security.Principal" %>
<%@ Import Namespace="System.DirectoryServices.AccountManagement" %>
<script runat="server">
protected void Page_Load(object sender, EventArgs e)
{
    Response.Cache.SetCacheability(System.Web.HttpCacheability.NoCache);
    Response.Cache.SetNoStore();
    Response.Headers["X-Content-Type-Options"] = "nosniff";
    Response.Headers["Referrer-Policy"] = "no-referrer";
    Response.Headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";
    if (!Request.IsSecureConnection) { Deny(); return; }
    WindowsIdentity identity = Request.LogonUserIdentity;
    if (identity == null || !identity.IsAuthenticated || !Request.IsAuthenticated ||
        identity.User == null || !identity.Name.StartsWith(@"ROLLFLOW\fictional.", StringComparison.OrdinalIgnoreCase)) {
        Deny(); return;
    }
    try {
        string sid = identity.User.Value;
        bool enabled = false;
        using (var context = new PrincipalContext(ContextType.Domain, "rollflow.test"))
        using (var principal = UserPrincipal.FindByIdentity(context, IdentityType.Sid, sid)) {
            enabled = principal != null && principal.Enabled == true &&
                principal.Sid != null && principal.Sid.Value == sid;
        }
        string code = FixtureIdentity.Resolve(true, enabled, identity.Name, sid,
            ConfigurationManager.AppSettings["TeacherSid"],
            ConfigurationManager.AppSettings["LeaderSid"]);
        if (code == null) { Deny(); return; }
        StaffCode.Text = Server.HtmlEncode(code);
        StaffName.Text = Server.HtmlEncode(code == "FAKE001" ? "Fictional Teacher" : "Fictional Leader");
        RoleName.Text = Server.HtmlEncode(code == "FAKE001" ? "Teacher — fictional 7A" : "Leadership — fictional overview");
        AuthType.Text = Server.HtmlEncode(identity.AuthenticationType);
        Result.Visible = true;
    } catch (Exception) { Deny(); }
}
void Deny() {
    Response.StatusCode = 403;
    Response.TrySkipIisCustomErrors = true;
    Refused.Visible = true;
}
</script>
<!doctype html><html lang="en"><head><meta charset="utf-8"><title>RollFlow fictional domain lab</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:17px system-ui;background:#eef3f7;color:#182c45;margin:0}header{background:#183a70;color:white;padding:24px}main{max-width:650px;margin:32px auto;padding:24px;background:white;border-radius:12px}dt{font-weight:bold}dd{margin:0 0 18px}small{color:#496078}</style></head>
<body><header><strong>RollFlow — fictional Windows login lab</strong></header><main>
<h1>Windows identity rehearsal</h1><p>Fictional records only. This page is not the RollFlow application.</p>
<asp:Panel ID="Result" runat="server" Visible="false"><h2>Identity matched</h2>
<dl><dt>Fictional staff ID</dt><dd><asp:Literal ID="StaffCode" runat="server"/></dd>
<dt>Name</dt><dd><asp:Literal ID="StaffName" runat="server"/></dd>
<dt>Example dashboard</dt><dd><asp:Literal ID="RoleName" runat="server"/></dd>
<dt>Windows authentication type</dt><dd><asp:Literal ID="AuthType" runat="server"/></dd></dl>
<p>No departmental password or RollFlow login session was collected or created.</p></asp:Panel>
<asp:Panel ID="Refused" runat="server" Visible="false"><h2>Access refused</h2><p>Only explicitly mapped, enabled fictional domain accounts over HTTPS are accepted.</p></asp:Panel>
<small>Private lab only — no real EQ identities or data.</small></main></body></html>
