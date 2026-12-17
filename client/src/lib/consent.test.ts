import { describe, expect, it } from "vitest";
import {
  CONSENT_VERSION,
  isLegalPath,
  normalizePath,
  parseCookieConsent,
} from "./consent";

describe("legal paths (age gate exemption)", () => {
  it("recognizes the four legal pages, with or without trailing slash", () => {
    for (const path of [
      "/privacy",
      "/privacy/",
      "/termini",
      "/termini/",
      "/cookie-policy",
      "/cookie-policy/",
      "/contatti",
      "/contatti/",
    ]) {
      expect(isLegalPath(path)).toBe(true);
    }
  });

  it("does not exempt any other route", () => {
    for (const path of [
      "/",
      "/blog",
      "/blog/privacy-messaggi-contatti",
      "/categoria/donna-cerca-uomo",
      "/incontri/napoli",
      "/privacy-policy",
      "/contattaci",
    ]) {
      expect(isLegalPath(path)).toBe(false);
    }
  });

  it("normalizes query, hash and trailing slash", () => {
    expect(normalizePath("/privacy/?utm_source=x")).toBe("/privacy");
    expect(normalizePath("/termini#top")).toBe("/termini");
    expect(normalizePath("/")).toBe("/");
  });
});

describe("cookie consent parsing", () => {
  it("accepts a current-version choice", () => {
    const raw = JSON.stringify({
      choice: "analytics",
      version: CONSENT_VERSION,
      at: "2026-12-17T10:00:00.000Z",
    });
    expect(parseCookieConsent(raw)?.choice).toBe("analytics");
  });

  it("rejects missing, malformed or outdated consent (banner re-shows)", () => {
    expect(parseCookieConsent(null)).toBeNull();
    expect(parseCookieConsent("true")).toBeNull();
    expect(parseCookieConsent("{oops")).toBeNull();
    expect(
      parseCookieConsent(
        JSON.stringify({ choice: "all", version: CONSENT_VERSION, at: "x" }),
      ),
    ).toBeNull();
    expect(
      parseCookieConsent(
        JSON.stringify({
          choice: "analytics",
          version: CONSENT_VERSION + 1,
          at: "2026-12-17T10:00:00.000Z",
        }),
      ),
    ).toBeNull();
  });
});
