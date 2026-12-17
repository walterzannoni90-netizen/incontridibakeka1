import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Ricerca pubblica annunci lato server (PostgREST/Supabase).
 *
 * Le colonne pubbliche sono elencate esplicitamente: `phone` e `whatsapp`
 * non devono mai entrare nelle query di elenco/dettaglio pubblico. I
 * contatti si leggono solo con {@link fetchAdContacts}, chiamata dalle
 * pagine esclusivamente per un utente autenticato.
 *
 * Nota RLS: la policy `ads_select_secure` attuale consente la SELECT degli
 * annunci attivi anche ad `anon` senza restrizioni di colonna, quindi
 * questa separazione protegge l'interfaccia e il traffico normale del
 * sito, ma non impedisce a un anonimo di chiedere `phone,whatsapp`
 * direttamente alla REST API. Per chiudere davvero il canale serve una
 * migrazione (grant di colonna / vista pubblica / RPC autenticata), fuori
 * dallo scope di questo modulo.
 */
export const PUBLIC_AD_COLUMNS = [
  "id",
  "user_id",
  "title",
  "description",
  "city",
  "country",
  "age",
  "category",
  "image",
  "images",
  "price",
  "rating",
  "review_count",
  "views",
  "is_premium",
  "is_sponsored",
  "is_verified",
  "is_active",
  "has_paid",
  "calls_only",
  "boosted_until",
  "premium_until",
  "vetrina_until",
  "vetrina_scheduled_at",
  "vetrina_duration_days",
  "hair_color",
  "body_type",
  "ethnicity",
  "services",
  "availability_hours",
  "height",
  "weight",
  "created_at",
  "updated_at",
].join(",");

export interface PublicAd {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  city: string;
  country: string | null;
  age: number | null;
  category: string;
  image: string | null;
  images: string[] | null;
  price: string | null;
  rating: number | null;
  review_count: number | null;
  views: number | null;
  is_premium: boolean | null;
  is_sponsored: boolean | null;
  is_verified: boolean | null;
  is_active: boolean | null;
  has_paid: boolean | null;
  calls_only: boolean | null;
  boosted_until: string | null;
  premium_until: string | null;
  vetrina_until: string | null;
  vetrina_scheduled_at: string | null;
  vetrina_duration_days: number | null;
  hair_color: string | null;
  body_type: string | null;
  ethnicity: string | null;
  services: string | null;
  availability_hours: string | null;
  height: number | null;
  weight: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface AdContacts {
  phone: string | null;
  whatsapp: string | null;
}

export interface AdsSearchFilters {
  /** Parola chiave libera: cercata in titolo, descrizione, città, categoria. */
  query?: string | null;
  /** Id categoria esatto, es. "donna-cerca-uomo". */
  category?: string | null;
  /** Nome città: confronto esatto case-insensitive (ILIKE senza wildcard). */
  city?: string | null;
  /** Pagina 0-based. */
  page?: number;
  pageSize?: number;
}

export interface AdsSearchResult {
  ads: PublicAd[];
  /** Totale esatto dei risultati filtrati (count PostgREST), non la pagina. */
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface AdFacet {
  category: string | null;
  city: string | null;
  created_at: string | null;
  updated_at: string | null;
}

// Il client è senza tipi generati: any esplicito come nel resto del codebase.
type AnySupabaseClient = SupabaseClient<any, any, any>;

export const ADS_PAGE_SIZE = 24;
const FACET_PAGE_SIZE = 1000;
/** Tetto di sicurezza per i conteggi facet: oltre, i conteggi sono parziali. */
const FACET_MAX_ROWS = 20000;

/** Escape dei wildcard ILIKE (`%`, `_`) e del carattere di escape stesso. */
export function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Ripulisce la parola chiave prima di inserirla in un filtro `or(...)`
 * PostgREST: virgole e parentesi separano le condizioni, `%`/`_` sono
 * wildcard ILIKE e le virgolette delimitano i valori. Vengono rimossi
 * invece di essere cercati letteralmente.
 */
export function sanitizeSearchTerm(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/[%_,()"\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/**
 * Una pagina di annunci attivi, filtrata e ordinata dal server.
 * Ordinamento: sponsorizzati, premium, più recenti; `id` come tie-breaker
 * per una paginazione stabile tra una pagina e l'altra.
 */
export async function searchPublicAds(
  client: AnySupabaseClient,
  filters: AdsSearchFilters = {},
): Promise<AdsSearchResult> {
  const page = Math.max(0, Math.floor(filters.page ?? 0));
  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(filters.pageSize ?? ADS_PAGE_SIZE)),
  );
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let request = client
    .from("ads")
    .select(PUBLIC_AD_COLUMNS, { count: "exact" })
    .eq("is_active", true);

  if (filters.category) {
    request = request.eq("category", filters.category);
  }
  if (filters.city) {
    // ILIKE senza % è un confronto esatto case-insensitive: "napoli"
    // trova "Napoli" senza scaricare e filtrare in locale.
    request = request.ilike("city", escapeIlike(filters.city.trim()));
  }
  const term = sanitizeSearchTerm(filters.query);
  if (term) {
    const pattern = `%${escapeIlike(term)}%`;
    request = request.or(
      [
        `title.ilike.${pattern}`,
        `description.ilike.${pattern}`,
        `city.ilike.${pattern}`,
        `category.ilike.${pattern}`,
      ].join(","),
    );
  }

  const { data, error, count } = await request
    .order("is_sponsored", { ascending: false })
    .order("is_premium", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (error) throw error;
  const ads = (data ?? []) as unknown as PublicAd[];
  const total = count ?? ads.length;
  return {
    ads,
    total,
    page,
    pageSize,
    hasMore: from + ads.length < total,
  };
}

/**
 * Righe leggere (solo categoria/città/date, nessun contatto) per i
 * conteggi mostrati in Home/Categoria/Città. Paginate a blocchi così i
 * conteggi restano corretti anche oltre il cap di righe PostgREST.
 */
export async function fetchPublicAdFacets(
  client: AnySupabaseClient,
): Promise<AdFacet[]> {
  const facets: AdFacet[] = [];
  for (let from = 0; from < FACET_MAX_ROWS; from += FACET_PAGE_SIZE) {
    const { data, error } = await client
      .from("ads")
      .select("category,city,created_at,updated_at")
      .eq("is_active", true)
      .order("id", { ascending: true })
      .range(from, from + FACET_PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data ?? []) as unknown as AdFacet[];
    facets.push(...rows);
    if (rows.length < FACET_PAGE_SIZE) break;
  }
  return facets;
}

/**
 * Contatti di un singolo annuncio. Da chiamare SOLO con una sessione
 * autenticata attiva: il client Supabase allega il JWT e la RLS decide.
 * Se la RLS negherà le colonne agli autenticati (o l'annuncio non è
 * attivo), la promise rigetta / ritorna null e la pagina mostra i
 * contatti mascherati.
 */
export async function fetchAdContacts(
  client: AnySupabaseClient,
  adId: string,
): Promise<AdContacts | null> {
  const { data, error } = await client
    .from("ads")
    .select("phone,whatsapp")
    .eq("id", adId)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw error;
  return (data as AdContacts | null) ?? null;
}
