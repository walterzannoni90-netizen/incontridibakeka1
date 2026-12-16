import { useEffect, useMemo, useState } from "react";
import { ArrowRight, MapPin, Plus, ShieldCheck } from "lucide-react";
import { ITALIAN_CITIES, slugify } from "@shared/data";
import { CATEGORIES } from "@/data/categories";
import { useRouter } from "@/hooks/useRouter";
import { supabase } from "@/lib/supabaseClient";
import RotatingPromoBanner from "@/components/RotatingPromoBanner";
import {
  adPath,
  breadcrumbJsonLd,
  citySeo,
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

  const allAds = state.status === "ready" ? state.ads : [];
  const cityAds = allAds.filter((ad) => slugify(ad.city) === citySlug);
  // Nome reale dalla lista città o dagli annunci; lo slug è solo un fallback.
  const cityName =
    knownCity ?? cityAds[0]?.city ?? displayNameFromSlug(citySlug);
  const count = state.status === "ready" ? cityAds.length : undefined;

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
  }, [citySlug, retryKey]);

  const categoriesHere = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ad of cityAds) {
      counts.set(ad.category, (counts.get(ad.category) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, citySlug]);

  const otherCities = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const ad of allAds) {
      const slug = slugify(ad.city);
      if (slug === citySlug) continue;
      const entry = counts.get(slug) ?? { name: ad.city, count: 0 };
      entry.count += 1;
      counts.set(slug, entry);
    }
    return [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, citySlug]);

  const latestUpdate = cityAds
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
          <span aria-current="page">Incontri a {cityName}</span>
        </nav>

        <section className="rounded-3xl border border-violet-500/20 bg-[#17102a]/90 p-6 shadow-sm md:p-10">
          <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-violet-300">
            <MapPin className="h-3.5 w-3.5" /> {cityName} · solo maggiorenni
          </p>
          <h1 className="font-poppins text-3xl font-bold leading-tight md:text-5xl">
            Incontri a {cityName}
          </h1>
          {state.status === "ready" && count ? (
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
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-pink-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
            >
              <Plus className="h-4 w-4" /> Pubblica gratis il tuo annuncio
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
            Caricamento annunci a {cityName}…
          </p>
        )}

        {state.status === "error" && (
          <section className="mt-8 rounded-3xl border border-pink-500/20 bg-[#17102a] p-6 text-center shadow-sm">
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
              className="mt-4 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-700"
            >
              Riprova
            </button>
          </section>
        )}

        {state.status === "ready" && count === 0 && (
          <section className="mt-8 rounded-3xl border border-violet-500/20 bg-[#17102a] p-6 shadow-sm md:p-8">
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
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-pink-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
            >
              Pubblica gratis a {cityName} <ArrowRight className="h-4 w-4" />
            </a>
            {otherCities.length > 0 && (
              <div className="mt-8">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-violet-300">
                  Città con annunci attivi
                </h3>
                <div className="flex flex-wrap gap-2">
                  {otherCities.map(([slug, entry]) => (
                    <a
                      key={slug}
                      href={`/incontri/${slug}/`}
                      onClick={spaLink(`/incontri/${slug}`)}
                      className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-sm font-semibold text-violet-200 hover:border-violet-400"
                    >
                      {entry.name} · {entry.count}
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
                Annunci attivi a {cityName}
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cityAds.map((ad) => {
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
                          <p className="text-xs font-bold uppercase tracking-wide text-pink-300">
                            {categoryName(ad.category)}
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
                      className="rounded-full border border-violet-500/30 bg-[#17102a] px-3 py-1.5 text-sm font-semibold text-violet-200 hover:border-violet-400"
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

        <section className="mt-10 rounded-3xl border border-pink-500/20 bg-[#17102a]/90 p-6 shadow-sm md:p-8">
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
            <a href="/blog/incontri-sicuri-italia/" onClick={spaLink("/blog/incontri-sicuri-italia")} className="rounded-full bg-violet-500/10 px-3 py-1.5 text-violet-200 hover:bg-violet-500/15">
              Incontri più sicuri
            </a>
            <a href="/blog/riconoscere-annunci-sospetti/" onClick={spaLink("/blog/riconoscere-annunci-sospetti")} className="rounded-full bg-violet-500/10 px-3 py-1.5 text-violet-200 hover:bg-violet-500/15">
              Riconoscere un annuncio sospetto
            </a>
            <a href="/blog/come-funziona-incontri-di-bakeka/" onClick={spaLink("/blog/come-funziona-incontri-di-bakeka")} className="rounded-full bg-violet-500/10 px-3 py-1.5 text-violet-200 hover:bg-violet-500/15">
              Come funziona la piattaforma
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
