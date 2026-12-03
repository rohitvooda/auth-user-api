import { useCallback, useEffect, useState } from "react";

const TOKEN_KEY = "auth-api.access-token";

async function api(path, { token, ...options } = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || "The request could not be completed");
    error.status = response.status;
    throw error;
  }
  return payload;
}

const send = (method, data, token) => ({ method, body: JSON.stringify(data), token });

function Field({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}

function AuthPage({ onLogin, notice: appNotice = "", emailToken = null, resetToken = null }) {
  const [mode, setMode] = useState(resetToken ? "reset" : emailToken ? "verify" : "login");
  const [form, setForm] = useState({ name: "", email: "", password: "", token: emailToken || resetToken || "" });
  const [notice, setNotice] = useState(appNotice);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (resetToken) {
      setMode("reset");
      setForm((current) => ({ ...current, token: resetToken }));
    } else if (emailToken) {
      setMode("verify");
      setForm((current) => ({ ...current, token: emailToken }));
    }
  }, [emailToken, resetToken]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "register") {
        const result = await api("/auth/register", send("POST", {
          name: form.name,
          email: form.email,
          password: form.password,
        }));
        setForm((current) => ({ ...current, password: "" }));
        setMode("verify");
        setNotice(`${result.message || "Account created."} The local API prints the verification link in its server terminal.`);
      } else if (mode === "verify") {
        await api("/auth/verify-email", send("POST", { token: form.token }));
        setMode("login");
        setNotice("Email verified. Sign in to continue.");
      } else if (mode === "forgot") {
        const result = await api("/auth/forgot-password", send("POST", { email: form.email }));
        setMode("reset");
        setNotice(`${result.message} In local development, copy the reset token from the API terminal.`);
      } else if (mode === "reset") {
        await api("/auth/reset-password", send("POST", { token: form.token, password: form.password }));
        setForm((current) => ({ ...current, password: "", token: "" }));
        setMode("login");
        setNotice("Password reset. Sign in with your new password.");
      } else {
        const result = await api("/auth/login", send("POST", { email: form.email, password: form.password }));
        onLogin(result.data.user, result.data.token);
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const titles = {
    login: ["Welcome back", "Sign in to your account."],
    register: ["Create an account", "Set up an account for your application."],
    verify: ["Verify your email", "Paste the one time token from the local API terminal."],
    forgot: ["Recover your account", "We’ll send a one time reset link if the account exists."],
    reset: ["Choose a new password", "Use the one time token from your reset link."],
  };

  return (
    <main className="auth-layout">
      <section className="auth-story">
        <a className="brand brand-light" href="/" aria-label="Auth API home"><span className="brand-icon">A</span><span>account<span className="brand-muted">.api</span></span></a>
        <div className="story-center">
          <div className="eyebrow"><i /> IDENTITY INFRASTRUCTURE</div>
          <h1>One secure place<br />for every account.</h1>
          <p>A reusable authentication service for the applications your business depends on.</p>
          <div className="story-points"><span><b>01</b> Secure sign in</span><span><b>02</b> User management</span><span><b>03</b> Admin access</span></div>
        </div>
        <div className="story-foot"><span>NODE.JS</span><span>POSTGRESQL</span><span>JWT AUTH</span></div>
        <div className="story-grid" />
      </section>

      <section className="auth-side">
        <div className="auth-top"><span>AUTHENTICATION API</span><a href="/api/docs/" target="_blank" rel="noreferrer">API docs ↗</a></div>
        <div className="auth-box">
          <div className="form-eyebrow">ACCOUNT ACCESS</div>
          <h2>{titles[mode][0]}</h2>
          <p className="form-intro">{titles[mode][1]}</p>
          {appNotice && <div className="notice">{appNotice}</div>}
          {notice && <div className="notice" role="status">{notice}</div>}
          {error && <div className="error-box" role="alert">{error}</div>}

          <form className="form-grid" onSubmit={submit}>
            {mode === "register" && <Field label="Full name" autoComplete="name" value={form.name} onChange={update("name")} minLength={2} maxLength={100} placeholder="Alex Morgan" required />}
            {(mode === "login" || mode === "register" || mode === "forgot") && <Field label="Email address" autoComplete="email" type="email" value={form.email} onChange={update("email")} placeholder="you@company.com" required />}
            {(mode === "login" || mode === "register" || mode === "reset") && <Field label={mode === "reset" ? "New password" : "Password"} autoComplete={mode === "login" ? "current-password" : "new-password"} type="password" value={form.password} onChange={update("password")} minLength={mode === "login" ? 1 : 8} maxLength={72} placeholder={mode === "login" ? "Enter your password" : "At least 8 characters"} required />}
            {(mode === "verify" || mode === "reset") && <Field label="One time token" value={form.token} onChange={update("token")} placeholder="Paste the token from the API terminal" required />}
            <button className="primary-button" disabled={busy} type="submit">{busy ? "Working…" : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : mode === "verify" ? "Verify email" : mode === "forgot" ? "Send reset link" : "Save new password"}<span>→</span></button>
          </form>

          {mode === "login" && <div className="auth-links"><button onClick={() => { setMode("forgot"); setError(""); setNotice(""); }}>Forgot password?</button><button onClick={() => { setMode("verify"); setError(""); setNotice(""); }}>Verify email</button></div>}
          {mode === "register" && <div className="auth-links"><button onClick={() => { setMode("verify"); setError(""); }}>Already registered? Verify email</button></div>}
          {mode !== "login" && <div className="back-link"><button onClick={() => { setMode("login"); setError(""); setNotice(""); }}>← Back to sign in</button></div>}
        </div>
        <div className="auth-bottom"><span>Local development console</span><span>Protected by account sessions</span></div>
      </section>
    </main>
  );
}

