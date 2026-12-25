export const DEFAULT_GITHUB_USERNAME = "shelby-io1";

export const STORAGE_KEYS = {
  PROJECTS: "szk_portfolio_projects_v1",
  GITHUB_USER: "szk_portfolio_github_user_v1",
  ADMIN_AUTH: "szk_portfolio_admin_auth_v1",
};

export const DEFAULT_PROJECTS = [
  {
    id: "default-cineverse",
    repoName: "Cineverse-Movie-Ticket-Booking",
    name: "Cineverse",
    category: "Movie Ticket Booking App",
    desc: "A full-featured cinema booking experience — browse movies, pick seats, and checkout seamlessly.",
    link: "https://github.com/shelby-io1/Cineverse-Movie-Ticket-Booking",
    accent: "#E50914",
    tags: ["React", "UI/UX", "Booking System"],
  },
  {
    id: "default-smart-student",
    repoName: "Smart-Student-Companion",
    name: "Smart Student Companion",
    category: "AI-Powered Study Tool",
    desc: "An AI-integrated study assistant that helps students organise notes, quiz themselves, and track progress.",
    link: "https://github.com/shelby-io1/Smart-Student-Companion",
    accent: "#4F46E5",
    tags: ["AI", "Education", "Productivity"],
  },
  {
    id: "default-quickbite",
    repoName: "QuickBite-Food-Delivery-App",
    name: "QuickBite",
    category: "Food Delivery App",
    desc: "A fast, intuitive food delivery app with real-time order tracking, smart restaurant discovery, and one-tap reorders.",
    link: "https://github.com/shelby-io1/QuickBite-Food-Delivery-App",
    accent: "#F97316",
    tags: ["App Dev", "Real-time", "Maps"],
  },
  {
    id: "default-fittrack",
    repoName: "FitTrack-Fitness-App",
    name: "FitTrack",
    category: "Fitness & Wellness App",
    desc: "A personal fitness companion for logging workouts, visualising progress, and staying accountable to your health goals.",
    link: "https://github.com/shelby-io1/FitTrack-Fitness-App",
    accent: "#10B981",
    tags: ["Health", "Data Viz", "Mobile"],
  },
];

const ACCENT_PALETTE = [
  "#E50914",
  "#4F46E5",
  "#F97316",
  "#10B981",
  "#B600A8",
  "#7621B0",
  "#06B6D4",
  "#EC4899",
  "#EAB308",
  "#8B5CF6",
];

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function formatRepoDisplayName(repoName) {
  return repoName
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function repoToProject(repo) {
  // Preserve curated metadata if this repo matches one of the default featured projects
  const curated = DEFAULT_PROJECTS.find(
    (p) =>
      p.link.toLowerCase() === (repo.html_url || "").toLowerCase() ||
      (p.repoName && p.repoName.toLowerCase() === (repo.name || "").toLowerCase())
  );

  if (curated) {
    return {
      ...curated,
      id: String(repo.id),
      repoName: repo.name,
      link: repo.html_url,
      stars: repo.stargazers_count ?? 0,
      language: repo.language || "",
      updatedAt: repo.updated_at || "",
    };
  }

  const accent = ACCENT_PALETTE[hashString(repo.name || String(repo.id)) % ACCENT_PALETTE.length];
  const rawTags = [];
  if (repo.language) rawTags.push(repo.language);
  if (Array.isArray(repo.topics)) {
    for (const topic of repo.topics) {
      if (rawTags.length >= 3) break;
      if (!rawTags.some((t) => t.toLowerCase() === topic.toLowerCase())) {
        rawTags.push(topic.replace(/-/g, " "));
      }
    }
  }
  if (rawTags.length === 0) {
    rawTags.push("Open Source", "GitHub");
  }

  return {
    id: String(repo.id),
    repoName: repo.name,
    name: formatRepoDisplayName(repo.name),
    category: repo.language ? `${repo.language} Project` : "Open Source Project",
    desc:
      repo.description?.trim() ||
      `Explore ${formatRepoDisplayName(repo.name)} on GitHub — built and maintained by ${repo.owner?.login || DEFAULT_GITHUB_USERNAME}.`,
    link: repo.html_url,
    accent,
    tags: rawTags.slice(0, 3),
    stars: repo.stargazers_count ?? 0,
    language: repo.language || "",
    updatedAt: repo.updated_at || "",
  };
}

export async function fetchAllGithubRepos(username = DEFAULT_GITHUB_USERNAME) {
  const cleanUser = username.trim();
  if (!cleanUser) {
    throw new Error("Please enter a GitHub username.");
  }

  const allRepos = [];
  let page = 1;
  const perPage = 100;

  while (page <= 10) {
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(cleanUser)}/repos?per_page=${perPage}&page=${page}&sort=updated`,
      {
        headers: {
          Accept: "application/vnd.github+json",
        },
      }
    );

    if (res.status === 404) {
      throw new Error(`GitHub user "${cleanUser}" was not found.`);
    }
    if (res.status === 403) {
      throw new Error("GitHub API rate limit reached. Please wait a minute and try again.");
    }
    if (!res.ok) {
      throw new Error(`GitHub API error (${res.status}). Could not fetch repositories.`);
    }

    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) {
      break;
    }

    allRepos.push(...batch);
    if (batch.length < perPage) {
      break;
    }
    page += 1;
  }

  return allRepos;
}

export function loadSavedProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    if (!raw) return DEFAULT_PROJECTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return DEFAULT_PROJECTS;
  } catch {
    return DEFAULT_PROJECTS;
  }
}

export function saveProjects(projects) {
  try {
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedGithubUser() {
  try {
    return localStorage.getItem(STORAGE_KEYS.GITHUB_USER) || DEFAULT_GITHUB_USERNAME;
  } catch {
    return DEFAULT_GITHUB_USERNAME;
  }
}

export function saveGithubUser(username) {
  try {
    localStorage.setItem(STORAGE_KEYS.GITHUB_USER, username);
  } catch {
    // Ignore storage errors
  }
}
