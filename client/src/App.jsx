import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";

const API = "/api";
const tokenKey = "chirp.accessToken";

async function request(path, { token, ...options } = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || "Something went wrong");
    error.status = response.status;
    throw error;
  }
  return body.data;
}

const refreshAccessToken = () => request("/auth/refresh", { method: "POST", body: "{}" });

function initials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function AuthScreen({ onAuthenticated, initialNotice = "", resetToken = null }) {
  const [mode, setMode] = useState(resetToken ? "reset" : "login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(initialNotice);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "login" && !form.email) throw new Error("Enter your email first");
      const payload = mode === "register"
        ? { name: form.name, email: form.email, password: form.password }
        : mode === "reset"
          ? { token: resetToken, password: form.password }
          : { email: form.email, password: form.password };
      const endpoint = mode === "reset" ? "reset-password" : mode;
      const result = await request(`/auth/${endpoint}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (mode === "register") {
        setNotice(result.message || "Check your email for a verification link before signing in.");
        setMode("login");
        return;
      }
      if (mode === "reset") {
        setNotice("Password reset. Sign in with your new password.");
        setMode("login");
        setForm({ ...form, password: "" });
        return;
      }
      sessionStorage.setItem(tokenKey, result.token);
      onAuthenticated(result.user, result.token);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-story">
        <a className="brand brand-light" href="#home"><span className="brand-mark">c</span> chirp</a>
        <div className="story-copy">
          <div className="eyebrow light-eyebrow"><span className="eyebrow-dot" /> YOUR PEOPLE, RIGHT HERE</div>
          <h1>Good conversations<br />make good days.</h1>
          <p>A quieter, more personal place to catch up. Your messages, delivered as they happen.</p>
          <div className="story-note"><span className="note-stars">✳</span><span>Made for the moments between meetings.</span></div>
        </div>
        <div className="story-footer">PRIVATE BY DEFAULT <span>·</span> REAL TIME BY DESIGN</div>
        <div className="story-orbit orbit-one" /><div className="story-orbit orbit-two" />
      </section>

      <section className="auth-panel">
        <div className="auth-topline"><span>WELCOME {mode === "login" ? "BACK" : "ABOARD"}</span><span className="secure-label"><span>●</span> PRIVATE SESSION</span></div>
        <div className="auth-form-wrap">
          <div className="auth-kicker">{mode === "login" ? "YOUR SPACE IS READY" : mode === "reset" ? "CHOOSE A NEW PASSWORD" : "LET’S GET YOU SET UP"}</div>
          <h2>{mode === "login" ? "Sign in" : mode === "reset" ? "Reset password" : "Create your account"}</h2>
          <p className="auth-subtitle">{mode === "login" ? "Pick up right where you left off." : mode === "reset" ? "Choose a new password for your account." : "A few details, then you’re in."}</p>
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <form className="auth-form" onSubmit={submit}>
            {mode === "register" && (
              <label>Full name<input autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Alex Morgan" required minLength={2} maxLength={100} /></label>
            )}
            {mode !== "reset" && <label>Email address<input autoComplete="email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@example.com" required /></label>}
            <label>Password<input autoComplete={mode === "login" ? "current-password" : "new-password"} type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={mode === "login" ? "Your password" : "At least 8 characters"} required minLength={mode === "register" || mode === "reset" ? 8 : 1} maxLength={72} /></label>
            {error && <div className="form-error" role="alert">{error}</div>}
            {mode === "login" && <button className="forgot-password" type="button" disabled={busy} onClick={async () => { setError(""); setBusy(true); try { const result = await request("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: form.email }) }); setNotice(result.message); } catch (requestError) { setError(requestError.message); } finally { setBusy(false); } }}>Forgot password?</button>}
            <button className="button button-primary auth-submit" disabled={busy} type="submit">{busy ? "Please wait…" : mode === "login" ? "Sign in" : mode === "reset" ? "Save new password" : "Create account"}<span aria-hidden="true">↗</span></button>
          </form>
          {mode !== "reset" && <div className="auth-switch">{mode === "login" ? "New to chirp?" : "Already have an account?"}<button type="button" onClick={() => { setError(""); setNotice(""); setMode(mode === "login" ? "register" : "login"); }}> {mode === "login" ? "Create an account" : "Sign in"}</button></div>}
        </div>
        <div className="auth-legal">By continuing, you agree to keep the conversation kind and private.</div>
      </section>
    </main>
  );
}

function ChatApp({ user, token, onLogout, onTokenRefresh }) {
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [nextBefore, setNextBefore] = useState(null);
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [onlineUsers, setOnlineUsers] = useState(() => new Set());
  const [typingUser, setTypingUser] = useState(null);
  const [socketStatus, setSocketStatus] = useState("connecting");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const socketRef = useRef(null);
  const typingTimer = useRef(null);
  const messagesEnd = useRef(null);
  const selectedRef = useRef(selected);

  const selectedId = selected?.id;
  const partnerOnline = selected ? onlineUsers.has(selected.participant.id) : false;

  useEffect(() => { selectedRef.current = selected; }, [selected]);

  const refreshConversations = useCallback(async () => {
    const data = await request("/chat/conversations", { token });
    setConversations(data.conversations);
    return data.conversations;
  }, [token]);

  useEffect(() => {
    let active = true;
    request("/chat/conversations", { token })
      .then((data) => {
        if (!active) return;
        setConversations(data.conversations);
        if (data.conversations.length) setSelected(data.conversations[0]);
      })
      .catch((requestError) => setError(requestError.message));
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      request(`/chat/users?q=${encodeURIComponent(search)}`, { token })
        .then((data) => { if (active) setPeople(data.users); })
        .catch(() => { if (active) setPeople([]); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [search, token]);

  useEffect(() => {
    const socket = io({ auth: { token } });
    socketRef.current = socket;
    socket.on("connect", () => setSocketStatus("connected"));
    socket.on("disconnect", () => setSocketStatus("connecting"));
    socket.on("connect_error", (socketError) => {
      setSocketStatus("offline");
      if (/token|auth/i.test(socketError.message)) onLogout();
    });
    socket.on("auth:expired", async () => {
      try {
        const session = await refreshAccessToken();
        onTokenRefresh(session.token);
      } catch { onLogout(); }
    });
    socket.on("presence:snapshot", (ids) => setOnlineUsers(new Set(ids)));
    socket.on("presence:online", ({ userId }) => setOnlineUsers((current) => new Set(current).add(userId)));
    socket.on("presence:offline", ({ userId }) => setOnlineUsers((current) => {
      const next = new Set(current); next.delete(userId); return next;
    }));
    socket.on("typing:update", (event) => {
      const current = selectedRef.current;
      if (event.conversationId !== current?.id || event.userId === user.id) return;
      setTypingUser(event.isTyping ? current.participant.name : null);
    });
    socket.on("message:new", (message) => {
      setConversations((current) => current.map((item) => item.id === message.conversationId
        ? { ...item, lastMessage: message, updatedAt: message.createdAt }
        : item).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
      if (message.conversationId === selectedRef.current?.id) {
        setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]);
        setTypingUser(null);
        if (message.senderId !== user.id && document.visibilityState === "visible") {
          socket.emit("message:read", { conversationId: message.conversationId });
        }
      }
    });
    socket.on("message:read", ({ conversationId, readerId, readAt }) => {
      if (conversationId !== selectedRef.current?.id || readerId === user.id) return;
      setMessages((current) => current.map((message) => message.senderId === user.id ? { ...message, readAt } : message));
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
      clearTimeout(typingTimer.current);
    };
    // The socket keeps one connection for the authenticated session; selected chat is read through selectedRef.
  }, [token, user.id, onLogout, onTokenRefresh]);

  useEffect(() => {
    if (!selectedId) { setMessages([]); return; }
    let active = true;
    setMessages([]);
    setTypingUser(null);
    socketRef.current?.emit("conversation:join", { conversationId: selectedId }, (result) => {
      if (!result?.success) setError(result?.message || "Could not join this conversation");
    });
    request(`/chat/conversations/${selectedId}/messages?limit=50`, { token })
      .then((data) => {
        if (!active) return;
        setMessages(data.messages);
        setNextBefore(data.nextBefore);
        socketRef.current?.emit("message:read", { conversationId: selectedId });
      })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [selectedId, token]);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, selectedId]);

  const visibleConversations = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return conversations;
    return conversations.filter((item) => `${item.participant.name} ${item.participant.email}`.toLowerCase().includes(normalized));
  }, [conversations, search]);

  const openPerson = async (person) => {
    setError("");
    try {
      const result = await request("/chat/conversations", {
        token,
        method: "POST",
        body: JSON.stringify({ participantId: person.id }),
      });
      const list = await refreshConversations();
      const conversation = list.find((item) => item.id === result.conversation.id) || result.conversation;
      setSelected(conversation);
      setMobileSidebarOpen(false);
      setSearch("");
    } catch (requestError) { setError(requestError.message); }
  };

  const loadEarlier = async () => {
    if (!selectedId || !nextBefore || busy) return;
    setBusy(true);
    try {
      const data = await request(`/chat/conversations/${selectedId}/messages?limit=50&before=${encodeURIComponent(nextBefore)}`, { token });
      setMessages((current) => [...data.messages, ...current]);
      setNextBefore(data.nextBefore);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  };

  const sendMessage = (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !selectedId || socketStatus !== "connected") return;
    setDraft("");
    socketRef.current.emit("typing:set", { conversationId: selectedId, isTyping: false });
    socketRef.current.emit("message:send", { conversationId: selectedId, content }, (result) => {
      if (!result?.success) {
        setDraft(content);
        setError(result?.message || "Message could not be sent");
      }
    });
  };

  const updateDraft = (value) => {
    setDraft(value);
    if (!selectedId || !socketRef.current) return;
    socketRef.current.emit("typing:set", { conversationId: selectedId, isTyping: Boolean(value.trim()) });
    clearTimeout(typingTimer.current);
    if (value.trim()) {
      typingTimer.current = setTimeout(() => {
        socketRef.current?.emit("typing:set", { conversationId: selectedId, isTyping: false });
      }, 1200);
    }
  };

  const selectConversation = (conversation) => {
    setSelected(conversation);
    setMobileSidebarOpen(false);
    setError("");
  };

  const signOut = () => {
    socketRef.current?.disconnect();
    onLogout();
  };

  return (
    <main className="chat-shell">
      <aside className={`sidebar ${mobileSidebarOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <a className="brand" href="#home"><span className="brand-mark">c</span> chirp</a>
          <button className="icon-button compose-button" onClick={() => document.querySelector(".people-search")?.focus()} title="Find someone" aria-label="Find someone">＋</button>
        </div>
        <div className="workspace-label"><span className="workspace-swatch">✳</span><div><strong>My workspace</strong><small>Personal space</small></div><span className="chevron">⌄</span></div>
        <label className="search-box"><span>⌕</span><input className="people-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a person or chat" /><kbd>⌘ K</kbd></label>

        {search.trim() && <div className="list-section"><div className="section-heading">PEOPLE <span>{people.length}</span></div>{people.map((person) => <button className="person-row" key={person.id} onClick={() => openPerson(person)}><Avatar name={person.name} online={onlineUsers.has(person.id)} /><span className="person-meta"><strong>{person.name}</strong><small>{person.email}</small></span><span className="person-add">↗</span></button>)}</div>}

        <div className="list-section chats-section"><div className="section-heading">MESSAGES <button title="New message" onClick={() => document.querySelector(".people-search")?.focus()}>＋</button></div>
          {visibleConversations.length === 0 ? <div className="empty-sidebar">{search ? "No matching conversations." : "Start a conversation by finding someone above."}</div> : visibleConversations.map((conversation) => <button className={`conversation-row ${selectedId === conversation.id ? "conversation-active" : ""}`} key={conversation.id} onClick={() => selectConversation(conversation)}><Avatar name={conversation.participant.name} online={onlineUsers.has(conversation.participant.id)} /><span className="conversation-meta"><strong>{conversation.participant.name}</strong><small>{conversation.lastMessage?.content || "Say hello 👋"}</small></span><span className="conversation-time">{conversation.lastMessage ? formatTime(conversation.lastMessage.createdAt) : ""}</span></button>)}
        </div>

        <div className="sidebar-bottom"><div className="connection-state"><span className={`connection-dot ${socketStatus}`} />{socketStatus === "connected" ? "Connected" : socketStatus === "connecting" ? "Connecting…" : "Reconnecting…"}</div><button className="profile-chip" onClick={signOut}><Avatar name={user.name} /><span><strong>{user.name}</strong><small>Sign out</small></span><span className="profile-menu">···</span></button></div>
      </aside>

      <section className="chat-main">
        {selected ? <>
          <header className="chat-header"><button className="icon-button mobile-menu" onClick={() => setMobileSidebarOpen(true)} aria-label="Open conversations">☰</button><Avatar name={selected.participant.name} online={partnerOnline} large /><div className="header-person"><h1>{selected.participant.name}</h1><span className={partnerOnline ? "status-online" : "status-offline"}>{partnerOnline ? "Online now" : "Offline"}</span></div><div className="header-actions"><div className="secure-pill"><span>✳</span> PRIVATE CHAT</div><button className="icon-button header-more" aria-label="Conversation details">···</button></div></header>
          <div className="message-area">
            <div className="conversation-intro"><div className="intro-avatar"><Avatar name={selected.participant.name} large /></div><h2>You and {selected.participant.name}</h2><p>This is the beginning of your conversation.</p><span className="intro-private">✳ &nbsp; Messages are shared with these two participants</span></div>
            {nextBefore && <button className="load-earlier" onClick={loadEarlier} disabled={busy}>{busy ? "Loading…" : "Load earlier messages"}</button>}
            <div className="message-list">{messages.map((message, index) => {
              const own = message.senderId === user.id;
              const previous = messages[index - 1];
              const showDate = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
              return <div key={message.id}>{showDate && <div className="date-divider"><span>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(message.createdAt))}</span></div>}<div className={`message-row ${own ? "message-own" : ""}`}>{!own && <Avatar name={selected.participant.name} small />}<div className="message-content"><div className="message-author">{own ? "You" : selected.participant.name}<span>{formatTime(message.createdAt)}</span></div><div className="message-bubble">{message.content}</div>{own && <div className={`message-receipt ${message.readAt ? "receipt-read" : ""}`}>{message.readAt ? "Seen" : "Sent"} <span>{message.readAt ? "✓✓" : "✓"}</span></div>}</div></div></div>;
            })}{typingUser && <div className="typing-line"><span className="typing-dots"><i /><i /><i /></span>{typingUser} is typing</div>}<div ref={messagesEnd} /></div>
          </div>
          {error && <div className="chat-error" role="status">{error}<button onClick={() => setError("")}>×</button></div>}
          <form className="composer" onSubmit={sendMessage}><div className="composer-box"><textarea value={draft} onChange={(event) => updateDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(event); } }} placeholder={`Message ${selected.participant.name}…`} maxLength={4000} rows={1} /><div className="composer-bottom"><span><kbd>↵</kbd> to send <span className="composer-separator">·</span> <kbd>⇧ ↵</kbd> for new line</span><span>{draft.length}/4000</span></div></div><button className="send-button" type="submit" disabled={!draft.trim() || socketStatus !== "connected"} aria-label="Send message">↗</button></form>
        </> : <div className="welcome-pane"><button className="icon-button mobile-menu welcome-menu" onClick={() => setMobileSidebarOpen(true)} aria-label="Open conversations">☰</button><div className="welcome-art"><div className="art-bubble bubble-one">Hey there!</div><div className="art-bubble bubble-two">Good to see you ✳</div><div className="art-spark spark-one">✳</div><div className="art-spark spark-two">✦</div></div><h1>A little hello goes a long way.</h1><p>Pick a conversation or find someone new to message.</p><button className="button button-primary" onClick={() => document.querySelector(".people-search")?.focus()}>Find someone <span>↗</span></button></div>}
      </section>
    </main>
  );
}

