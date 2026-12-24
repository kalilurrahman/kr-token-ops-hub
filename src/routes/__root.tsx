import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useLocation,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import tokenopsCss from "../tokenops/style.css?url";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MobileTabBar } from "@/components/MobileTabBar";
import { EmailLinkCompletion } from "@/components/EmailLinkCompletion";
import { WorkspaceProvider } from "@/components/WorkspaceProvider";
import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";
import { BusinessCaseTray } from "@/components/BusinessCaseTray";
import { WorkspaceScenarioCompareModal } from "@/components/WorkspaceScenarioCompareModal";
import { OnboardingTourModal } from "@/components/OnboardingTourModal";
import { RoleLensBanner } from "@/components/RoleLensBar";
import { FavoritesQuickBar } from "@/components/FavoritesQuickBar";
import { DEFAULT_THEME, THEME_COLOR, THEME_HEAD_SCRIPT } from "@/lib/theme";
import { RELEASE_VERSION } from "@/lib/release";
import { canonicalLink, SITE_ORIGIN } from "@/lib/canonical";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ reset }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "TokenOps Atlas — FinOps for LLM Tokens" },
      {
        name: "description",
        content:
          "The open reference for visibility, allocation, optimization, and governance of LLM token spend.",
      },
      { name: "author", content: "Kalilur Rahman" },
      // The release this build carries (package.json "version"); /version.json says the same.
      { name: "version", content: RELEASE_VERSION },
      { property: "og:title", content: "TokenOps Atlas — FinOps for LLM Tokens" },
      {
        property: "og:description",
        content:
          "The open reference for visibility, allocation, optimization, and governance of LLM token spend.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "TokenOps Atlas" },
      { property: "og:url", content: "https://tokenops.kalilurrahman.com/" },
      // The share image, self-hosted (public/og.png, 1200×630 PNG, drawn by scripts/make-share-card.mjs).
      { property: "og:image", content: `${SITE_ORIGIN}/og.png` },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:image", content: `${SITE_ORIGIN}/og.png` },
      { name: "twitter:title", content: "TokenOps Atlas — FinOps for LLM Tokens" },
      {
        name: "twitter:description",
        content:
          "The open reference for visibility, allocation, optimization, and governance of LLM token spend.",
      },
      { name: "theme-color", content: THEME_COLOR[DEFAULT_THEME] },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "TokenOps" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: tokenopsCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap",
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      // One canonical per page, for the route that is showing (src/lib/canonical.ts).
      canonicalLink(matches[matches.length - 1]?.pathname ?? "/"),
    ],
    scripts: [
      {
        children: THEME_HEAD_SCRIPT,
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "TokenOps Atlas",
          url: "https://tokenops.kalilurrahman.com",
          logo: "https://tokenops.kalilurrahman.com/icon-512.png",
          founder: { "@type": "Person", name: "Kalilur Rahman" },
          sameAs: ["https://www.linkedin.com/in/kalilurrahman/"],
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "TokenOps Atlas",
          url: "https://tokenops.kalilurrahman.com",
          description:
            "The open reference for visibility, allocation, optimization, and governance of LLM token spend.",
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { pathname } = useLocation();
  const isStudio = pathname === "/studio";

  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceProvider>
        <EmailLinkCompletion />
        <KeyboardShortcutsDialog />
        <BusinessCaseTray />
        <WorkspaceScenarioCompareModal />
        <OnboardingTourModal />
        <div className="to-bg-glow" aria-hidden="true" />
        <div className="to-bg-grid" aria-hidden="true" />
        <div className="tokenops-root flex min-h-screen flex-col">
          <SiteHeader />
          <main className={isStudio ? "app-shell-studio flex-1" : "app-shell flex-1"}>
            {!isStudio && <RoleLensBanner />}
            {!isStudio && <FavoritesQuickBar />}
            <Outlet />
          </main>
          <SiteFooter />
          <MobileTabBar />
        </div>
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
