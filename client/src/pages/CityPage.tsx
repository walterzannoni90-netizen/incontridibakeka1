import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, MapPin, Plus, ShieldCheck } from "lucide-react";
import { ITALIAN_CITIES, slugify } from "@shared/data";
import { CATEGORIES } from "@/data/categories";
import { useRouter } from "@/hooks/useRouter";
import { supabase } from "@/lib/supabaseClient";
import {
  ADS_PAGE_SIZE,
  fetchPublicAdFacets,
  searchPublicAds,
  type AdFacet,
  type PublicAd,
} from "@/lib/ads-search";
import RotatingPromoBanner from "@/components/RotatingPromoBanner";
import AdPhotoWatermark from "@/components/AdPhotoWatermark";
import {
  adPath,
  breadcrumbJsonLd,
  citySeo,
  replaceJsonLd,
  setPageMetadata,
} from "@/lib/seo";

/** Payload pubblico: phone/whatsapp non vengono mai richiesti qui. */
type Ad = PublicAd;

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      ads: Ad[];
      /** Totale esatto filtrato lato server. */
      total: number;
      page: number;
      hasMore: boolean;
    };

function categoryName(id: string): string {
  return CATEGORIES.find((category) => category.id === id)?.name ?? id;
}

function displayNameFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Pagina città autonoma (non riusa la Home): intro e annunci propri,
 * title/meta identici alla pagina statica generata in build. Senza
 * annunci attivi resta noindex e fuori dalla sitemap.
 */
