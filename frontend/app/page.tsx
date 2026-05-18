"use client";

import { useEffect, useMemo, useState } from "react";
import axios from "axios";

type EventItem = {
  id: number;
  title: string;
  source: string;
  url: string | null;
  matched_term: string | null;
  severity: number;
  category: string | null;
  confidence: number | null;
  rationale: string | null;
  summary: string | null;
  created_at: string;
};

type WatchlistItem = {
  id: number;
  term: string;
  category: string;
  created_at: string;
};

type FeedSourceItem = {
  id: number;
  name: string;
  url: string;
  enabled: boolean;
  created_at: string;
};

type UserItem = {
  id: number;
  username: string;
  created_at: string;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000/ws/events";

function severityLabel(severity: number) {
  if (severity >= 5) return "Critical";
  if (severity === 4) return "High";
  if (severity === 3) return "Medium";
  if (severity === 2) return "Low";
  return "Info";
}

function severityClass(severity: number) {
  if (severity >= 5) {
    return "border-red-500/50 bg-red-500/10 text-red-300";
  }

  if (severity === 4) {
    return "border-orange-500/50 bg-orange-500/10 text-orange-300";
  }

  if (severity === 3) {
    return "border-yellow-500/50 bg-yellow-500/10 text-yellow-300";
  }

  if (severity === 2) {
    return "border-blue-500/50 bg-blue-500/10 text-blue-300";
  }

  return "border-zinc-500/50 bg-zinc-500/10 text-zinc-300";
}

function categoryLabel(category: string | null) {
  if (!category) return "General";

  const normalized = category.toLowerCase();

  if (normalized === "security") return "Security";
  if (normalized === "aviation") return "Aviation";
  if (normalized === "politics") return "Politics";
  if (normalized === "economy") return "Economy";

  return "General";
}

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function DashboardPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [sources, setSources] = useState<FeedSourceItem[]>([]);
  const [user, setUser] = useState<UserItem | null>(null);

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [term, setTerm] = useState("");
  const [category, setCategory] = useState("general");

  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");

  const [search, setSearch] = useState("");
  const [selectedSeverity, setSelectedSeverity] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [creatingSource, setCreatingSource] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState("");

  function authHeaders(activeToken = token) {
    return {
      Authorization: `Bearer ${activeToken}`,
    };
  }

  function logout() {
    localStorage.removeItem("sentinelboard_token");
    setToken(null);
    setUser(null);
    setEvents([]);
    setWatchlist([]);
    setSources([]);
  }

  async function fetchMe(activeToken = token) {
    const response = await axios.get<UserItem>(`${API_URL}/auth/me`, {
      headers: authHeaders(activeToken),
    });

    setUser(response.data);
  }

  async function fetchEvents(activeToken = token) {
    const response = await axios.get<EventItem[]>(`${API_URL}/events/`, {
      headers: authHeaders(activeToken),
    });

    setEvents(response.data);
  }

  async function fetchWatchlist(activeToken = token) {
    const response = await axios.get<WatchlistItem[]>(
      `${API_URL}/watchlists/`,
      {
        headers: authHeaders(activeToken),
      }
    );

    setWatchlist(response.data);
  }

  async function fetchSources(activeToken = token) {
    const response = await axios.get<FeedSourceItem[]>(`${API_URL}/sources/`, {
      headers: authHeaders(activeToken),
    });

    setSources(response.data);
  }

  async function refreshData(activeToken = token) {
    if (!activeToken) {
      setLoading(false);
      return;
    }

    try {
      setError("");

      await Promise.all([
        fetchMe(activeToken),
        fetchEvents(activeToken),
        fetchWatchlist(activeToken),
        fetchSources(activeToken),
      ]);
    } catch {
      setError("Could not load authenticated SentinelBoard data.");
      logout();
    } finally {
      setLoading(false);
    }
  }

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!username.trim() || !password.trim()) {
      return;
    }

    try {
      setAuthLoading(true);
      setError("");

      if (authMode === "register") {
        await axios.post(`${API_URL}/auth/register`, {
          username: username.trim(),
          password,
        });
      }

      const response = await axios.post(`${API_URL}/auth/login`, {
        username: username.trim(),
        password,
      });

      const accessToken = response.data.access_token;

      localStorage.setItem("sentinelboard_token", accessToken);
      setToken(accessToken);
      setUsername("");
      setPassword("");

      await refreshData(accessToken);
    } catch (error: any) {
      console.error("[auth error]", error);
      console.error("[auth response]", error?.response?.data);

      const detail = error?.response?.data?.detail;

      if (typeof detail === "string") {
        setError(detail);
      } else if (Array.isArray(detail)) {
        setError(detail.map((item) => item.msg).join(", "));
      } else if (error?.message) {
        setError(error.message);
      } else {
        setError("Authentication failed. Check the backend logs.");
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function createWatchlistTerm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!term.trim() || !token) {
      return;
    }

    try {
      setCreating(true);
      setError("");

      await axios.post(
        `${API_URL}/watchlists/`,
        {
          term: term.trim(),
          category: category.trim() || "general",
        },
        {
          headers: authHeaders(),
        }
      );

      setTerm("");
      setCategory("general");

      await refreshData();
    } catch {
      setError("Could not create watchlist term.");
    } finally {
      setCreating(false);
    }
  }

  async function createFeedSource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!sourceName.trim() || !sourceUrl.trim() || !token) {
      return;
    }

    try {
      setCreatingSource(true);
      setError("");

      await axios.post(
        `${API_URL}/sources/`,
        {
          name: sourceName.trim(),
          url: sourceUrl.trim(),
          enabled: true,
        },
        {
          headers: authHeaders(),
        }
      );

      setSourceName("");
      setSourceUrl("");

      await refreshData();
    } catch (error: any) {
      setError(error?.response?.data?.detail || "Could not create RSS source.");
    } finally {
      setCreatingSource(false);
    }
  }

  async function deleteFeedSource(sourceId: number) {
    if (!token) {
      return;
    }

    try {
      setError("");

      await axios.delete(`${API_URL}/sources/${sourceId}`, {
        headers: authHeaders(),
      });

      await refreshData();
    } catch {
      setError("Could not delete RSS source.");
    }
  }

  useEffect(() => {
    const storedToken = localStorage.getItem("sentinelboard_token");

    if (!storedToken) {
      setLoading(false);
      return;
    }

    setToken(storedToken);
    refreshData(storedToken);
  }, []);

  useEffect(() => {
    if (!token || !user) {
      return;
    }

    const socketUrl = `${WS_URL}?token=${encodeURIComponent(token)}`;

    console.log("[websocket] attempting authenticated connection to:", socketUrl);

    const socket = new WebSocket(socketUrl);

    socket.onopen = () => {
      console.log("[websocket] connected");
      setError("");
    };

    socket.onmessage = (message) => {
      console.log("[websocket] message received:", message.data);

      try {
        const payload = JSON.parse(message.data);

        if (payload.type === "connected") {
          console.log("[websocket]", payload.message);
          return;
        }

        if (payload.type === "event.created") {
          setEvents((currentEvents) => {
            const alreadyExists = currentEvents.some(
              (event) => event.id === payload.event.id
            );

            if (alreadyExists) {
              return currentEvents;
            }

            return [payload.event, ...currentEvents].slice(0, 100);
          });
        }
      } catch (error) {
        console.error("[websocket] invalid message:", error);
      }
    };

    socket.onerror = (event) => {
      console.error("[websocket] error:", event);
      setError("Live WebSocket connection failed.");
    };

    socket.onclose = (event) => {
      console.log("[websocket] disconnected:", {
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean,
      });
    };

    return () => {
      socket.close();
    };
  }, [token, user]);

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const loweredSearch = search.toLowerCase();

      const matchesSearch =
        event.title.toLowerCase().includes(loweredSearch) ||
        event.source.toLowerCase().includes(loweredSearch) ||
        event.matched_term?.toLowerCase().includes(loweredSearch) ||
        event.category?.toLowerCase().includes(loweredSearch) ||
        event.rationale?.toLowerCase().includes(loweredSearch);

      const matchesSeverity =
        selectedSeverity === "all" ||
        String(event.severity) === selectedSeverity;

      const matchesCategory =
        selectedCategory === "all" ||
        event.category?.toLowerCase() === selectedCategory;

      return matchesSearch && matchesSeverity && matchesCategory;
    });
  }, [events, search, selectedSeverity, selectedCategory]);

  const criticalCount = events.filter((event) => event.severity >= 5).length;
  const highCount = events.filter((event) => event.severity === 4).length;
  const averageConfidence =
    events.length === 0
      ? 0
      : Math.round(
          events.reduce((total, event) => total + (event.confidence ?? 50), 0) /
            events.length
        );

  if (!token || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#05070d] px-6 text-zinc-100">
        <section className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.03] p-8 shadow-2xl">
          <p className="mb-2 text-sm uppercase tracking-[0.4em] text-cyan-400">
            SentinelBoard
          </p>

          <h1 className="text-3xl font-bold">
            {authMode === "login" ? "Login" : "Create Account"}
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Access your private watchlists and real-time intelligence stream.
          </p>

          {error && (
            <div className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={submitAuth} className="mt-6 space-y-4">
            <div>
              <label className="mb-2 block text-sm text-zinc-300">
                Username
              </label>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="operator"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition placeholder:text-zinc-600 focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-zinc-300">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition placeholder:text-zinc-600 focus:border-cyan-400/60"
              />
            </div>

            <button
              disabled={authLoading}
              className="w-full rounded-xl bg-cyan-400 px-4 py-3 text-sm font-bold text-black transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {authLoading
                ? "Working..."
                : authMode === "login"
                  ? "Login"
                  : "Register"}
            </button>
          </form>

          <button
            onClick={() =>
              setAuthMode(authMode === "login" ? "register" : "login")
            }
            className="mt-5 w-full text-sm text-cyan-300 hover:text-cyan-200"
          >
            {authMode === "login"
              ? "Need an account? Register"
              : "Already have an account? Login"}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#05070d] text-zinc-100">
      <section className="border-b border-white/10 bg-black/30">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 text-sm uppercase tracking-[0.4em] text-cyan-400">
              SentinelBoard
            </p>

            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
              Intelligence Monitoring Dashboard
            </h1>

            <p className="mt-3 max-w-2xl text-zinc-400">
              Logged in as{" "}
              <span className="text-cyan-300">{user.username}</span>. Your
              watchlists, RSS sources, event stream, and scoring pipeline are
              user-specific.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => refreshData()}
              className="rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-5 py-3 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
            >
              Refresh Data
            </button>

            <button
              onClick={logout}
              className="rounded-xl border border-red-400/40 bg-red-400/10 px-5 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-400/20"
            >
              Logout
            </button>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-6 py-6 md:grid-cols-6">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-sm text-zinc-400">Your Events</p>
          <p className="mt-2 text-3xl font-bold">{events.length}</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-sm text-zinc-400">Watchlist Terms</p>
          <p className="mt-2 text-3xl font-bold">{watchlist.length}</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-sm text-zinc-400">RSS Sources</p>
          <p className="mt-2 text-3xl font-bold">{sources.length}</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-sm text-zinc-400">Avg Confidence</p>
          <p className="mt-2 text-3xl font-bold">{averageConfidence}%</p>
        </div>

        <div className="rounded-2xl border border-orange-500/20 bg-orange-500/[0.04] p-5">
          <p className="text-sm text-orange-300">High Severity</p>
          <p className="mt-2 text-3xl font-bold">{highCount}</p>
        </div>

        <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-5">
          <p className="text-sm text-red-300">Critical</p>
          <p className="mt-2 text-3xl font-bold">{criticalCount}</p>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-6 pb-10 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="text-xl font-semibold">Create Watchlist Term</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Add private terms for your collector stream to monitor.
            </p>

            <form onSubmit={createWatchlistTerm} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-sm text-zinc-300">
                  Term
                </label>
                <input
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  placeholder="Ramstein"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition placeholder:text-zinc-600 focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-zinc-300">
                  Category
                </label>
                <input
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  placeholder="aviation"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition placeholder:text-zinc-600 focus:border-cyan-400/60"
                />
              </div>

              <button
                disabled={creating}
                className="w-full rounded-xl bg-cyan-400 px-4 py-3 text-sm font-bold text-black transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? "Creating..." : "Add Term"}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="text-xl font-semibold">Add RSS Source</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Add public RSS feeds for the collector worker to monitor.
            </p>

            <form onSubmit={createFeedSource} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-sm text-zinc-300">
                  Source Name
                </label>
                <input
                  value={sourceName}
                  onChange={(event) => setSourceName(event.target.value)}
                  placeholder="BBC World"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition placeholder:text-zinc-600 focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-zinc-300">
                  RSS URL
                </label>
                <input
                  value={sourceUrl}
                  onChange={(event) => setSourceUrl(event.target.value)}
                  placeholder="https://feeds.bbci.co.uk/news/world/rss.xml"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition placeholder:text-zinc-600 focus:border-cyan-400/60"
                />
              </div>

              <button
                disabled={creatingSource}
                className="w-full rounded-xl bg-cyan-400 px-4 py-3 text-sm font-bold text-black transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creatingSource ? "Adding..." : "Add RSS Source"}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="text-xl font-semibold">RSS Sources</h2>

            <div className="mt-4 space-y-3">
              {sources.length === 0 ? (
                <p className="text-sm text-zinc-500">No RSS sources yet.</p>
              ) : (
                sources.map((source) => (
                  <div
                    key={source.id}
                    className="rounded-xl border border-white/10 bg-black/30 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{source.name}</p>
                        <p className="mt-1 break-all text-xs text-zinc-500">
                          {source.url}
                        </p>
                        <p className="mt-2 text-xs uppercase tracking-wider text-cyan-400">
                          {source.enabled ? "Enabled" : "Disabled"}
                        </p>
                      </div>

                      <button
                        onClick={() => deleteFeedSource(source.id)}
                        className="rounded-lg border border-red-400/30 px-2 py-1 text-xs text-red-300 hover:bg-red-400/10"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="text-xl font-semibold">Your Watchlist</h2>

            <div className="mt-4 space-y-3">
              {watchlist.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  No watchlist terms yet.
                </p>
              ) : (
                watchlist.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-black/30 p-4"
                  >
                    <p className="font-semibold">{item.term}</p>
                    <p className="mt-1 text-xs uppercase tracking-wider text-cyan-400">
                      {item.category}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex flex-col gap-4 border-b border-white/10 pb-5 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="text-xl font-semibold">Private Event Stream</h2>
              <p className="mt-1 text-sm text-zinc-400">
                Authenticated WebSocket stream with category, confidence, and
                scoring rationale.
              </p>
            </div>

            <div className="flex flex-col gap-3 md:flex-row">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search events..."
                className="rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition placeholder:text-zinc-600 focus:border-cyan-400/60"
              />

              <select
                value={selectedSeverity}
                onChange={(event) => setSelectedSeverity(event.target.value)}
                className="rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition focus:border-cyan-400/60"
              >
                <option value="all">All Severity</option>
                <option value="5">Critical</option>
                <option value="4">High</option>
                <option value="3">Medium</option>
                <option value="2">Low</option>
                <option value="1">Info</option>
              </select>

              <select
                value={selectedCategory}
                onChange={(event) => setSelectedCategory(event.target.value)}
                className="rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none transition focus:border-cyan-400/60"
              >
                <option value="all">All Categories</option>
                <option value="security">Security</option>
                <option value="aviation">Aviation</option>
                <option value="politics">Politics</option>
                <option value="economy">Economy</option>
                <option value="general">General</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-zinc-500">
              Loading SentinelBoard data...
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="py-16 text-center text-zinc-500">
              No matching events found.
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {filteredEvents.map((event) => (
                <article
                  key={event.id}
                  className="rounded-2xl border border-white/10 bg-black/30 p-5 transition hover:border-cyan-400/30"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="mb-3 flex flex-wrap gap-2">
                        <span
                          className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold ${severityClass(
                            event.severity
                          )}`}
                        >
                          {severityLabel(event.severity)}
                        </span>

                        <span className="w-fit rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
                          {categoryLabel(event.category)}
                        </span>

                        <span className="w-fit rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                          Confidence {event.confidence ?? 50}%
                        </span>
                      </div>

                      <h3 className="text-lg font-semibold">{event.title}</h3>

                      <p className="mt-2 text-sm text-zinc-400">
                        {event.summary || "No summary available."}
                      </p>

                      {event.rationale && (
                        <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-zinc-400">
                          <span className="text-zinc-300">Assessment:</span>{" "}
                          {event.rationale}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3 text-xs text-zinc-500">
                    <span>Source: {event.source}</span>

                    {event.matched_term && (
                      <span>Matched: {event.matched_term}</span>
                    )}

                    <span>Category: {categoryLabel(event.category)}</span>

                    <span>Confidence: {event.confidence ?? 50}%</span>

                    <span>{formatDate(event.created_at)}</span>

                    {event.url && (
                      <a
                        href={event.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-400 hover:text-cyan-300"
                      >
                        Open source
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}