function Dashboard({ user, token, onUserUpdated, onLogout }) {
  const [page, setPage] = useState("overview");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(user.name);
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });

  const report = async (operation, successText) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await operation();
      if (result?.data?.user) onUserUpdated(result.data.user);
      setNotice(successText);
      return result;
    } catch (requestError) {
      setError(requestError.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    await report(() => api("/users/me", send("PATCH", { name }, token)), "Profile updated.");
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const result = await report(() => api("/users/me/password", send("PATCH", passwords, token)), "Password changed. Other sessions have been signed out.");
    if (result) setPasswords({ currentPassword: "", newPassword: "" });
  };

  const logout = async () => {
    await api("/auth/logout", { method: "POST", token }).catch(() => {});
    onLogout();
  };

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Account API console"><span className="brand-icon">A</span><span>account<span className="brand-muted">.api</span></span></a>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav">
          <button className={page === "overview" ? "active" : ""} onClick={() => setPage("overview")}><span>◫</span> Overview</button>
          <button className={page === "profile" ? "active" : ""} onClick={() => setPage("profile")}><span>◉</span> My account</button>
          {user.role === "ADMIN" && <button className={page === "users" ? "active" : ""} onClick={() => setPage("users")}><span>♙</span> User management</button>}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-user"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span><b>{user.name}</b><small>{user.role.toLowerCase()}</small></span><button title="Sign out" onClick={logout}>↗</button></div>
          <a className="docs-link" href="/api/docs/" target="_blank" rel="noreferrer">Open API documentation <span>↗</span></a>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header"><div><span className="breadcrumb">ACCOUNT API / {page.toUpperCase()}</span><h1>{page === "overview" ? "Overview" : page === "profile" ? "My account" : "User management"}</h1></div><div className="header-user"><i /> {user.email}</div></header>
        <div className="dashboard-content">
          {notice && <div className="notice" role="status">{notice}</div>}
          {error && <div className="error-box" role="alert">{error}</div>}
          {page === "overview" && <Overview user={user} onOpen={setPage} />}
          {page === "profile" && <section className="content-grid">
            <article className="panel profile-panel"><div className="panel-kicker">PERSONAL INFORMATION</div><h2>Your profile</h2><p className="panel-description">This information is attached to your API account.</p>
              <form className="form-grid" onSubmit={saveProfile}><Field label="Full name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} required /><Field label="Email address" value={user.email} disabled /><div className="field"><span>Account role</span><div className="role-value">{user.role}</div></div><button className="primary-button compact" disabled={busy} type="submit">Save profile <span>→</span></button></form>
            </article>
            <article className="panel"><div className="panel-kicker">SECURITY</div><h2>Change password</h2><p className="panel-description">Your current password is required. Other refresh sessions are revoked after the change.</p>
              <form className="form-grid" onSubmit={changePassword}><Field label="Current password" type="password" value={passwords.currentPassword} onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))} required /><Field label="New password" type="password" value={passwords.newPassword} onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))} minLength={8} maxLength={72} required /><button className="secondary-button" disabled={busy} type="submit">Update password</button></form>
            </article>
          </section>}
          {page === "users" && user.role === "ADMIN" && <UsersPanel token={token} setNotice={setNotice} setError={setError} />}
        </div>
      </main>
    </div>
  );
}

function Overview({ user, onOpen }) {
  const verified = Boolean(user.emailVerifiedAt);
  return <>
    <section className="welcome-card"><div><div className="welcome-label">YOUR IDENTITY WORKSPACE</div><h2>Welcome back, {user.name.split(" ")[0]}.</h2><p>Manage your account and access the authentication API tools connected to this service.</p></div><div className="welcome-monogram">{user.name.slice(0, 1).toUpperCase()}</div></section>
    <section className="stat-grid"><article className="stat-card"><span>ACCOUNT STATUS</span><strong><i className="status-dot" /> Active</strong><small>Profile available to authenticated endpoints</small></article><article className="stat-card"><span>EMAIL</span><strong className="stat-email">{verified ? "Verified" : "Not verified"}</strong><small>{user.email}</small></article><article className="stat-card"><span>ACCESS ROLE</span><strong>{user.role}</strong><small>{user.role === "ADMIN" ? "Can manage user accounts" : "Standard account access"}</small></article></section>
    <section className="panel quick-panel"><div className="panel-heading"><div><div className="panel-kicker">GET STARTED</div><h2>Account actions</h2></div></div><div className="action-row"><button onClick={() => onOpen("profile")}><span className="action-icon">◉</span><span><b>Update profile</b><small>Change your display name and password</small></span><i>→</i></button>{user.role === "ADMIN" && <button onClick={() => onOpen("users")}><span className="action-icon">♙</span><span><b>Manage users</b><small>Search users and update roles</small></span><i>→</i></button>}<a href="/api/docs/" target="_blank" rel="noreferrer"><span className="action-icon">⌘</span><span><b>Explore the API</b><small>View routes and request examples</small></span><i>↗</i></a></div></section>
  </>;
}

