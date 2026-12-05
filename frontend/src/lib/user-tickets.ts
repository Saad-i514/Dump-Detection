const STORAGE_PREFIX = "roadwatch.myTickets.";
const MAX_SAVED_TICKETS = 100;

function getStorageKey(email: string): string {
  return `${STORAGE_PREFIX}${email.trim().toLowerCase()}`;
}

function normalizeTicketCode(code: string): string {
  return code.trim();
}

function dedupeAndCap(codes: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of codes) {
    if (typeof raw !== "string") continue;
    const normalized = normalizeTicketCode(raw);
    if (!normalized) continue;
    const key = normalized.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
    if (result.length >= MAX_SAVED_TICKETS) break;
  }

  return result;
}

export function getUserTickets(email: string | null | undefined): string[] {
  if (typeof window === "undefined" || !email || !email.trim()) {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(getStorageKey(email));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return dedupeAndCap(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return [];
  }
}

export function saveUserTickets(
  email: string | null | undefined,
  ticketCodes: string[],
): string[] {
  if (typeof window === "undefined" || !email || !email.trim()) {
    return [];
  }

  const incoming = ticketCodes
    .map(normalizeTicketCode)
    .filter((code) => code.length > 0);
  if (incoming.length === 0) {
    return getUserTickets(email);
  }

  const existing = getUserTickets(email);
  const next = dedupeAndCap([...incoming, ...existing]);

  try {
    window.localStorage.setItem(getStorageKey(email), JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors
  }

  return next;
}

export function saveUserTicket(
  email: string | null | undefined,
  ticketCode: string,
): string[] {
  return saveUserTickets(email, [ticketCode]);
}

export function removeUserTicket(
  email: string | null | undefined,
  ticketCode: string,
): string[] {
  if (typeof window === "undefined" || !email || !email.trim()) {
    return [];
  }

  const targetKey = normalizeTicketCode(ticketCode).toUpperCase();
  const existing = getUserTickets(email);
  const next = existing.filter((code) => code.toUpperCase() !== targetKey);

  try {
    window.localStorage.setItem(getStorageKey(email), JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }

  return next;
}
