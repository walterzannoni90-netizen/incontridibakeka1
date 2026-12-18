import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import {
  COOKIE_CONSENT_EVENT,
  hasAgeConsent,
  hasAnalyticsConsent,
  isLegalPath,
  type CookieConsent,
} from "@/lib/consent";
import AgeGate from "./components/AgeGate";
import CookieConsentBanner from "./components/CookieConsent";
import ChristmasTheme from "./components/ChristmasTheme";

const Home = lazy(() => import("./pages/Home"));
const CityPage = lazy(() => import("./pages/CityPage"));
const CategoryPage = lazy(() => import("./pages/CategoryPage"));
const AdDetail = lazy(() => import("./pages/AdDetail"));
const AdminPanel = lazy(() => import("./pages/AdminPanel"));
const Shop = lazy(() => import("./pages/Shop"));
const MyAds = lazy(() => import("./pages/MyAds"));
const Profile = lazy(() => import("./pages/Profile"));
const Messages = lazy(() => import("./pages/Messages"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const NotFound = lazy(() => import("./pages/NotFound"));
const RecuperaPassword = lazy(() => import("./pages/RecuperaPassword"));
const LegalPage = lazy(() => import("./pages/Legal"));

function PrivacyPage() {
  return <LegalPage page="privacy" />;
}
function TerminiPage() {
  return <LegalPage page="termini" />;
}
function CookiePolicyPage() {
  return <LegalPage page="cookie-policy" />;
}
function ContattiPage() {
  return <LegalPage page="contatti" />;
}

const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function withBase(path: string): string {
  if (!ROUTER_BASE || path.startsWith(ROUTER_BASE + "/")) return path;
  return ROUTER_BASE + (path.startsWith("/") ? path : "/" + path);
}

function SpaRedirect() {
  const [_, navigate] = useLocation();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const path = params.get("path");
    if (path) {
      navigate(withBase(path));
    }
  }, [navigate]);
  return null;
}

function HomePage() {
  return <Home />;
}

function ConversionTracker() {
  const [location] = useLocation();
  const [analyticsAllowed, setAnalyticsAllowed] = useState(hasAnalyticsConsent);
  const lastTracked = useRef<string | null>(null);

  // Gli analytics partono solo dopo il consenso: se l'utente accetta dal
  // banner, la page_view della pagina corrente viene inviata in quel momento.
  useEffect(() => {
    const onConsent = (event: Event) => {
      const detail = (event as CustomEvent<CookieConsent>).detail;
      setAnalyticsAllowed(detail?.choice === "analytics");
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onConsent);
  }, []);

  useEffect(() => {
    if (!analyticsAllowed) return;
    if (lastTracked.current === location) return;
    lastTracked.current = location;
    void trackEvent("page_view");
  }, [location, analyticsAllowed]);

  return null;
}

function Router() {
  const [location] = useLocation();
  const [ageAccepted, setAgeAccepted] = useState(hasAgeConsent);

  // Age gate globale 18+: blocca tutte le route tranne le pagine legali,
  // che devono restare sempre leggibili (anche dai link del gate stesso).
  if (!ageAccepted && !isLegalPath(location)) {
    return <AgeGate onAccept={() => setAgeAccepted(true)} />;
  }

  return (
    <>
    <Suspense
      fallback={(
        <div className="min-h-screen bg-[#050303] px-4 py-10 text-[#fff8f0]" aria-live="polite" aria-label="Caricamento">
          <div className="mx-auto max-w-5xl animate-pulse space-y-6">
            <div className="h-10 w-48 rounded-lg bg-[#2b171c]" />
            <div className="h-56 rounded-2xl bg-[#2b171c]" />
            <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="aspect-[4/5] rounded-2xl bg-[#2b171c]" />
              ))}
            </div>
          </div>
        </div>
      )}
    >
      <SpaRedirect />
      <ConversionTracker />
      <Switch>
        <Route path={"/"} component={HomePage} />
        <Route path={"/incontri/:city"} component={CityPage} />
        <Route path={"/categoria/:category"} component={CategoryPage} />
        <Route path={"/ad"} component={AdDetail} />
        <Route path={"/ad/:slug"} component={AdDetail} />
        <Route path={"/shop"} component={Shop} />
        <Route path={"/my-ads"} component={MyAds} />
        <Route path={"/profile"} component={Profile} />
        <Route path={"/messages"} component={Messages} />
        <Route path={"/messages/:id"} component={Messages} />
        <Route path={"/admin"} component={AdminPanel} />
        <Route path={"/blog"} component={Blog} />
        <Route path={"/blog/:slug"} component={BlogPost} />
        <Route path={"/recupera-password"} component={RecuperaPassword} />
        <Route path={"/privacy"} component={PrivacyPage} />
        <Route path={"/privacy/"} component={PrivacyPage} />
        <Route path={"/termini"} component={TerminiPage} />
        <Route path={"/termini/"} component={TerminiPage} />
        <Route path={"/cookie-policy"} component={CookiePolicyPage} />
        <Route path={"/cookie-policy/"} component={CookiePolicyPage} />
        <Route path={"/contatti"} component={ContattiPage} />
        <Route path={"/contatti/"} component={ContattiPage} />
        <Route path={"/404"} component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
    <CookieConsentBanner />
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <Router />
          <ChristmasTheme />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
