import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  DEFAULT_GITHUB_USERNAME,
  DEFAULT_PROJECTS,
  STORAGE_KEYS,
  fetchAllGithubRepos,
  repoToProject,
  loadSavedGithubUser,
  saveGithubUser,
} from "../utils/githubProjects";

const ADMIN_EMAIL = "shahikhan2022@gmail.com";
const ADMIN_PASS = "Abcd@1234";

function normalizeLink(url = "") {
  return url.trim().toLowerCase().replace(/\/+$/, "");
}

export default function AdminModal({
  isOpen,
  onClose,
  currentProjects,
  onSaveProjects,
  isAuthenticated,
  onAuthChange,
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <AdminModalContent
          onClose={onClose}
          currentProjects={currentProjects}
          onSaveProjects={onSaveProjects}
          isAuthenticated={isAuthenticated}
          onAuthChange={onAuthChange}
        />
      )}
    </AnimatePresence>
  );
}

function AdminModalContent({
  onClose,
  currentProjects,
  onSaveProjects,
  isAuthenticated,
  onAuthChange,
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");

  const [githubUser, setGithubUser] = useState(() => loadSavedGithubUser());
  const [repos, setRepos] = useState([]);
  const [loading, setLoading] = useState(isAuthenticated);
  const [fetchError, setFetchError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState("all"); // "all" | "selected"
  const [hideForks, setHideForks] = useState(false);
  const [selectedLinks, setSelectedLinks] = useState(
    () => new Set(currentProjects.map((p) => normalizeLink(p.link)))
  );
  const [saveFeedback, setSaveFeedback] = useState("");

  // Lock body scroll & handle Escape key
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const loadRepos = useCallback(async (usernameToFetch) => {
    setLoading(true);
    setFetchError("");
    try {
      const fetched = await fetchAllGithubRepos(usernameToFetch);
      setRepos(fetched);
      saveGithubUser(usernameToFetch.trim());
    } catch (err) {
      setFetchError(err.message || "Failed to fetch GitHub repositories.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-fetch GitHub repos when authenticated on mount
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const userToFetch = githubUser || DEFAULT_GITHUB_USERNAME;
    fetchAllGithubRepos(userToFetch)
      .then((fetched) => {
        if (cancelled) return;
        setRepos(fetched);
        setFetchError("");
        saveGithubUser(userToFetch.trim());
      })
      .catch((err) => {
        if (cancelled) return;
        setFetchError(err.message || "Failed to fetch GitHub repositories.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const handleLogin = (e) => {
    e.preventDefault();
    if (email.trim().toLowerCase() === ADMIN_EMAIL && password === ADMIN_PASS) {
      setAuthError("");
      setLoading(true);
      try {
        sessionStorage.setItem(STORAGE_KEYS.ADMIN_AUTH, "true");
      } catch {
        // Ignore sessionStorage errors
      }
      onAuthChange(true);
      setPassword("");
    } else {
      setAuthError("Invalid email or password. Please try again.");
    }
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(STORAGE_KEYS.ADMIN_AUTH);
    } catch {
      // Ignore
    }
    onAuthChange(false);
    setEmail("");
    setPassword("");
  };

  const toggleRepo = (repo) => {
    const key = normalizeLink(repo.html_url);
    setSelectedLinks((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const filteredRepos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return repos.filter((repo) => {
      if (hideForks && repo.fork) return false;
      if (filterMode === "selected" && !selectedLinks.has(normalizeLink(repo.html_url))) {
        return false;
      }
      if (!q) return true;
      const hay = [
        repo.name,
        repo.description || "",
        repo.language || "",
        ...(repo.topics || []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [repos, searchQuery, filterMode, hideForks, selectedLinks]);

  const handleSelectAllVisible = () => {
    setSelectedLinks((prev) => {
      const next = new Set(prev);
      filteredRepos.forEach((r) => next.add(normalizeLink(r.html_url)));
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedLinks(new Set());
  };

  const handleResetDefaults = () => {
    onSaveProjects(DEFAULT_PROJECTS);
    setSelectedLinks(new Set(DEFAULT_PROJECTS.map((p) => normalizeLink(p.link))));
    setSaveFeedback("Reset to default projects.");
    setTimeout(() => setSaveFeedback(""), 2500);
  };

  const handleSave = () => {
    const selectedFromRepos = repos
      .filter((r) => selectedLinks.has(normalizeLink(r.html_url)))
      .map(repoToProject);

    // Keep any previously saved projects whose links are still selected even if not in current fetched list
    const repoLinkSet = new Set(selectedFromRepos.map((p) => normalizeLink(p.link)));
    const preserved = currentProjects.filter(
      (p) => selectedLinks.has(normalizeLink(p.link)) && !repoLinkSet.has(normalizeLink(p.link))
    );

    const finalProjects = [...selectedFromRepos, ...preserved];
    if (finalProjects.length === 0) {
      setFetchError("Please select at least 1 repository to display.");
      return;
    }

    setFetchError("");
    onSaveProjects(finalProjects);
    setSaveFeedback(`Saved ${finalProjects.length} project${finalProjects.length === 1 ? "" : "s"}!`);
    setTimeout(() => {
      setSaveFeedback("");
      onClose();
    }, 650);
  };

  const selectedCount = selectedLinks.size;
  const pageCount = Math.max(1, Math.ceil(selectedCount / 5));

  return (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(5, 5, 8, 0.82)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: isAuthenticated ? "820px" : "440px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              background: "linear-gradient(160deg, #15121A 0%, #0E0E11 100%)",
              border: "1px solid rgba(182, 0, 168, 0.3)",
              borderRadius: "28px",
              boxShadow: "0 24px 80px rgba(0, 0, 0, 0.7), 0 0 50px rgba(182, 0, 168, 0.12)",
              overflow: "hidden",
              color: "#D7E2EA",
              fontFamily: "'Kanit', sans-serif",
            }}
          >
            {/* Header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "1.25rem 1.5rem",
                borderBottom: "1px solid rgba(215,226,234,0.08)",
                background: "rgba(255,255,255,0.02)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "12px",
                    background: "linear-gradient(135deg, #B600A8 0%, #7621B0 60%, #BE4C00 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <div>
                  <h3
                    style={{
                      fontSize: "1.1rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                      lineHeight: 1.1,
                    }}
                  >
                    {isAuthenticated ? "Projects Admin" : "Admin Access"}
                  </h3>
                  <p style={{ fontSize: "0.75rem", color: "rgba(215,226,234,0.5)", fontWeight: 300 }}>
                    {isAuthenticated
                      ? "Select GitHub repositories to showcase on your portfolio"
                      : "Sign in to manage showcased GitHub projects"}
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    style={{
                      padding: "0.4rem 0.9rem",
                      borderRadius: "9999px",
                      border: "1px solid rgba(215,226,234,0.18)",
                      background: "rgba(255,255,255,0.04)",
                      color: "rgba(215,226,234,0.75)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.1em",
                      cursor: "pointer",
                      fontFamily: "'Kanit', sans-serif",
                    }}
                  >
                    Logout
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "9999px",
                    border: "1px solid rgba(215,226,234,0.15)",
                    background: "rgba(255,255,255,0.04)",
                    color: "#D7E2EA",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Body */}
            {!isAuthenticated ? (
              <form onSubmit={handleLogin} style={{ padding: "1.75rem 1.5rem", display: "flex", flexDirection: "column", gap: "1.1rem" }}>
                <div>
                  <label
                    htmlFor="admin-email"
                    style={{
                      display: "block",
                      fontSize: "0.75rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.12em",
                      color: "rgba(215,226,234,0.6)",
                      marginBottom: "0.45rem",
                    }}
                  >
                    Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="shahikhan2022@gmail.com"
                    autoFocus
                    style={{
                      width: "100%",
                      padding: "0.8rem 1rem",
                      borderRadius: "14px",
                      border: "1px solid rgba(215,226,234,0.18)",
                      background: "rgba(255,255,255,0.04)",
                      color: "#D7E2EA",
                      fontSize: "0.95rem",
                      fontFamily: "'Kanit', sans-serif",
                      outline: "none",
                    }}
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    style={{
                      display: "block",
                      fontSize: "0.75rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.12em",
                      color: "rgba(215,226,234,0.6)",
                      marginBottom: "0.45rem",
                    }}
                  >
                    Password
                  </label>
                  <div style={{ position: "relative" }}>
                    <input
                      id="admin-password"
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      style={{
                        width: "100%",
                        padding: "0.8rem 3.5rem 0.8rem 1rem",
                        borderRadius: "14px",
                        border: "1px solid rgba(215,226,234,0.18)",
                        background: "rgba(255,255,255,0.04)",
                        color: "#D7E2EA",
                        fontSize: "0.95rem",
                        fontFamily: "'Kanit', sans-serif",
                        outline: "none",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      style={{
                        position: "absolute",
                        right: "0.75rem",
                        top: "50%",
                        transform: "translateY(-50%)",
                        background: "transparent",
                        border: "none",
                        color: "rgba(215,226,234,0.55)",
                        fontSize: "0.75rem",
                        cursor: "pointer",
                        fontFamily: "'Kanit', sans-serif",
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                      }}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                {authError && (
                  <p
                    style={{
                      fontSize: "0.82rem",
                      color: "#FB7185",
                      background: "rgba(225, 29, 72, 0.12)",
                      border: "1px solid rgba(225, 29, 72, 0.3)",
                      borderRadius: "12px",
                      padding: "0.65rem 0.9rem",
                    }}
                  >
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  style={{
                    marginTop: "0.4rem",
                    width: "100%",
                    padding: "0.85rem 1.25rem",
                    borderRadius: "9999px",
                    border: "none",
                    cursor: "pointer",
                    background: "linear-gradient(123deg, #B600A8 0%, #7621B0 60%, #BE4C00 100%)",
                    color: "#fff",
                    fontFamily: "'Kanit', sans-serif",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.14em",
                    boxShadow: "0 8px 24px rgba(182, 0, 168, 0.3)",
                  }}
                >
                  Login to Admin Panel
                </button>
              </form>
            ) : (
              <>
                {/* Controls bar */}
                <div
                  style={{
                    padding: "1rem 1.5rem",
                    borderBottom: "1px solid rgba(215,226,234,0.08)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.75rem",
                  }}
                >
                  {/* GitHub Username Row */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      loadRepos(githubUser);
                    }}
                    style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}
                  >
                    <div style={{ flex: 1, minWidth: "180px", display: "flex", alignItems: "center", gap: "0.5rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(215,226,234,0.15)", borderRadius: "12px", padding: "0.45rem 0.85rem" }}>
                      <span style={{ fontSize: "0.8rem", color: "rgba(215,226,234,0.4)" }}>github.com/</span>
                      <input
                        type="text"
                        value={githubUser}
                        onChange={(e) => setGithubUser(e.target.value)}
                        placeholder="shelby-io1"
                        style={{
                          flex: 1,
                          background: "transparent",
                          border: "none",
                          color: "#D7E2EA",
                          fontSize: "0.88rem",
                          fontFamily: "'Kanit', sans-serif",
                          outline: "none",
                          minWidth: 0,
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      style={{
                        padding: "0.55rem 1.1rem",
                        borderRadius: "12px",
                        border: "1px solid rgba(182,0,168,0.5)",
                        background: "rgba(182,0,168,0.15)",
                        color: "#E879F9",
                        fontSize: "0.78rem",
                        fontWeight: 500,
                        textTransform: "uppercase",
                        letterSpacing: "0.1em",
                        cursor: loading ? "wait" : "pointer",
                        fontFamily: "'Kanit', sans-serif",
                      }}
                    >
                      {loading ? "Fetching..." : "Refresh Repos"}
                    </button>
                    <span
                      style={{
                        fontSize: "0.76rem",
                        padding: "0.35rem 0.8rem",
                        borderRadius: "9999px",
                        background: "rgba(118,33,176,0.2)",
                        border: "1px solid rgba(118,33,176,0.4)",
                        color: "#D8B4FE",
                        letterSpacing: "0.06em",
                      }}
                    >
                      {selectedCount} Selected · {pageCount} {pageCount === 1 ? "Page" : "Pages"}
                    </span>
                  </form>

                  {/* Search + Filter Row */}
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search repositories by name, language, or description..."
                      style={{
                        flex: 1,
                        minWidth: "200px",
                        padding: "0.5rem 0.85rem",
                        borderRadius: "12px",
                        border: "1px solid rgba(215,226,234,0.14)",
                        background: "rgba(255,255,255,0.03)",
                        color: "#D7E2EA",
                        fontSize: "0.84rem",
                        fontFamily: "'Kanit', sans-serif",
                        outline: "none",
                      }}
                    />

                    <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                      {[
                        ["all", `All (${repos.length})`],
                        ["selected", `Selected (${selectedCount})`],
                      ].map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setFilterMode(mode)}
                          style={{
                            padding: "0.42rem 0.75rem",
                            borderRadius: "10px",
                            border: filterMode === mode ? "1px solid #B600A8" : "1px solid rgba(215,226,234,0.12)",
                            background: filterMode === mode ? "rgba(182,0,168,0.2)" : "rgba(255,255,255,0.03)",
                            color: filterMode === mode ? "#F5D0FE" : "rgba(215,226,234,0.65)",
                            fontSize: "0.74rem",
                            cursor: "pointer",
                            fontFamily: "'Kanit', sans-serif",
                          }}
                        >
                          {label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setHideForks((v) => !v)}
                        style={{
                          padding: "0.42rem 0.75rem",
                          borderRadius: "10px",
                          border: hideForks ? "1px solid #7621B0" : "1px solid rgba(215,226,234,0.12)",
                          background: hideForks ? "rgba(118,33,176,0.2)" : "rgba(255,255,255,0.03)",
                          color: hideForks ? "#E9D5FF" : "rgba(215,226,234,0.65)",
                          fontSize: "0.74rem",
                          cursor: "pointer",
                          fontFamily: "'Kanit', sans-serif",
                        }}
                      >
                        {hideForks ? "Forks Hidden" : "Hide Forks"}
                      </button>
                    </div>
                  </div>

                  {/* Quick bulk actions */}
                  <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center", fontSize: "0.74rem" }}>
                    <button
                      type="button"
                      onClick={handleSelectAllVisible}
                      style={{ background: "none", border: "none", color: "#E879F9", cursor: "pointer", fontFamily: "'Kanit', sans-serif", padding: 0 }}
                    >
                      Select all visible
                    </button>
                    <span style={{ color: "rgba(215,226,234,0.2)" }}>·</span>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      style={{ background: "none", border: "none", color: "rgba(215,226,234,0.6)", cursor: "pointer", fontFamily: "'Kanit', sans-serif", padding: 0 }}
                    >
                      Clear selection
                    </button>
                    <span style={{ color: "rgba(215,226,234,0.2)" }}>·</span>
                    <button
                      type="button"
                      onClick={handleResetDefaults}
                      style={{ background: "none", border: "none", color: "rgba(215,226,234,0.6)", cursor: "pointer", fontFamily: "'Kanit', sans-serif", padding: 0 }}
                    >
                      Reset to defaults
                    </button>
                  </div>
                </div>

                {/* Repo List */}
                <div
                  style={{
                    flex: 1,
                    overflowY: "auto",
                    padding: "1rem 1.5rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.65rem",
                    minHeight: "240px",
                  }}
                >
                  {fetchError && (
                    <div
                      style={{
                        padding: "0.75rem 1rem",
                        borderRadius: "14px",
                        background: "rgba(225, 29, 72, 0.12)",
                        border: "1px solid rgba(225, 29, 72, 0.3)",
                        color: "#FDA4AF",
                        fontSize: "0.84rem",
                      }}
                    >
                      {fetchError}
                    </div>
                  )}

                  {loading ? (
                    <div style={{ padding: "3rem 1rem", textAlign: "center", color: "rgba(215,226,234,0.55)" }}>
                      <p style={{ fontSize: "0.95rem", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                        Fetching GitHub repositories for @{githubUser}...
                      </p>
                    </div>
                  ) : filteredRepos.length === 0 ? (
                    <div style={{ padding: "2.5rem 1rem", textAlign: "center", color: "rgba(215,226,234,0.45)" }}>
                      <p style={{ fontSize: "0.9rem" }}>
                        {repos.length === 0
                          ? "No public repositories found."
                          : "No repositories match your current search/filter."}
                      </p>
                    </div>
                  ) : (
                    filteredRepos.map((repo) => {
                      const isChecked = selectedLinks.has(normalizeLink(repo.html_url));
                      return (
                        <div
                          key={repo.id}
                          onClick={() => toggleRepo(repo)}
                          role="checkbox"
                          aria-checked={isChecked}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === " " || e.key === "Enter") {
                              e.preventDefault();
                              toggleRepo(repo);
                            }
                          }}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "0.85rem",
                            padding: "0.85rem 1rem",
                            borderRadius: "16px",
                            cursor: "pointer",
                            border: isChecked
                              ? "1px solid rgba(182, 0, 168, 0.65)"
                              : "1px solid rgba(215, 226, 234, 0.1)",
                            background: isChecked
                              ? "linear-gradient(135deg, rgba(182,0,168,0.14) 0%, rgba(118,33,176,0.08) 100%)"
                              : "rgba(255, 255, 255, 0.025)",
                            transition: "border-color 0.15s ease, background 0.15s ease",
                          }}
                        >
                          {/* Custom Checkbox */}
                          <div
                            style={{
                              width: "22px",
                              height: "22px",
                              borderRadius: "7px",
                              flexShrink: 0,
                              marginTop: "2px",
                              border: isChecked ? "none" : "1.5px solid rgba(215,226,234,0.3)",
                              background: isChecked
                                ? "linear-gradient(135deg, #B600A8, #7621B0)"
                                : "transparent",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            {isChecked && (
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </div>

                          {/* Repo Details */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                              <span style={{ fontWeight: 600, fontSize: "0.95rem", color: "#D7E2EA" }}>
                                {repo.name}
                              </span>
                              {repo.language && (
                                <span
                                  style={{
                                    fontSize: "0.68rem",
                                    padding: "0.12rem 0.55rem",
                                    borderRadius: "9999px",
                                    border: "1px solid rgba(182,0,168,0.4)",
                                    background: "rgba(182,0,168,0.12)",
                                    color: "#F0ABFC",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.06em",
                                  }}
                                >
                                  {repo.language}
                                </span>
                              )}
                              {repo.fork && (
                                <span
                                  style={{
                                    fontSize: "0.66rem",
                                    padding: "0.1rem 0.5rem",
                                    borderRadius: "9999px",
                                    border: "1px solid rgba(215,226,234,0.18)",
                                    color: "rgba(215,226,234,0.5)",
                                  }}
                                >
                                  Fork
                                </span>
                              )}
                              {repo.stargazers_count > 0 && (
                                <span style={{ fontSize: "0.72rem", color: "#FACC15" }}>
                                  ★ {repo.stargazers_count}
                                </span>
                              )}
                            </div>
                            <p
                              style={{
                                fontSize: "0.8rem",
                                color: "rgba(215,226,234,0.55)",
                                fontWeight: 300,
                                marginTop: "0.2rem",
                                lineHeight: 1.45,
                              }}
                            >
                              {repo.description || "No description provided."}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Footer */}
                <div
                  style={{
                    padding: "1rem 1.5rem",
                    borderTop: "1px solid rgba(215,226,234,0.08)",
                    background: "rgba(255,255,255,0.02)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                    flexWrap: "wrap",
                  }}
                >
                  <span style={{ fontSize: "0.8rem", color: saveFeedback ? "#34D399" : "rgba(215,226,234,0.5)" }}>
                    {saveFeedback || "Projects display 5 per page in the carousel."}
                  </span>

                  <div style={{ display: "flex", gap: "0.6rem" }}>
                    <button
                      type="button"
                      onClick={onClose}
                      style={{
                        padding: "0.6rem 1.2rem",
                        borderRadius: "9999px",
                        border: "1px solid rgba(215,226,234,0.18)",
                        background: "transparent",
                        color: "#D7E2EA",
                        fontSize: "0.8rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.1em",
                        cursor: "pointer",
                        fontFamily: "'Kanit', sans-serif",
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSave}
                      style={{
                        padding: "0.6rem 1.5rem",
                        borderRadius: "9999px",
                        border: "none",
                        background: "linear-gradient(123deg, #B600A8 0%, #7621B0 60%, #BE4C00 100%)",
                        color: "#fff",
                        fontSize: "0.8rem",
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.12em",
                        cursor: "pointer",
                        fontFamily: "'Kanit', sans-serif",
                        boxShadow: "0 6px 20px rgba(182, 0, 168, 0.3)",
                      }}
                    >
                      Save &amp; Apply ({selectedCount})
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
  );
}
