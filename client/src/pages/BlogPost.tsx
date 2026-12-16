import { useEffect } from "react";
import { useRoute } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock3,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { blogArticles } from "@/data/blog-data";
import { useRouter } from "@/hooks/useRouter";
import { canonicalUrl, replaceJsonLd, setPageMetadata } from "@/lib/seo";

const ARTICLES_MAP: Record<string, (typeof blogArticles)[0]> = {};
blogArticles.forEach((article) => {
  ARTICLES_MAP[article.slug] = article;
});

function headingId(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

/**
 * Articolo con la stessa identità chiara dell'app (viola/rosa su chiaro).
 * Title/description identici alla pagina statica generata in build.
 */
export default function BlogPost() {
  const { navigate } = useRouter();
  const [, params] = useRoute<{ slug: string }>("/blog/:slug");
  const slug = params?.slug || "";
  const article = ARTICLES_MAP[slug];
  const headings =
    article?.content
      .split("\n")
      .filter((line) => line.startsWith("## "))
      .map((line) => line.replace("## ", "")) ?? [];
  const readingMinutes = article
    ? Math.max(1, Math.round(article.content.split(/\s+/).length / 200))
    : 0;
  const related = article
    ? [
        ...blogArticles.filter(
          (item) => item.slug !== article.slug && item.category === article.category,
        ),
        ...blogArticles.filter(
          (item) => item.slug !== article.slug && item.category !== article.category,
        ),
      ].slice(0, 3)
    : [];

  useEffect(() => {
    if (article) {
      setPageMetadata({
        title: `${article.title} | Incontri di Bakeka`,
        description: article.excerpt.slice(0, 160),
        path: `/blog/${article.slug}/`,
        type: "article",
      });
      replaceJsonLd("ld-article", {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: article.title,
        description: article.excerpt,
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        mainEntityOfPage: canonicalUrl(`/blog/${article.slug}/`),
        author: {
          "@type": "Organization",
          name: "Incontri di Bakeka",
          url: canonicalUrl("/"),
        },
      });
    } else {
      setPageMetadata({
        title: "Articolo non disponibile | Incontri di Bakeka",
        description: "Questa guida non è disponibile.",
        path: `/blog/${slug}/`,
        robots: "noindex,nofollow",
      });
    }
    return () => document.getElementById("ld-article")?.remove();
  }, [article, slug]);

  const spaLink =
    (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      navigate(path);
    };

  if (!article) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-violet-950/60 via-background to-pink-950/40/60 p-4">
        <div className="text-center">
          <h1 className="mb-2 font-poppins text-2xl font-bold">Articolo non trovato</h1>
          <p className="mb-4 text-muted-foreground">
            L'articolo che cerchi non esiste o è stato rimosso.
          </p>
          <Button onClick={() => navigate("/blog")}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Torna al blog
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-violet-950/60 via-background to-pink-950/40/60 text-foreground">
      <article className="mx-auto max-w-6xl px-4 py-8 md:py-12">
        <a
          href="/blog/"
          onClick={spaLink("/blog")}
          className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-violet-300 hover:text-violet-100"
        >
          <ArrowLeft className="h-4 w-4" /> Torna al blog
        </a>

        <header className="relative mb-10 overflow-hidden rounded-3xl border border-violet-500/20 bg-gradient-to-br from-violet-950/60 via-[#120b24] to-pink-950/40 p-6 shadow-sm md:p-12">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-pink-200/40 blur-3xl" />
          <div className="relative max-w-4xl">
            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="rounded-full bg-violet-500/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                {article.categoryTitle}
              </span>
              {article.city && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {article.city}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> {article.date}
              </span>
            </div>
            <h1 className="mb-4 font-poppins text-3xl font-bold leading-tight md:text-5xl">
              {article.title}
            </h1>
            <p className="max-w-3xl text-lg leading-relaxed text-muted-foreground">
              {article.excerpt}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-semibold text-violet-200">
              <span className="flex items-center gap-1">
                <Clock3 className="h-4 w-4" /> {readingMinutes} min di lettura
              </span>
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-4 w-4" /> Consigli pratici, senza promesse
              </span>
            </div>
          </div>
        </header>

        <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-6 rounded-2xl border border-violet-500/20 bg-[#17102a] p-5 shadow-sm">
              <p className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                <BookOpen className="h-4 w-4" /> In questa guida
              </p>
              <div className="space-y-3">
                {headings.slice(0, 8).map((heading) => (
                  <a
                    key={heading}
                    href={`#${headingId(heading)}`}
                    className="block text-sm leading-snug text-muted-foreground hover:text-violet-300"
                  >
                    {heading}
                  </a>
                ))}
              </div>
            </div>
          </aside>

          <div className="rounded-3xl border border-violet-500/20 bg-[#17102a] p-5 shadow-sm md:p-10">
            {article.content.split("\n").map((line, index) => {
              if (line.startsWith("## ")) {
                const heading = line.replace("## ", "");
                return (
                  <h2
                    key={index}
                    id={headingId(heading)}
                    className="mb-4 mt-10 scroll-mt-6 border-l-4 border-violet-500 pl-4 font-poppins text-2xl font-bold first:mt-0"
                  >
                    {heading}
                  </h2>
                );
              }
              if (line.startsWith("### ")) {
                return (
                  <h3 key={index} className="mb-3 mt-6 text-lg font-bold">
                    {line.replace("### ", "")}
                  </h3>
                );
              }
              if (line.startsWith("- **")) {
                const parts = line.match(/- \*\*(.+?)\*\*: (.+)/);
                if (parts) {
                  return (
                    <p key={index} className="mb-2">
                      <strong>{parts[1]}</strong>: {parts[2]}
                    </p>
                  );
                }
              }
              if (line.startsWith("- ")) {
                return (
                  <p key={index} className="mb-1 ml-4">
                    • {line.replace("- ", "")}
                  </p>
                );
              }
              if (line.match(/^\d+\.\s/)) {
                return (
                  <p key={index} className="mb-1 ml-4">
                    {line}
                  </p>
                );
              }
              if (line.trim() === "") {
                return <div key={index} className="h-3" />;
              }
              return (
                <p
                  key={index}
                  className="mb-4 text-[15px] leading-8 text-foreground/80 md:text-base"
                >
                  {line}
                </p>
              );
            })}
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-5 font-poppins text-2xl font-bold">Continua a leggere</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {related.map((item) => (
                <a
                  key={item.slug}
                  href={`/blog/${item.slug}/`}
                  onClick={spaLink(`/blog/${item.slug}`)}
                  className="group block rounded-3xl border border-violet-500/20 bg-[#17102a] p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-pink-300">
                    {item.categoryTitle}
                  </span>
                  <h3 className="mt-2 font-poppins font-bold leading-snug group-hover:text-violet-300">
                    {item.title}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {item.excerpt}
                  </p>
                </a>
              ))}
            </div>
          </section>
        )}

        <div className="mt-12 rounded-3xl border border-violet-500/20 bg-gradient-to-br from-violet-950/60 to-pink-950/40 p-6 text-center md:p-8">
          <h2 className="mb-2 font-poppins text-lg font-bold">
            Vuoi pubblicare il tuo annuncio?
          </h2>
          <p className="mx-auto mb-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
            La pubblicazione di base è gratuita. La piattaforma è in crescita:
            in alcune città gli annunci possono essere ancora pochi, ma il tuo
            profilo sarà visibile nella sua categoria e nella sua città.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="/?action=publish"
              onClick={spaLink("/?action=publish")}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-pink-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:opacity-90"
            >
              Pubblica gratis <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="/"
              onClick={spaLink("/")}
              className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-[#17102a] px-5 py-2.5 text-sm font-bold text-violet-300 hover:border-violet-400"
            >
              Vedi gli annunci attivi
            </a>
          </div>
        </div>
      </article>
    </div>
  );
}