function Avatar({ name, online = false, large = false, small = false }) {
  const tone = (name.charCodeAt(0) || 65) % 5;
  return <span className={`avatar avatar-${tone} ${large ? "avatar-large" : ""} ${small ? "avatar-small" : ""}`}>{initials(name)}{online && <i className="avatar-presence" />}</span>;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState("");
  const [resetToken] = useState(() => {
    const url = new URL(window.location.href);
    return url.pathname === "/reset-password" ? url.searchParams.get("token") : null;
  });

  const logout = useCallback(() => {
    if (token) request("/auth/logout", { method: "POST", token }).catch(() => {});
    sessionStorage.removeItem(tokenKey);
    setToken(null);
    setUser(null);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.pathname === "/reset-password") window.history.replaceState({}, "", "/");
    if (url.pathname !== "/verify-email" || !url.searchParams.has("token")) return;
    const oneTimeToken = url.searchParams.get("token");
    window.history.replaceState({}, "", "/");
    request("/auth/verify-email", { method: "POST", body: JSON.stringify({ token: oneTimeToken }) })
      .then(() => setAuthNotice("Email verified. You can sign in now."))
      .catch((error) => setAuthNotice(error.message));
  }, []);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        if (!token) {
          const session = await refreshAccessToken();
          if (!active) return;
          const data = await request("/users/me", { token: session.token });
          sessionStorage.setItem(tokenKey, session.token);
          setToken(session.token);
          setUser(data.user);
          return;
        }
        try {
          const data = await request("/users/me", { token });
          if (active) setUser(data.user);
        } catch (error) {
          if (error.status !== 401) throw error;
          const session = await refreshAccessToken();
          const data = await request("/users/me", { token: session.token });
          if (active) {
            sessionStorage.setItem(tokenKey, session.token);
            setToken(session.token);
            setUser(data.user);
          }
        }
      } catch {
        if (active) {
          sessionStorage.removeItem(tokenKey);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    restore();
    return () => { active = false; };
  }, [token]);

  const refreshToken = useCallback((nextToken) => {
    sessionStorage.setItem(tokenKey, nextToken);
    setToken(nextToken);
  }, []);

  const authenticated = (nextUser, nextToken) => {
    refreshToken(nextToken);
    setUser(nextUser);
  };

  if (loading) return <div className="app-loading"><span className="loading-mark">c</span><span>Getting your space ready…</span></div>;
  if (!token || !user) return <AuthScreen onAuthenticated={authenticated} initialNotice={authNotice} resetToken={resetToken} />;
  return <ChatApp user={user} token={token} onLogout={logout} onTokenRefresh={refreshToken} />;
}
