import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Clock3,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { slugify } from "@shared/data";
import { Card } from "@/components/ui/card";
import { blogArticles, type BlogArticle } from "@/data/blog-data";
import { useRouter } from "@/hooks/useRouter";
import { supabase } from "@/lib/supabaseClient";
import { setPageMetadata } from "@/lib/seo";

const CATEGORIES = [
  { slug: "piattaforma", title: "Conoscere la piattaforma" },
  { slug: "pubblicare", title: "Pubblicare con chiarezza" },
  { slug: "sicurezza", title: "Sicurezza e privacy" },
  { slug: "visibilita", title: "Visibilità e scadenze" },
];

function readingMinutes(article: BlogArticle): number {
  return Math.max(1, Math.round(article.content.split(/\s+/).length / 200));
}

/**
 * Blog con la stessa identità chiara dell'app (viola/rosa su chiaro).
 * Title/description identici alla pagina statica generata in build.
 * Le città linkate sono solo quelle con annunci attivi reali.
 */
export default function Blog() {
  const { navigate } = useRouter();
  const featured = blogArticles.slice(0, 3);
  const [activeCities, setActiveCities] = useState<
    { slug: string; name: string; count: number }[]
  >([]);

  useEffect(() => {
    setPageMetadata({
      title: "Blog ufficiale | Incontri di Bakeka",
      description:
        "Guide ufficiali di Incontri di Bakeka su pubblicazione, sicurezza, moderazione, visibilità e scadenze reali.",
      path: "/blog/",
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!supabase) return;
    supabase
      .from("ads")
      .select("city")
      .eq("is_active", true)
      .limit(500)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const counts = new Map<string, { name: string; count: number }>();
        for (const row of data as { city: string | null }[]) {
          if (!row.city) continue;
          const slug = slugify(row.city);
          const entry = counts.get(slug) ?? { name: row.city, count: 0 };
          entry.count += 1;
          counts.set(slug, entry);
        }
        setActiveCities(
          [...counts.entries()]
            .map(([slug, entry]) => ({ slug, ...entry }))
            .sort((a, b) => b.count - a.count),
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const articlesByCategory = (slug: string) =>
    blogArticles.filter((article) => article.category === slug);

  const spaLink =
    (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      navigate(path);
    };

  return (
    <div className="min-h-screen bg-gradient-to-b from-violet-950/60 via-background to-pink-950/40/60 text-foreground">
      <section className="relative overflow-hidden border-b border-violet-500/20 bg-gradient-to-br from-violet-950/60 via-[#120b24] to-pink-950/40 py-14 md:py-20">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-pink-200/40 blur-3xl" />
        <div className="absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-violet-200/50 blur-3xl" />
        <div className="relative mx-auto max-w-5xl px-4">
          <a
            href="/"
            onClick={spaLink("/")}
            className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-violet-300 hover:text-violet-100"
          >
            <ArrowLeft className="h-4 w-4" /> Torna agli annunci
          </a>
          <div className="mb-4 flex">
            <span className="inline-flex items-center gap-2 rounded-full bg-violet-500/15 px-3 py-1.5 text-xs font-bold uppercase tracking-[.16em] text-violet-300">
              <BookOpen className="h-4 w-4" /> Blog ufficiale
            </span>
          </div>
          <h1 className="max-w-3xl font-poppins text-4xl font-bold leading-tight md:text-6xl">
            Il blog ufficiale di Incontri di Bakeka
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Guide originali sul funzionamento del sito, sulla pubblicazione e
            sulla sicurezza: funzioni, costi e scadenze descritti senza numeri
            inventati.
          </p>
          <div className="mt-7 flex flex-wrap gap-3 text-xs font-semibold text-violet-200">
            <span className="flex items-center gap-2 rounded-full border border-violet-500/30 bg-[#17102a] px-3 py-2">
              <ShieldCheck className="h-4 w-4 text-violet-600" /> Sicurezza pratica
            </span>
            <span className="flex items-center gap-2 rounded-full border border-violet-500/30 bg-[#17102a] px-3 py-2">
              <BookOpen className="h-4 w-4 text-pink-300" /> Funzioni spiegate
            </span>
            <span className="flex items-center gap-2 rounded-full border border-violet-500/30 bg-[#17102a] px-3 py-2">
              <Sparkles className="h-4 w-4 text-violet-600" /> Scadenze trasparenti
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-12">
        <section className="mb-16">
          <p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-pink-300">
            In evidenza
          </p>
          <h2 className="mb-6 font-poppins text-3xl font-bold">Da leggere oggi</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {featured.map((article) => (
              <a
                key={article.slug}
                href={`/blog/${article.slug}/`}
                onClick={spaLink(`/blog/${article.slug}`)}
              >
                <Card className="group h-full overflow-hidden rounded-3xl border-violet-500/20 bg-[#17102a] shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
                  <div className="h-1.5 bg-gradient-to-r from-violet-600 to-pink-600" />
                  <div className="flex min-h-60 flex-col p-6">
                    <span className="text-xs font-bold uppercase tracking-wider text-pink-300">
                      {article.categoryTitle}
                    </span>
                    <h3 className="mt-4 font-poppins text-xl font-bold leading-snug group-hover:text-violet-300">
                      {article.title}
                    </h3>
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                      {article.excerpt}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-6 text-xs font-semibold text-violet-300">
                      <span className="flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" /> {readingMinutes(article)} min
                      </span>
                      <ArrowUpRight className="h-5 w-5 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />
                    </div>
                  </div>
                </Card>
              </a>
            ))}
          </div>
        </section>

        <section className="mb-16 rounded-3xl border border-violet-500/20 bg-[#17102a] p-6 shadow-sm md:p-8">
          <h2 className="font-poppins text-2xl font-bold">
            La piattaforma è in crescita
          </h2>
          <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
            Incontri di Bakeka sta crescendo e in alcune città o categorie gli
            annunci attivi possono essere ancora pochi. Non riempiamo le pagine
            con profili dimostrativi: se la tua città è vuota, puoi pubblicare
            gratis il primo annuncio e gestirlo dal tuo account.
          </p>
          <a
            href="/?action=publish"
            onClick={spaLink("/?action=publish")}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-pink-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Pubblica gratis il tuo annuncio
          </a>
        </section>

        {CATEGORIES.map((cat) => {
          const articles = articlesByCategory(cat.slug).slice(0, 6);
          if (articles.length === 0) return null;
          return (
            <section key={cat.slug} className="mb-16">
              <h2 className="mb-6 flex items-center gap-3 font-poppins text-2xl font-bold">
                <span className="h-6 w-1 rounded-full bg-gradient-to-b from-violet-600 to-pink-600" />
                {cat.title}
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {articles.map((article) => (
                  <a
                    key={article.slug}
                    href={`/blog/${article.slug}/`}
                    onClick={spaLink(`/blog/${article.slug}`)}
                  >
                    <Card className="group h-full overflow-hidden rounded-2xl border-violet-500/20 bg-[#17102a] shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-violet-300 hover:shadow-xl">
                      <div className="flex min-h-52 flex-col p-5">
                        <span className="mb-2 text-[10px] font-bold uppercase tracking-wider text-pink-300">
                          {article.categoryTitle}
                        </span>
                        <h3 className="mb-2 line-clamp-2 font-poppins text-base font-bold transition-colors group-hover:text-violet-300">
                          {article.title}
                        </h3>
                        <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                          {article.excerpt}
                        </p>
                        <span className="mt-auto flex items-center gap-1 pt-4 text-xs font-bold text-violet-300">
                          Leggi la guida <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </Card>
                  </a>
                ))}
              </div>
            </section>
          );
        })}

        {activeCities.length > 0 && (
          <section className="mb-16">
            <h2 className="mb-6 flex items-center gap-3 font-poppins text-2xl font-bold">
              <span className="h-6 w-1 rounded-full bg-gradient-to-b from-violet-600 to-pink-600" />
              Città con annunci attivi
            </h2>
            <div className="flex flex-wrap gap-2">
              {activeCities.map((city) => (
                <a
                  key={city.slug}
                  href={`/incontri/${city.slug}/`}
                  onClick={spaLink(`/incontri/${city.slug}`)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-[#17102a] px-3 py-1.5 text-sm font-semibold text-violet-200 hover:border-violet-400"
                >
                  <MapPin className="h-3.5 w-3.5 text-pink-300" />
                  {city.name} · {city.count}
                </a>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-3xl border border-violet-500/20 bg-gradient-to-br from-violet-950/60 to-pink-950/40 p-8">
          <h2 className="mb-4 font-poppins text-xl font-bold">
            Come raccontiamo la piattaforma
          </h2>
          <div className="grid grid-cols-1 gap-6 text-sm text-muted-foreground md:grid-cols-3">
            <div>
              <h3 className="mb-2 font-semibold text-foreground">Segnalazioni</h3>
              <p>
                Gli utenti possono segnalare gli annunci indicando il motivo:
                la segnalazione avvia una verifica, non una rimozione automatica.
              </p>
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-foreground">Privacy consapevole</h3>
              <p>
                Le guide spiegano come limitare i dati condivisi nei profili e
                nelle conversazioni.
              </p>
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-foreground">Informazioni verificabili</h3>
              <p>
                Funzioni, promozioni e scadenze sono descritte senza risultati,
                utenti o percentuali inventate.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
