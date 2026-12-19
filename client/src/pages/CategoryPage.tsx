import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, MapPin, Plus, ShieldCheck } from "lucide-react";
import { slugify } from "@shared/data";
import { CATEGORIES, getCategoryBySlug } from "@/data/categories";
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
  categorySeo,
  NOINDEX_ROBOTS,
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

/** Consigli pratici specifici per categoria, senza promesse sui risultati. */
const CATEGORY_GUIDANCE: Record<string, string> = {
  "donna-cerca-uomo":
    "Leggi cosa cerca l'autrice e presentati con un messaggio breve e rispettoso: niente foto non richieste e niente insistenza se non arriva risposta.",
  "uomo-cerca-donna":
    "Controlla città e disponibilità dichiarate prima di scrivere, e chiarisci subito intenzioni e limiti: la chiarezza riduce i contatti fuori tema.",
  trans:
    "Usa il nome e i pronomi indicati nel profilo, rispetta i limiti dichiarati e non chiedere informazioni personali che l'autore non ha scelto di condividere.",
  "donna-cerca-donna":
    "Verifica che descrizione e messaggi siano coerenti e procedi con calma: il primo incontro è meglio in un luogo pubblico, con i propri mezzi di trasporto.",
  "uomo-cerca-uomo":
    "Chiarisci in chat aspettative e limiti prima di vedersi e non condividere documenti o codici: nessun contatto richiede verifiche a pagamento.",
  coppie:
    "Leggi con attenzione preferenze e regole dichiarate dalla coppia: il consenso riguarda tutte le persone coinvolte e può essere revocato in qualsiasi momento.",
  massaggi:
    "Controlla cosa è incluso, dove si svolge il servizio e quali sono i limiti dichiarati: diffida di chi chiede anticipi o pagamenti fuori dai canali concordati.",
  accompagnatrici:
    "Rispetta disponibilità, orari e limiti indicati nel profilo. Non inviare anticipi a sconosciuti e interrompi il contatto se le richieste cambiano in modo sospetto.",
  "evento-festa":
    "Verifica luogo, data e organizzatore prima di partecipare e avvisa una persona fidata del programma: per le serate nuove è meglio arrivare in autonomia.",
  amicizia:
    "Indica interessi e zona in modo semplice e proponi un primo incontro in un luogo pubblico: un'amicizia nasce meglio senza pressioni.",
};

/**
 * Pagina categoria autonoma (non riusa la Home): intro e annunci propri,
 * title/meta identici alla pagina statica generata in build. Senza
 * annunci attivi resta noindex e fuori dalla sitemap.
 */
