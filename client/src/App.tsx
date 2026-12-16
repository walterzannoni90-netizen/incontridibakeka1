import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { lazy, Suspense, useEffect } from "react";
import { trackEvent } from "@/lib/analytics";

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
  useEffect(() => {
    void trackEvent("page_view");
  }, [location]);
  return null;
}

function Router() {
  return (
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
        <Route path={"/404"} component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
