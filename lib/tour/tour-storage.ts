const SKIP_ALL_KEY = "team_tour_skip_all";
const PAGE_SKIP_PREFIX = "team_tour_page_skip:";
const QUICK_GUIDE_SEEN_PREFIX = "team_guide_seen:";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function isTourSkipAllEnabled(): boolean {
  if (!isBrowser()) return false;
  return localStorage.getItem(SKIP_ALL_KEY) === "true";
}

export function setTourSkipAll(enabled: boolean): void {
  if (!isBrowser()) return;
  if (enabled) {
    localStorage.setItem(SKIP_ALL_KEY, "true");
  } else {
    localStorage.removeItem(SKIP_ALL_KEY);
  }
}

export function clearTourSkipAll(): void {
  if (!isBrowser()) return;
  localStorage.removeItem(SKIP_ALL_KEY);
}

export function isPageTourSkipped(pageId: string): boolean {
  if (!isBrowser()) return false;
  return localStorage.getItem(`${PAGE_SKIP_PREFIX}${pageId}`) === "true";
}

export function setPageTourSkipped(pageId: string, skipped = true): void {
  if (!isBrowser()) return;
  if (skipped) {
    localStorage.setItem(`${PAGE_SKIP_PREFIX}${pageId}`, "true");
  } else {
    localStorage.removeItem(`${PAGE_SKIP_PREFIX}${pageId}`);
  }
}

/**
 * Per-page Quick Guide Story dismissal ("Don't show on next visit").
 * Shares skip-all state cleanly and stays 100% safe for SSR.
 */
export function isQuickGuideDismissed(pageId: string): boolean {
  if (!isBrowser()) return false;
  if (isTourSkipAllEnabled()) return true;
  return (
    localStorage.getItem(`${QUICK_GUIDE_SEEN_PREFIX}${pageId}`) === "true" ||
    localStorage.getItem(`${PAGE_SKIP_PREFIX}${pageId}`) === "true"
  );
}

export function setQuickGuideDismissed(pageId: string, dismissed = true): void {
  if (!isBrowser()) return;
  if (dismissed) {
    localStorage.setItem(`${QUICK_GUIDE_SEEN_PREFIX}${pageId}`, "true");
    localStorage.setItem(`${PAGE_SKIP_PREFIX}${pageId}`, "true");
  } else {
    localStorage.removeItem(`${QUICK_GUIDE_SEEN_PREFIX}${pageId}`);
    localStorage.removeItem(`${PAGE_SKIP_PREFIX}${pageId}`);
  }
}

export function listDismissedQuickGuides(): string[] {
  if (!isBrowser()) return [];
  const ids = new Set<string>();
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (key.startsWith(QUICK_GUIDE_SEEN_PREFIX) && localStorage.getItem(key) === "true") {
      ids.add(key.slice(QUICK_GUIDE_SEEN_PREFIX.length));
    } else if (key.startsWith(PAGE_SKIP_PREFIX) && localStorage.getItem(key) === "true") {
      ids.add(key.slice(PAGE_SKIP_PREFIX.length));
    }
  }
  return Array.from(ids);
}

export function hydrateHelpPreferences(params: {
  dismissedGuides?: string[];
  skipAll?: boolean;
}): void {
  if (!isBrowser()) return;
  if (typeof params.skipAll === "boolean") {
    setTourSkipAll(params.skipAll);
  }
  if (Array.isArray(params.dismissedGuides)) {
    for (const id of params.dismissedGuides) {
      if (typeof id === "string" && id.trim()) {
        setQuickGuideDismissed(id.trim(), true);
      }
    }
  }
}

export function resetAllGuides(): void {
  if (!isBrowser()) return;
  localStorage.removeItem(SKIP_ALL_KEY);
  const toRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (key.startsWith(QUICK_GUIDE_SEEN_PREFIX) || key.startsWith(PAGE_SKIP_PREFIX)) {
      toRemove.push(key);
    }
  }
  for (const key of toRemove) {
    localStorage.removeItem(key);
  }
}

export type HelpPreferenceSyncPatch = {
  dismissPageId?: string;
  restorePageId?: string;
  skipAll?: boolean;
  resetAll?: boolean;
};

/**
 * Best-effort cross-device sync for signed-in users (admin, staff, sales, ops,
 * finance, installer, partner, customer). Anonymous visitors silently no-op.
 */
export function syncHelpPreferenceToServer(patch: HelpPreferenceSyncPatch): void {
  if (!isBrowser()) return;
  void fetch("/api/user/help-preferences", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
    credentials: "same-origin",
  }).catch(() => {
    // Offline or anonymous session: localStorage remains authoritative.
  });
}

let serverHydrationPromise: Promise<void> | null = null;

/**
 * Hydrates dismissed quick guides once per page load for signed-in sessions so
 * "Don't show on next visit" carries seamlessly between phone and desktop.
 */
export function hydrateHelpPreferencesFromServerOnce(): Promise<void> {
  if (!isBrowser()) return Promise.resolve();
  if (serverHydrationPromise) return serverHydrationPromise;

  serverHydrationPromise = fetch("/api/user/help-preferences", {
    method: "GET",
    credentials: "same-origin",
  })
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated?: boolean;
        dismissed_guides?: string[];
        skip_all_guides?: boolean;
      };
      if (data?.authenticated) {
        hydrateHelpPreferences({
          dismissedGuides: data.dismissed_guides,
          skipAll: data.skip_all_guides,
        });
      }
    })
    .catch(() => {
      // Ignore offline/anonymous fetch failures.
    });

  return serverHydrationPromise;
}