function UsersPanel({ token, setNotice, setError }) {
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [busy, setBusy] = useState(false);

  const loadUsers = useCallback(async (page = 1, term = search) => {
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ page: String(page), limit: "20", search: term, sort: "createdAt", order: "desc" });
      const response = await api(`/admin/users?${query}`, { token });
      setUsers(response.data.users);
      setPagination(response.data.pagination);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }, [search, setError, token]);

  useEffect(() => { loadUsers(1, ""); }, []);

  const updateRole = async (entry) => {
    setError("");
    try {
      await api(`/admin/users/${entry.id}`, send("PATCH", { role: entry.role === "ADMIN" ? "USER" : "ADMIN" }, token));
      setNotice(`Updated ${entry.email}'s role.`);
      await loadUsers(pagination.page);
    } catch (requestError) { setError(requestError.message); }
  };

  const removeUser = async (entry) => {
    if (!window.confirm(`Permanently delete ${entry.email}?`)) return;
    setError("");
    try {
      await api(`/admin/users/${entry.id}`, { method: "DELETE", token });
      setNotice(`Deleted ${entry.email}.`);
      await loadUsers(pagination.page);
    } catch (requestError) { setError(requestError.message); }
  };

  return <section className="panel users-panel"><div className="panel-heading"><div><div className="panel-kicker">ADMINISTRATION</div><h2>Accounts <span className="count-badge">{pagination.total}</span></h2></div><form className="search-form" onSubmit={(event) => { event.preventDefault(); loadUsers(1, search); }}><input aria-label="Search users" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" /><button type="submit">Search</button></form></div>
    <div className="table-wrap"><table><thead><tr><th>USER</th><th>ROLE</th><th>EMAIL STATUS</th><th>CREATED</th><th>ACTIONS</th></tr></thead><tbody>{users.map((entry) => <tr key={entry.id}><td><span className="table-user"><i>{entry.name.slice(0, 1).toUpperCase()}</i><span><b>{entry.name}</b><small>{entry.email}</small></span></span></td><td><span className={`role-pill ${entry.role === "ADMIN" ? "admin" : ""}`}>{entry.role}</span></td><td>{entry.emailVerifiedAt ? <span className="verified">Verified</span> : <span className="unverified">Pending</span>}</td><td>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(entry.createdAt))}</td><td><div className="row-actions"><button onClick={() => updateRole(entry)}>{entry.role === "ADMIN" ? "Demote" : "Make admin"}</button><button className="danger-text" onClick={() => removeUser(entry)}>Delete</button></div></td></tr>)}</tbody></table>{!users.length && <div className="empty-state">{busy ? "Loading accounts…" : "No accounts found."}</div>}</div>
    <div className="pagination"><span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span><div><button disabled={busy || pagination.page <= 1} onClick={() => loadUsers(pagination.page - 1)}>Previous</button><button disabled={busy || pagination.page >= pagination.pages} onClick={() => loadUsers(pagination.page + 1)}>Next</button></div></div>
  </section>;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [notice, setNotice] = useState("");
  const [emailToken, setEmailToken] = useState(null);
  const [resetToken, setResetToken] = useState(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.pathname === "/verify-email") {
      setEmailToken(url.searchParams.get("token"));
      window.history.replaceState({}, "", "/");
    } else if (url.pathname === "/reset-password") {
      setResetToken(url.searchParams.get("token"));
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        let accessToken = token;
        if (!accessToken) {
          const session = await api("/auth/refresh", send("POST", {}));
          accessToken = session.data.token;
        }
        let response;
        try {
          response = await api("/users/me", { token: accessToken });
        } catch (requestError) {
          if (requestError.status !== 401) throw requestError;
          const session = await api("/auth/refresh", send("POST", {}));
          accessToken = session.data.token;
          response = await api("/users/me", { token: accessToken });
        }
        if (!active) return;
        sessionStorage.setItem(TOKEN_KEY, accessToken);
        setToken(accessToken);
        setUser(response.data.user);
      } catch {
        if (active) {
          sessionStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setUser(null);
        }
      } finally { if (active) setBooting(false); }
    };
    restore();
    return () => { active = false; };
  }, []);

  const login = (nextUser, nextToken) => {
    sessionStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  };

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setNotice("You have signed out.");
  }, []);

  if (booting) return <div className="loading-screen"><span className="brand-icon">A</span><p>Connecting to your account…</p></div>;
  if (!token || !user) return <AuthPage onLogin={login} notice={notice} emailToken={emailToken} resetToken={resetToken} />;
  return <Dashboard key={user.id} user={user} token={token} onUserUpdated={setUser} onLogout={logout} />;
}