export default function CategoryPage() {
  const { navigate, currentPath } = useRouter();
  const categorySlug = useMemo(
    () =>
      currentPath
        .split("/categoria/")
        .pop()
        ?.split(/[/?#]/)[0]
        ?.toLowerCase() || "",
    [currentPath],
  );
  const category = getCategoryBySlug(categorySlug);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [facets, setFacets] = useState<AdFacet[] | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const requestRef = useRef(0);

  const hasFilters = Boolean(debouncedSearchTerm || cityFilter);
  // Totale reale della categoria dai facet (categoria/città/date, senza
  // contatti): resta corretto anche con ricerca e paginazione attive.
  const categoryFacets = useMemo(
    () =>
      category && facets
        ? facets.filter((facet) => facet.category === category.id)
        : null,
    [category, facets],
  );
  const count =
    categoryFacets?.length ??
    (state.status === "ready" && !hasFilters ? state.total : undefined);
  const categoryAds = state.status === "ready" ? state.ads : [];

  useEffect(() => {
    if (category) {
      setPageMetadata(categorySeo(category, count));
      replaceJsonLd(
        "ld-category-breadcrumb",
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: category.name, path: `/categoria/${category.id}/` },
        ]),
      );
    } else {
      setPageMetadata({
        title: "Categoria non disponibile | Incontri di Bakeka",
        description: "Questa categoria non esiste su Incontri di Bakeka.",
        path: `/categoria/${categorySlug}/`,
        robots: NOINDEX_ROBOTS,
      });
    }
    return () => document.getElementById("ld-category-breadcrumb")?.remove();
  }, [category, categorySlug, count]);

  // Cambiando categoria i filtri di ricerca ripartono da zero.
  useEffect(() => {
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setCityFilter(null);
  }, [categorySlug]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearchTerm(searchTerm.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  // Facet leggeri per conteggi/città/categorie collegate (niente contatti).
  useEffect(() => {
    let cancelled = false;
    if (!supabase) return;
    fetchPublicAdFacets(supabase)
      .then((rows) => {
        if (!cancelled) setFacets(rows);
      })
      .catch(() => {
        // I conteggi accessori possono mancare: l'elenco resta la fonte
        // principale e il totale SEO ricade sul count della query.
        if (!cancelled) setFacets(null);
      });
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  // Ricerca server-side: categoria + parola chiave + città, prima pagina.
  useEffect(() => {
    const requestId = ++requestRef.current;
    if (!category) {
      setState({ status: "ready", ads: [], total: 0, page: 0, hasMore: false });
      return;
    }
    if (!supabase) {
      setState({ status: "error" });
      return;
    }
    setState({ status: "loading" });
    setLoadMoreError(false);
    searchPublicAds(supabase, {
      query: debouncedSearchTerm,
      category: category.id,
      city: cityFilter,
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
  }, [category, debouncedSearchTerm, cityFilter, retryKey]);

  const loadMore = async () => {
    if (
      loadingMore ||
      state.status !== "ready" ||
      !state.hasMore ||
      !category ||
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
        category: category.id,
        city: cityFilter,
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

  const citiesHere = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const facet of categoryFacets ?? []) {
      if (!facet.city) continue;
      const slug = slugify(facet.city);
      const entry = counts.get(slug) ?? { name: facet.city, count: 0 };
      entry.count += 1;
      counts.set(slug, entry);
    }
    return [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [categoryFacets]);

  const activeCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const facet of facets ?? []) {
      if (!facet.category || facet.category === category?.id) continue;
      counts.set(facet.category, (counts.get(facet.category) ?? 0) + 1);
    }
    return CATEGORIES.filter((item) => counts.has(item.id)).map((item) => ({
      ...item,
      count: counts.get(item.id) ?? 0,
    }));
  }, [facets, category]);

  const latestUpdate = (categoryFacets ?? [])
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
          <span aria-current="page">{category?.name ?? "Categoria"}</span>
        </nav>

        {!category ? (
          <section className="rounded-3xl border border-rose-500/20 bg-[#171010] p-6 shadow-sm md:p-10">
            <h1 className="font-poppins text-3xl font-bold">Categoria non disponibile</h1>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">
              La categoria che cerchi non esiste. Puoi partire dagli annunci
              attivi o pubblicare gratis il tuo annuncio scegliendo la
              categoria corretta.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="/" onClick={spaLink("/")} className="rounded-full bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90">
                Vedi gli annunci attivi
              </a>
              <a href="/?action=publish" onClick={spaLink("/?action=publish")} className="rounded-full border border-rose-500/30 bg-[#171010] px-5 py-2.5 text-sm font-bold text-rose-300 hover:border-rose-400">
                Pubblica gratis
              </a>
            </div>
          </section>
        ) : (
          <>
            <section className="rounded-3xl border border-rose-500/20 bg-[#171010]/90 p-6 shadow-sm md:p-10">
              <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-rose-300">
                Categoria · solo maggiorenni
              </p>
              <h1 className="font-poppins text-3xl font-bold leading-tight md:text-5xl">
                {category.name}
              </h1>
              <p className="mt-4 max-w-3xl leading-relaxed text-muted-foreground">
                {category.description}{" "}
                {count
                  ? `Al momento sono attivi ${count} ${count === 1 ? "annuncio" : "annunci"}${
                      citiesHere.length
                        ? ` in ${citiesHere.map(([, entry]) => entry.name).join(", ")}`
                        : ""
                    }${
                      latestUpdate
                        ? `, con ultimo aggiornamento il ${new Date(latestUpdate).toLocaleDateString("it-IT")}`
                        : ""
                    }.`
                  : "Mostriamo solo annunci realmente attivi: nessun profilo dimostrativo per riempire la pagina."}
              </p>
              {CATEGORY_GUIDANCE[category.id] && (
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                  {CATEGORY_GUIDANCE[category.id]}
                </p>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href="/?action=publish"
                  onClick={spaLink("/?action=publish")}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
                >
                  <Plus className="h-4 w-4" /> Pubblica gratis in questa categoria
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
                aria-label={`Cerca in ${category.name}`}
                onSubmit={(event) => event.preventDefault()}
              >
                <div>
                  <label htmlFor="category-filter-search" className="mb-1 block text-xs font-semibold text-rose-200">Parola chiave</label>
                  <input
                    id="category-filter-search"
                    type="search"
                    placeholder="Cerca nel titolo o nella descrizione…"
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    className="h-10 w-full rounded-md border border-rose-500/30 bg-[#050303] px-3 text-sm text-[#fff8f0] placeholder:text-rose-300/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  />
                </div>
                <div>
                  <label htmlFor="category-filter-city" className="mb-1 block text-xs font-semibold text-rose-200">Città</label>
                  <select
                    id="category-filter-city"
                    value={cityFilter ?? ""}
                    onChange={(event) => setCityFilter(event.target.value || null)}
                    className="h-10 w-full rounded-md border border-rose-500/30 bg-[#050303] px-3 text-sm text-[#fff8f0] [color-scheme:dark] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    <option value="">Tutte le città</option>
                    {citiesHere.map(([, entry]) => (
                      <option key={entry.name} value={entry.name}>{entry.name} ({entry.count})</option>
                    ))}
                  </select>
                </div>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => { setSearchTerm(""); setDebouncedSearchTerm(""); setCityFilter(null); }}
                    className="self-end rounded-full border border-rose-500/30 px-4 py-2.5 text-sm font-bold text-rose-300 hover:border-rose-400"
                  >
                    Cancella filtri
                  </button>
                )}
              </form>
            )}

            {state.status === "loading" && (
              <p className="py-12 text-center text-muted-foreground" aria-live="polite">
                Caricamento annunci {category.name}…
              </p>
            )}

            {state.status === "error" && (
              <section className="mt-8 rounded-3xl border border-amber-500/20 bg-[#171010] p-6 text-center shadow-sm">
                <h2 className="font-poppins text-xl font-bold">
                  Annunci momentaneamente non disponibili
                </h2>
                <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
                  Non siamo riusciti a caricare gli annunci di questa
                  categoria. Riprova tra poco: non mostriamo contenuti di
                  riempimento al posto di quelli reali.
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
                  Ancora nessun annuncio attivo in {category.name}
                </h2>
                <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
                  La piattaforma è in crescita e questa categoria è ancora
                  vuota. Se è la sezione giusta per te, pubblica gratis il
                  primo annuncio: scegli città e recapiti da mostrare e
                  gestisci il profilo dal tuo account. Premium e Vetrina sono
                  facoltativi, con costo e scadenza mostrati prima della
                  conferma.
                </p>
                <a
                  href="/?action=publish"
                  onClick={spaLink("/?action=publish")}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
                >
                  Pubblica gratis <ArrowRight className="h-4 w-4" />
                </a>
                {activeCategories.length > 0 && (
                  <div className="mt-8">
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-rose-300">
                      Categorie con annunci attivi
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {activeCategories.map((item) => (
                        <a
                          key={item.id}
                          href={`/categoria/${item.id}/`}
                          onClick={spaLink(`/categoria/${item.id}`)}
                          className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-sm font-semibold text-rose-200 hover:border-rose-400"
                        >
                          {item.name} · {item.count}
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
                  In {category.name} non ci sono annunci attivi che corrispondono
                  alla ricerca. Prova ad allargarla o cancella i filtri.
                </p>
                <button
                  type="button"
                  onClick={() => { setSearchTerm(""); setDebouncedSearchTerm(""); setCityFilter(null); }}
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
                    Annunci attivi: {category.name}
                    <span className="ml-2 text-base font-semibold text-muted-foreground">
                      {state.total} {state.total === 1 ? "risultato" : "risultati"}
                    </span>
                  </h2>
                  <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {categoryAds.map((ad) => {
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
                              <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-amber-300">
                                <MapPin className="h-3.5 w-3.5" /> {ad.city}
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

                {citiesHere.length > 0 && (
                  <section className="mt-10">
                    <h2 className="mb-3 font-poppins text-xl font-bold">
                      Città presenti in questa categoria
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {citiesHere.map(([slug, entry]) => (
                        <a
                          key={slug}
                          href={`/incontri/${slug}/`}
                          onClick={spaLink(`/incontri/${slug}`)}
                          className="rounded-full border border-rose-500/30 bg-[#171010] px-3 py-1.5 text-sm font-semibold text-rose-200 hover:border-rose-400"
                        >
                          {entry.name} · {entry.count}
                        </a>
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : null}

            <RotatingPromoBanner slotOffset={1} compact />

            <section className="mt-10 rounded-3xl border border-amber-500/20 bg-[#171010]/90 p-6 shadow-sm md:p-8">
              <h2 className="font-poppins text-xl font-bold">
                Contenuti pubblicati dagli utenti
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                Ogni annuncio è scritto dal suo autore maggiorenne. Leggi
                descrizione e recapiti con prudenza, non inviare denaro o
                codici di accesso e usa la segnalazione se un contenuto sembra
                ingannevole o non consensuale. Premium e Vetrina indicano solo
                visibilità temporanea.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
                <a href="/blog/riconoscere-annunci-sospetti/" onClick={spaLink("/blog/riconoscere-annunci-sospetti")} className="rounded-full bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/15">
                  Riconoscere un annuncio sospetto
                </a>
                <a href="/blog/privacy-messaggi-contatti/" onClick={spaLink("/blog/privacy-messaggi-contatti")} className="rounded-full bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/15">
                  Privacy nei messaggi
                </a>
                <a href="/blog/premium-vs-gratuito/" onClick={spaLink("/blog/premium-vs-gratuito")} className="rounded-full bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/15">
                  Gratuito, Premium e Vetrina
                </a>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
