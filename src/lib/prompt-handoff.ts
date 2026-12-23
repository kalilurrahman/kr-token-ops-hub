const HANDOFF_STORAGE_PREFIX = "tokenops.prompt_handoff.";

export function createPromptHandoffSearch(prompt: string): { prompt?: string; handoff?: string } {
  const trimmed = prompt.trim();
  if (!trimmed) return {};
  if (trimmed.length <= 1200) {
    return { prompt: trimmed };
  }
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(`${HANDOFF_STORAGE_PREFIX}${id}`, prompt);
    } catch {
      return { prompt: trimmed.slice(0, 1200) };
    }
  }
  return { handoff: id };
}

export function resolvePromptHandoff(search: { prompt?: string; handoff?: string }): string | null {
  if (typeof search.handoff === "string" && typeof window !== "undefined") {
    try {
      const stored = window.sessionStorage.getItem(`${HANDOFF_STORAGE_PREFIX}${search.handoff}`);
      if (stored && stored.trim()) return stored;
    } catch {
      // Ignore storage read errors
    }
  }
  if (typeof search.prompt === "string" && search.prompt.trim()) {
    return search.prompt;
  }
  return null;
}
