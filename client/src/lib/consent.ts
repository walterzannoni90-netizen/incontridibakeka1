/**
 * Consensi lato client: verifica età (18+) e cookie/analytics.
 *
 * Regole:
 * - L'age gate vale per tutte le route tranne le pagine legali
 *   (/privacy, /termini, /cookie-policy, /contatti), sempre leggibili.
 * - Gli analytics (vedi lib/analytics.ts) partono SOLO dopo consenso
 *   esplicito: prima della scelta, o se l'utente sceglie "solo
 *   necessari", nessun evento viene inviato e nessun identificativo
 *   analytics viene creato.
 * - Le scelte sono salvate in localStorage con versione e timestamp,
 *   così una futura modifica delle policy può richiedere un nuovo
 *   consenso cambiando la versione.
 */

export const LEGAL_PATHS = [
  "/privacy",
  "/termini",
  "/cookie-policy",
  "/contatti",
] as const;

export const AGE_CONSENT_KEY = "idb_age_consent";
/** Chiave storica del vecchio disclaimer in Home: resta valida. */
export const LEGACY_AGE_KEY = "ageAccepted";
export const COOKIE_CONSENT_KEY = "idb_cookie_consent";

/** Identificativi creati dagli analytics: rimossi se il consenso è negato/revocato. */
const ANALYTICS_STORAGE_KEYS = ["idb_visitor_id", "idb_attribution"] as const;

export const CONSENT_VERSION = 1;
export const COOKIE_CONSENT_EVENT = "idb:cookie-consent";
export const COOKIE_PREFERENCES_EVENT = "idb:open-cookie-preferences";

export type CookieChoice = "analytics" | "necessary";

export interface CookieConsent {
  choice: CookieChoice;
  version: number;
  at: string;
}

/** Normalizza un pathname: senza query/hash, senza slash finale (tranne root). */
export function normalizePath(pathname: string): string {
  const clean = pathname.split(/[?#]/)[0] || "/";
  if (clean.length > 1 && clean.endsWith("/")) return clean.slice(0, -1);
  return clean;
}

export function isLegalPath(pathname: string): boolean {
  const normalized = normalizePath(pathname);
  return (LEGAL_PATHS as readonly string[]).includes(normalized);
}

function safeGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string) {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage bloccato (es. navigazione privata): la scelta vale per la sessione.
  }
}

function safeRemove(storage: Storage | undefined, key: string) {
  try {
    storage?.removeItem(key);
  } catch {
    // Best effort.
  }
}

function localStore(): Storage | undefined {
  return typeof window === "undefined" ? undefined : window.localStorage;
}

function sessionStore(): Storage | undefined {
  return typeof window === "undefined" ? undefined : window.sessionStorage;
}

// --- Age gate 18+ ---

export function hasAgeConsent(): boolean {
  if (safeGet(localStore(), LEGACY_AGE_KEY) === "true") return true;
  const raw = safeGet(localStore(), AGE_CONSENT_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as { accepted?: unknown; version?: unknown };
    return parsed.accepted === true && parsed.version === CONSENT_VERSION;
  } catch {
    return false;
  }
}

export function saveAgeConsent() {
  safeSet(
    localStore(),
    AGE_CONSENT_KEY,
    JSON.stringify({
      accepted: true,
      version: CONSENT_VERSION,
      at: new Date().toISOString(),
    }),
  );
  // Mantiene compatibilità con eventuali letture della vecchia chiave.
  safeSet(localStore(), LEGACY_AGE_KEY, "true");
}

// --- Cookie / analytics ---

export function parseCookieConsent(raw: string | null): CookieConsent | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsent>;
    if (
      (parsed.choice === "analytics" || parsed.choice === "necessary") &&
      parsed.version === CONSENT_VERSION &&
      typeof parsed.at === "string"
    ) {
      return parsed as CookieConsent;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCookieConsent(): CookieConsent | null {
  return parseCookieConsent(safeGet(localStore(), COOKIE_CONSENT_KEY));
}

export function hasAnalyticsConsent(): boolean {
  return getCookieConsent()?.choice === "analytics";
}

export function saveCookieConsent(choice: CookieChoice): CookieConsent {
  const consent: CookieConsent = {
    choice,
    version: CONSENT_VERSION,
    at: new Date().toISOString(),
  };
  safeSet(localStore(), COOKIE_CONSENT_KEY, JSON.stringify(consent));
  if (choice !== "analytics") {
    // Revoca/rifiuto: cancella gli identificativi analytics già creati.
    for (const key of ANALYTICS_STORAGE_KEYS) {
      safeRemove(localStore(), key);
      safeRemove(sessionStore(), key);
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<CookieConsent>(COOKIE_CONSENT_EVENT, { detail: consent }),
    );
  }
  return consent;
}

/** Riapre il banner cookie (link "Preferenze cookie" nel footer). */
export function openCookiePreferences() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(COOKIE_PREFERENCES_EVENT));
  }
}
