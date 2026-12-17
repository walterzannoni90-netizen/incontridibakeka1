import { describe, expect, it } from "vitest";
import {
  escapeIlike,
  fetchAdContacts,
  fetchPublicAdFacets,
  PUBLIC_AD_COLUMNS,
  sanitizeSearchTerm,
  searchPublicAds,
} from "./ads-search";

interface RecordedCall {
  method: string;
  args: unknown[];
}

/** Query builder finto: registra le chiamate e risolve con `result`. */
function fakeClient(result: unknown, calls: RecordedCall[]) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "ilike", "or", "order", "range"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.maybeSingle = () => {
    calls.push({ method: "maybeSingle", args: [] });
    return Promise.resolve(result);
  };
  builder.then = (
    resolve: (value: unknown) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(resolve, reject);
  return {
    from: (table: string) => {
      calls.push({ method: "from", args: [table] });
      return builder;
    },
  } as never;
}

describe("colonne pubbliche", () => {
  it("non contiene mai phone/whatsapp né select *", () => {
    const columns = PUBLIC_AD_COLUMNS.split(",");
    expect(columns).not.toContain("phone");
    expect(columns).not.toContain("whatsapp");
    expect(columns).not.toContain("*");
    expect(columns).toContain("title");
    expect(columns).toContain("city");
  });
});

describe("sanitizeSearchTerm / escapeIlike", () => {
  it("rimuove i caratteri che romperebbero il filtro or() PostgREST", () => {
    expect(sanitizeSearchTerm('  massaggio, (napoli) "relax"  ')).toBe(
      "massaggio napoli relax",
    );
    expect(sanitizeSearchTerm("100%_reale")).toBe("100 reale");
    expect(sanitizeSearchTerm(null)).toBe("");
    expect(sanitizeSearchTerm(undefined)).toBe("");
  });

  it("escapa i wildcard ILIKE nei valori esatti (città)", () => {
    expect(escapeIlike("Reggio_Emilia%")).toBe("Reggio\\_Emilia\\%");
    expect(escapeIlike("Napoli")).toBe("Napoli");
  });
});

describe("searchPublicAds", () => {
  it("filtra e pagina lato server senza chiedere i contatti", async () => {
    const calls: RecordedCall[] = [];
    const client = fakeClient(
      { data: [{ id: "a" }, { id: "b" }], error: null, count: 30 },
      calls,
    );

    const result = await searchPublicAds(client, {
      query: "massaggio, relax",
      category: "massaggi",
      city: "Napoli",
      page: 1,
      pageSize: 12,
    });

    expect(result.total).toBe(30);
    expect(result.hasMore).toBe(true);
    expect(result.page).toBe(1);

    const select = calls.find((call) => call.method === "select");
    expect(select?.args[0]).toBe(PUBLIC_AD_COLUMNS);
    expect(select?.args[1]).toEqual({ count: "exact" });

    expect(calls).toContainEqual({ method: "eq", args: ["is_active", true] });
    expect(calls).toContainEqual({
      method: "eq",
      args: ["category", "massaggi"],
    });
    expect(calls).toContainEqual({
      method: "ilike",
      args: ["city", "Napoli"],
    });
    const or = calls.find((call) => call.method === "or");
    expect(or?.args[0]).toContain("title.ilike.%massaggio relax%");
    expect(or?.args[0]).toContain("description.ilike.%massaggio relax%");
    // Pagina 1 con 12 elementi: range server-side 12..23.
    expect(calls).toContainEqual({ method: "range", args: [12, 23] });
  });

  it("senza filtri non aggiunge eq categoria/città né or()", async () => {
    const calls: RecordedCall[] = [];
    const client = fakeClient({ data: [], error: null, count: 0 }, calls);

    const result = await searchPublicAds(client);

    expect(result).toMatchObject({ ads: [], total: 0, hasMore: false });
    expect(calls.some((call) => call.method === "or")).toBe(false);
    expect(calls.some((call) => call.method === "ilike")).toBe(false);
    expect(calls).toContainEqual({ method: "range", args: [0, 23] });
  });

  it("propaga l'errore Supabase invece di fingere zero risultati", async () => {
    const client = fakeClient(
      { data: null, error: new Error("boom"), count: null },
      [],
    );
    await expect(searchPublicAds(client)).rejects.toThrow("boom");
  });
});

describe("fetchAdContacts", () => {
  it("chiede solo phone/whatsapp del singolo annuncio attivo", async () => {
    const calls: RecordedCall[] = [];
    const client = fakeClient(
      { data: { phone: "0000000000", whatsapp: null }, error: null },
      calls,
    );

    await expect(fetchAdContacts(client, "ad-1")).resolves.toEqual({
      phone: "0000000000",
      whatsapp: null,
    });
    expect(calls).toContainEqual({
      method: "select",
      args: ["phone,whatsapp"],
    });
    expect(calls).toContainEqual({ method: "eq", args: ["id", "ad-1"] });
    expect(calls).toContainEqual({ method: "eq", args: ["is_active", true] });
  });
});

describe("fetchPublicAdFacets", () => {
  it("legge solo colonne leggere, senza contatti", async () => {
    const calls: RecordedCall[] = [];
    const client = fakeClient(
      {
        data: [{ category: "massaggi", city: "Napoli" }],
        error: null,
      },
      calls,
    );

    const facets = await fetchPublicAdFacets(client);

    expect(facets).toHaveLength(1);
    const select = calls.find((call) => call.method === "select");
    expect(select?.args[0]).toBe("category,city,created_at,updated_at");
    expect(String(select?.args[0])).not.toContain("phone");
    expect(String(select?.args[0])).not.toContain("whatsapp");
  });
});