export default function CityPage() {
  const { navigate, currentPath } = useRouter();
  const citySlug = useMemo(
    () =>
      currentPath
        .split("/incontri/")
        .pop()
        ?.split(/[/?#]/)[0]
        ?.toLowerCase() || "",
    [currentPath],
  );
  const knownCity = ITALIAN_CITIES.find((city) => slugify(city) === citySlug);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [facets, setFacets] = useState<AdFacet[] | null>(null);
  const [facetsSettled, setFacetsSettled] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const requestRef = useRef(0);

  const hasFilters = Boolean(debouncedSearchTerm || categoryFilter);
  // Facet leggeri (categoria/città/date, senza contatti) per conteggi e
  // per risolvere il nome città reale da uno slug non in elenco.
  const cityFacets = useMemo(
    () =>
      facets
        ? facets.filter((facet) => facet.city && slugify(facet.city) === citySlug)
        : null,
    [facets, citySlug],
  );
  const facetCityName = cityFacets?.[0]?.city ?? undefined;
  // Nome reale dalla lista città o dai facet; lo slug è solo un fallback.
  const cityName = knownCity ?? facetCityName ?? displayNameFromSlug(citySlug);
  // Per città fuori elenco aspettiamo i facet, così la query usa il nome
  // esatto salvato (accenti/apostrofi) invece dello slug ricostruito.
  const queryCity =
    knownCity ?? facetCityName ?? (facetsSettled ? cityName : null);
  const count =
    cityFacets?.length ??
    (state.status === "ready" && !hasFilters ? state.total : undefined);
  const cityAds = state.status === "ready" ? state.ads : [];

  // Title stabile fin da subito; robots/description si aggiornano col
  // conteggio reale senza cambiare il title.
  useEffect(() => {
    if (!citySlug) return;
    setPageMetadata(citySeo(cityName, count));
    replaceJsonLd(
      "ld-breadcrumb",
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: `Incontri a ${cityName}`, path: `/incontri/${citySlug}/` },
      ]),
    );
    return () => document.getElementById("ld-breadcrumb")?.remove();
    // cityName è derivato da citySlug/annunci: basta reagire a slug e count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citySlug, count]);

  // Cambiando città i filtri di ricerca ripartono da zero.
  useEffect(() => {
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setCategoryFilter(null);
  }, [citySlug]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearchTerm(searchTerm.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  // Facet leggeri per conteggi/categorie/città collegate (niente contatti).
  useEffect(() => {
    let cancelled = false;
    if (!supabase) {
      setFacetsSettled(true);
      return;
    }
    fetchPublicAdFacets(supabase)
      .then((rows) => {
        if (!cancelled) setFacets(rows);
      })
      .catch(() => {
        if (!cancelled) setFacets(null);
      })
      .finally(() => {
        if (!cancelled) setFacetsSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  // Ricerca server-side: città + parola chiave + categoria, prima pagina.
  useEffect(() => {
    const requestId = ++requestRef.current;
    if (!supabase) {
      setState({ status: "error" });
      return;
    }
    if (!queryCity) {
      // Città fuori elenco: aspettiamo i facet per il nome esatto.
      setState({ status: "loading" });
      return;
    }
    setState({ status: "loading" });
    setLoadMoreError(false);
    searchPublicAds(supabase, {
      query: debouncedSearchTerm,
      category: categoryFilter,
      city: queryCity,
      page: 0,
      pageSize: ADS_PAGE_SIZE,
    })
      .then((result) => {
        if (requestRef.current !== requestId) return;
        setState({
          status: "ready",
          ads: result.ads,
          total: result.total,
          page: result.page,
          hasMore: result.hasMore,
        });
      })
      .catch(() => {
        if (requestRef.current === requestId) setState({ status: "error" });
      });
  }, [queryCity, debouncedSearchTerm, categoryFilter, retryKey]);

  const loadMore = async () => {
    if (
      loadingMore ||
      state.status !== "ready" ||
      !state.hasMore ||
      !queryCity ||
      !supabase
    ) {
      return;
    }
    const requestId = requestRef.current;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const result = await searchPublicAds(supabase, {
        query: debouncedSearchTerm,
        category: categoryFilter,
        city: queryCity,
        page: state.page + 1,
        pageSize: ADS_PAGE_SIZE,
      });
      if (requestRef.current !== requestId) return;
      setState((prev) => {
        if (prev.status !== "ready") return prev;
        const seen = new Set(prev.ads.map((ad) => ad.id));
        return {
          status: "ready",
          ads: [...prev.ads, ...result.ads.filter((ad) => !seen.has(ad.id))],
          total: result.total,
          page: result.page,
          hasMore: result.hasMore,
        };
      });
    } catch {
      if (requestRef.current === requestId) setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const categoriesHere = useMemo(() => {
    const counts = new Map<string, number>();
    for (const facet of cityFacets ?? []) {
      if (!facet.category) continue;
      counts.set(facet.category, (counts.get(facet.category) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [cityFacets]);

  const otherCities = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const facet of facets ?? []) {
      if (!facet.city) continue;
      const slug = slugify(facet.city);
      if (slug === citySlug) continue;
      const entry = counts.get(slug) ?? { name: facet.city, count: 0 };
      entry.count += 1;
      counts.set(slug, entry);
    }
    return [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [facets, citySlug]);

  const latestUpdate = (cityFacets ?? [])
    .map((facet) => facet.updated_at || facet.created_at)
    .filter(Boolean)
    .sort()
    .at(-1);

  const spaLink =
    (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      navigate(path);
    };

  return (
    <div className="min-h-screen bg-gradient-to-b from-rose-950/60 via-background to-amber-950/40/60 text-foreground">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-5 text-sm font-semibold">
        <a href="/" onClick={spaLink("/")} className="font-poppins text-base font-bold text-rose-300">
          Incontri di Bakeka
        </a>
        <nav className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground" aria-label="Principale">
          <a href="/" onClick={spaLink("/")} className="hover:text-rose-300">Annunci</a>
          <a href="/blog/" onClick={spaLink("/blog")} className="hover:text-rose-300">Blog</a>
          <a href="/bacheca-incontri/" className="hover:text-rose-300">Come funziona</a>
          <a href="/pubblica-annuncio/" className="hover:text-rose-300">Pubblica</a>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-16">
        <nav aria-label="Percorso" className="mb-4 text-xs text-muted-foreground">
          <a href="/" onClick={spaLink("/")} className="hover:text-rose-300">Home</a>
          {" · "}
          <span aria-current="page">Incontri a {cityName}</span>
        </nav>

        <section className="rounded-3xl border border-rose-500/20 bg-[#171010]/90 p-6 shadow-sm md:p-10">
          <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-rose-300">
            <MapPin className="h-3.5 w-3.5" /> {cityName} · solo maggiorenni
          </p>
          <h1 className="font-poppins text-3xl font-bold leading-tight md:text-5xl">
            Incontri a {cityName}
          </h1>
          {count ? (
            <p className="mt-4 max-w-3xl leading-relaxed text-muted-foreground">
              In questa pagina trovi {count}{" "}
              {count === 1 ? "annuncio personale attivo" : "annunci personali attivi"}{" "}
              {count === 1 ? "pubblicato" : "pubblicati"} da utenti maggiorenni a {cityName}
              {categoriesHere.length
                ? `, nelle categorie ${categoriesHere.map(([id]) => categoryName(id)).join(", ")}`
                : ""}
              {latestUpdate
                ? `. Ultimo aggiornamento: ${new Date(latestUpdate).toLocaleDateString("it-IT")}`
                : ""}
              . Ogni scheda riporta descrizione e recapiti scelti dall'autore:
              leggila con calma e usa la segnalazione se qualcosa non ti convince.
            </p>
          ) : (
            <p className="mt-4 max-w-3xl leading-relaxed text-muted-foreground">
              Pagina degli annunci personali per maggiorenni a {cityName} su
              Incontri di Bakeka. Mostriamo solo annunci realmente attivi:
              nessun profilo dimostrativo per riempire la pagina.
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="/?action=publish"
              onClick={spaLink("/?action=publish")}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
            >
              <Plus className="h-4 w-4" /> Pubblica gratis il tuo annuncio
            </a>
            <a
              href="/blog/incontri-sicuri-italia/"
              onClick={spaLink("/blog/incontri-sicuri-italia")}
              className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-[#171010] px-5 py-2.5 text-sm font-bold text-rose-300 hover:border-rose-400"
            >
              <ShieldCheck className="h-4 w-4" /> Guida alla sicurezza
            </a>
          </div>
        </section>

        {(count || hasFilters) && (
          <form
            className="mt-8 grid gap-3 rounded-3xl border border-rose-500/30 bg-[#171010] p-4 sm:grid-cols-[1.4fr_1fr_auto] md:p-5"
            role="search"
            aria-label={`Cerca annunci a ${cityName}`}
            onSubmit={(event) => event.preventDefault()}
          >
            <div>
              <label htmlFor="city-filter-search" className="mb-1 block text-xs font-semibold text-rose-200">Parola chiave</label>
              <input
                id="city-filter-search"
                type="search"
                placeholder="Cerca nel titolo o nella descrizione…"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="h-10 w-full rounded-md border border-rose-500/30 bg-[#050303] px-3 text-sm text-[#fff8f0] placeholder:text-rose-300/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              />
            </div>
            <div>
              <label htmlFor="city-filter-category" className="mb-1 block text-xs font-semibold text-rose-200">Categoria</label>
              <select
                id="city-filter-category"
                value={categoryFilter ?? ""}
                onChange={(event) => setCategoryFilter(event.target.value || null)}
                className="h-10 w-full rounded-md border border-rose-500/30 bg-[#050303] px-3 text-sm text-[#fff8f0] [color-scheme:dark] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <option value="">Tutte le categorie</option>
                {categoriesHere.map(([id, categoryCount]) => (
                  <option key={id} value={id}>{categoryName(id)} ({categoryCount})</option>
                ))}
              </select>
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={() => { setSearchTerm(""); setDebouncedSearchTerm(""); setCategoryFilter(null); }}
                className="self-end rounded-full border border-rose-500/30 px-4 py-2.5 text-sm font-bold text-rose-300 hover:border-rose-400"
              >
                Cancella filtri
              </button>
            )}
          </form>
        )}

        {state.status === "loading" && (
          <p className="py-12 text-center text-muted-foreground" aria-live="polite">
            Caricamento annunci a {cityName}…
          </p>
        )}

        {state.status === "error" && (
          <section className="mt-8 rounded-3xl border border-amber-500/20 bg-[#171010] p-6 text-center shadow-sm">
            <h2 className="font-poppins text-xl font-bold">
              Annunci momentaneamente non disponibili
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
              Non siamo riusciti a caricare gli annunci di {cityName}. Riprova
              tra poco: non mostriamo contenuti di riempimento al posto di
              quelli reali.
            </p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="mt-4 rounded-full bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
            >
              Riprova
            </button>
          </section>
        )}

        {state.status === "ready" && count === 0 && !hasFilters && (
          <section className="mt-8 rounded-3xl border border-rose-500/20 bg-[#171010] p-6 shadow-sm md:p-8">
            <h2 className="font-poppins text-2xl font-bold">
              Ancora nessun annuncio attivo a {cityName}
            </h2>
            <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
              La piattaforma è in crescita e in questa città non ci sono ancora
              profili attivi. Puoi essere tra i primi a pubblicare: la
              pubblicazione di base è gratuita, scegli tu città, categoria e
              recapiti da mostrare, e puoi modificare o disattivare l'annuncio
              quando vuoi. Premium e Vetrina sono promozioni facoltative, con
              costo e scadenza mostrati prima della conferma.
            </p>
            <a
              href="/?action=publish"
              onClick={spaLink("/?action=publish")}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
            >
              Pubblica gratis a {cityName} <ArrowRight className="h-4 w-4" />
            </a>
            {otherCities.length > 0 && (
              <div className="mt-8">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-rose-300">
                  Città con annunci attivi
                </h3>
                <div className="flex flex-wrap gap-2">
                  {otherCities.map(([slug, entry]) => (
                    <a
                      key={slug}
                      href={`/incontri/${slug}/`}
                      onClick={spaLink(`/incontri/${slug}`)}
                      className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-sm font-semibold text-rose-200 hover:border-rose-400"
                    >
                      {entry.name} · {entry.count}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {state.status === "ready" && hasFilters && state.total === 0 && (
          <section className="mt-8 rounded-3xl border border-rose-500/20 bg-[#171010] p-6 text-center shadow-sm md:p-8">
            <h2 className="font-poppins text-2xl font-bold">
              Nessun annuncio con questi filtri
            </h2>
            <p className="mx-auto mt-3 max-w-xl leading-relaxed text-muted-foreground">
              A {cityName} non ci sono annunci attivi che corrispondono alla
              ricerca. Prova ad allargarla o cancella i filtri.
            </p>
            <button
              type="button"
              onClick={() => { setSearchTerm(""); setDebouncedSearchTerm(""); setCategoryFilter(null); }}
              className="mt-5 rounded-full bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
            >
              Mostra tutti gli annunci
            </button>
          </section>
        )}

        {state.status === "ready" && state.total > 0 ? (
          <>
            <section className="mt-10">
              <h2 className="mb-5 font-poppins text-2xl font-bold">
                Annunci attivi a {cityName}
                <span className="ml-2 text-base font-semibold text-muted-foreground">
                  {state.total} {state.total === 1 ? "risultato" : "risultati"}
                </span>
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cityAds.map((ad) => {
                  const image = ad.images?.[0] || ad.image;
                  return (
                    <li key={ad.id}>
                      <a
                        href={adPath(ad)}
                        onClick={spaLink(adPath(ad).replace(/\/$/, ""))}
                        className="group block h-full overflow-hidden rounded-3xl border border-rose-500/20 bg-[#171010] shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                      >
                        {image && (
                          <span className="@container relative block overflow-hidden">
                            <img
                              src={image}
                              alt={ad.title}
                              loading="lazy"
                              className="aspect-[4/3] w-full object-cover"
                            />
                            <AdPhotoWatermark />
                          </span>
                        )}
                        <div className="p-5">
                          <p className="text-xs font-bold uppercase tracking-wide text-amber-300">
                            {categoryName(ad.category)}
                            {ad.is_verified ? " · Verificato" : ""}
                          </p>
                          <h3 className="mt-2 font-poppins text-lg font-bold leading-snug group-hover:text-rose-300">
                            {ad.title}
                          </h3>
                          {ad.description && (
                            <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                              {ad.description}
                            </p>
                          )}
                          <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-rose-300">
                            Apri la scheda <ArrowRight className="h-4 w-4" />
                          </span>
                        </div>
                      </a>
                    </li>
                  );
                })}
              </ul>
              {state.hasMore && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="rounded-full border border-rose-500/30 bg-[#171010] px-6 py-2.5 text-sm font-bold text-rose-300 hover:border-rose-400 disabled:opacity-60"
                  >
                    {loadingMore ? "Caricamento…" : "Carica altri annunci"}
                  </button>
                  {loadMoreError && (
                    <p className="mt-2 text-sm text-amber-300" role="alert">
                      Caricamento non riuscito: riprova.
                    </p>
                  )}
                </div>
              )}
            </section>

            {categoriesHere.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-3 font-poppins text-xl font-bold">
                  Categorie presenti a {cityName}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {categoriesHere.map(([id, categoryCount]) => (
                    <a
                      key={id}
                      href={`/categoria/${id}/`}
                      onClick={spaLink(`/categoria/${id}`)}
                      className="rounded-full border border-rose-500/30 bg-[#171010] px-3 py-1.5 text-sm font-semibold text-rose-200 hover:border-rose-400"
                    >
                      {categoryName(id)} · {categoryCount}
                    </a>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : null}

        <RotatingPromoBanner slotOffset={2} compact />

        <section className="mt-10 rounded-3xl border border-amber-500/20 bg-[#171010]/90 p-6 shadow-sm md:p-8">
          <h2 className="font-poppins text-xl font-bold">
            Prima di contattare qualcuno a {cityName}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Controlla la coerenza di foto, descrizione e messaggi. Non inviare
            denaro, documenti, password o codici di accesso e scegli un luogo
            pubblico per il primo incontro. Premium e Vetrina indicano solo
            maggiore visibilità temporanea, non una garanzia sull'autore.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
            <a href="/blog/incontri-sicuri-italia/" onClick={spaLink("/blog/incontri-sicuri-italia")} className="rounded-full bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/15">
              Incontri più sicuri
            </a>
            <a href="/blog/riconoscere-annunci-sospetti/" onClick={spaLink("/blog/riconoscere-annunci-sospetti")} className="rounded-full bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/15">
              Riconoscere un annuncio sospetto
            </a>
            <a href="/blog/come-funziona-incontri-di-bakeka/" onClick={spaLink("/blog/come-funziona-incontri-di-bakeka")} className="rounded-full bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/15">
              Come funziona la piattaforma
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
