import { useEffect, useMemo, useState } from "react";
import { ArrowRight, MapPin, Plus, ShieldCheck } from "lucide-react";
import { slugify } from "@shared/data";
import { CATEGORIES, getCategoryBySlug } from "@/data/categories";
import { useRouter } from "@/hooks/useRouter";
import { supabase } from "@/lib/supabaseClient";
import RotatingPromoBanner from "@/components/RotatingPromoBanner";
import {
  adPath,
  breadcrumbJsonLd,
  categorySeo,
  NOINDEX_ROBOTS,
  replaceJsonLd,
  setPageMetadata,
} from "@/lib/seo";

interface Ad {
  id: string;
  title: string;
  description: string | null;
  city: string;
  category: string;
  image: string | null;
  images: string[] | null;
  is_verified: boolean | null;
  updated_at: string | null;
  created_at: string | null;
}

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; ads: Ad[] };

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

  const allAds = state.status === "ready" ? state.ads : [];
  const categoryAds = category
    ? allAds.filter((ad) => ad.category === category.id)
    : [];
  const count =
    state.status === "ready" && category ? categoryAds.length : undefined;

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

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    if (!supabase) {
      setState({ status: "error" });
      return;
    }
    supabase
      .from("ads")
      .select(
        "id,title,description,city,category,image,images,is_verified,updated_at,created_at",
      )
      .eq("is_active", true)
      .order("is_sponsored", { ascending: false })
      .order("is_premium", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setState({ status: "error" });
          return;
        }
        setState({ status: "ready", ads: data as Ad[] });
      });
    return () => {
      cancelled = true;
    };
  }, [categorySlug, retryKey]);

  const citiesHere = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const ad of categoryAds) {
      const slug = slugify(ad.city);
      const entry = counts.get(slug) ?? { name: ad.city, count: 0 };
      entry.count += 1;
      counts.set(slug, entry);
    }
    return [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, categorySlug]);

  const activeCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ad of allAds) {
      if (ad.category === category?.id) continue;
      counts.set(ad.category, (counts.get(ad.category) ?? 0) + 1);
    }
    return CATEGORIES.filter((item) => counts.has(item.id)).map((item) => ({
      ...item,
      count: counts.get(item.id) ?? 0,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, categorySlug]);

  const latestUpdate = categoryAds
    .map((ad) => ad.updated_at || ad.created_at)
    .filter(Boolean)
    .sort()
    .at(-1);

  const spaLink =
    (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      navigate(path);
    };

  return (
    <div className="min-h-screen bg-gradient-to-b from-violet-950/60 via-background to-pink-950/40/60 text-foreground">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-5 text-sm font-semibold">
        <a href="/" onClick={spaLink("/")} className="font-poppins text-base font-bold text-violet-300">
          Incontri di Bakeka
        </a>
        <nav className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground" aria-label="Principale">
          <a href="/" onClick={spaLink("/")} className="hover:text-violet-300">Annunci</a>
          <a href="/blog/" onClick={spaLink("/blog")} className="hover:text-violet-300">Blog</a>
          <a href="/bacheca-incontri/" className="hover:text-violet-300">Come funziona</a>
          <a href="/pubblica-annuncio/" className="hover:text-violet-300">Pubblica</a>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-16">
        <nav aria-label="Percorso" className="mb-4 text-xs text-muted-foreground">
          <a href="/" onClick={spaLink("/")} className="hover:text-violet-300">Home</a>
          {" · "}
          <span aria-current="page">{category?.name ?? "Categoria"}</span>
        </nav>

        {!category ? (
          <section className="rounded-3xl border border-violet-500/20 bg-[#17102a] p-6 shadow-sm md:p-10">
            <h1 className="font-poppins text-3xl font-bold">Categoria non disponibile</h1>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">
              La categoria che cerchi non esiste. Puoi partire dagli annunci
              attivi o pubblicare gratis il tuo annuncio scegliendo la
              categoria corretta.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="/" onClick={spaLink("/")} className="rounded-full bg-gradient-to-r from-violet-600 to-pink-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90">
                Vedi gli annunci attivi
              </a>
              <a href="/?action=publish" onClick={spaLink("/?action=publish")} className="rounded-full border border-violet-500/30 bg-[#17102a] px-5 py-2.5 text-sm font-bold text-violet-300 hover:border-violet-400">
                Pubblica gratis
              </a>
            </div>
          </section>
        ) : (
          <>
            <section className="rounded-3xl border border-violet-500/20 bg-[#17102a]/90 p-6 shadow-sm md:p-10">
              <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-violet-300">
                Categoria · solo maggiorenni
              </p>
              <h1 className="font-poppins text-3xl font-bold leading-tight md:text-5xl">
                {category.name}
              </h1>
              <p className="mt-4 max-w-3xl leading-relaxed text-muted-foreground">
                {category.description}{" "}
                {state.status === "ready" && count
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
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-pink-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
                >
                  <Plus className="h-4 w-4" /> Pubblica gratis in questa categoria
                </a>
                <a
                  href="/blog/incontri-sicuri-italia/"
                  onClick={spaLink("/blog/incontri-sicuri-italia")}
                  className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-[#17102a] px-5 py-2.5 text-sm font-bold text-violet-300 hover:border-violet-400"
                >
                  <ShieldCheck className="h-4 w-4" /> Guida alla sicurezza
                </a>
              </div>
            </section>

            {state.status === "loading" && (
              <p className="py-12 text-center text-muted-foreground" aria-live="polite">
                Caricamento annunci {category.name}…
              </p>
            )}

            {state.status === "error" && (
              <section className="mt-8 rounded-3xl border border-pink-500/20 bg-[#17102a] p-6 text-center shadow-sm">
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
                  className="mt-4 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-700"
                >
                  Riprova
                </button>
              </section>
            )}

            {state.status === "ready" && count === 0 && (
              <section className="mt-8 rounded-3xl border border-violet-500/20 bg-[#17102a] p-6 shadow-sm md:p-8">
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
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-pink-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
                >
                  Pubblica gratis <ArrowRight className="h-4 w-4" />
                </a>
                {activeCategories.length > 0 && (
                  <div className="mt-8">
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-violet-300">
                      Categorie con annunci attivi
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {activeCategories.map((item) => (
                        <a
                          key={item.id}
                          href={`/categoria/${item.id}/`}
                          onClick={spaLink(`/categoria/${item.id}`)}
                          className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-sm font-semibold text-violet-200 hover:border-violet-400"
                        >
                          {item.name} · {item.count}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {state.status === "ready" && count ? (
              <>
                <section className="mt-10">
                  <h2 className="mb-5 font-poppins text-2xl font-bold">
                    Annunci attivi: {category.name}
                  </h2>
                  <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {categoryAds.map((ad) => {
                      const image = ad.images?.[0] || ad.image;
                      return (
                        <li key={ad.id}>
                          <a
                            href={adPath(ad)}
                            onClick={spaLink(adPath(ad).replace(/\/$/, ""))}
                            className="group block h-full overflow-hidden rounded-3xl border border-violet-500/20 bg-[#17102a] shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                          >
                            {image && (
                              <img
                                src={image}
                                alt={ad.title}
                                loading="lazy"
                                className="aspect-[4/3] w-full object-cover"
                              />
                            )}
                            <div className="p-5">
                              <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-pink-300">
                                <MapPin className="h-3.5 w-3.5" /> {ad.city}
                                {ad.is_verified ? " · Verificato" : ""}
                              </p>
                              <h3 className="mt-2 font-poppins text-lg font-bold leading-snug group-hover:text-violet-300">
                                {ad.title}
                              </h3>
                              {ad.description && (
                                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                                  {ad.description}
                                </p>
                              )}
                              <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-violet-300">
                                Apri la scheda <ArrowRight className="h-4 w-4" />
                              </span>
                            </div>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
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
                          className="rounded-full border border-violet-500/30 bg-[#17102a] px-3 py-1.5 text-sm font-semibold text-violet-200 hover:border-violet-400"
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

            <section className="mt-10 rounded-3xl border border-pink-500/20 bg-[#17102a]/90 p-6 shadow-sm md:p-8">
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
                <a href="/blog/riconoscere-annunci-sospetti/" onClick={spaLink("/blog/riconoscere-annunci-sospetti")} className="rounded-full bg-violet-500/10 px-3 py-1.5 text-violet-200 hover:bg-violet-500/15">
                  Riconoscere un annuncio sospetto
                </a>
                <a href="/blog/privacy-messaggi-contatti/" onClick={spaLink("/blog/privacy-messaggi-contatti")} className="rounded-full bg-violet-500/10 px-3 py-1.5 text-violet-200 hover:bg-violet-500/15">
                  Privacy nei messaggi
                </a>
                <a href="/blog/premium-vs-gratuito/" onClick={spaLink("/blog/premium-vs-gratuito")} className="rounded-full bg-violet-500/10 px-3 py-1.5 text-violet-200 hover:bg-violet-500/15">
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
