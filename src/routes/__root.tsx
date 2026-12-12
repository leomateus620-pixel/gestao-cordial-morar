import { GTM_MARKER, gtmHeadScript, gtmNoscriptSrc } from "@/lib/cordial-site/gtm-install";
import { isGtmId } from "@/lib/cordial-site/meta-pixel";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Asset,
  useTags,
  Scripts,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
const Toaster = lazy(() =>
  import("@/components/ui/sonner").then(({ Toaster }) => ({ default: Toaster })),
);

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que você procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Ir para o início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Sistema temporariamente indisponível
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tentando reconectar… Tente de novo em instantes.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar de novo
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Ir para o início
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches }) => {
    if (matches.some((match) => ["/site", "/site-morar"].includes(String(match.routeId)))) {
      return {
        meta: [
          { charSet: "utf-8" },
          { name: "viewport", content: "width=device-width, initial-scale=1" },
        ],
      };
    }
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: "Gestão Cordial" },
        { name: "description", content: "Gestão integrada para Cordial Imóveis e Morar Imóveis." },
        { name: "author", content: "Gestão Cordial" },
        { property: "og:title", content: "Gestão Cordial" },
        {
          property: "og:description",
          content: "Gestão integrada para Cordial Imóveis e Morar Imóveis.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { name: "twitter:site", content: "@GestaoCordial" },
        { name: "twitter:title", content: "Gestão Cordial" },
        {
          name: "twitter:description",
          content: "Gestão integrada para Cordial Imóveis e Morar Imóveis.",
        },
        {
          property: "og:image",
          content:
            "https://storage.googleapis.com/gpt-engineer-file-uploads/ojSg4sQALQSrP2ecpYSlmBrCWjn1/social-images/social-1782145257479-WhatsApp_Image_2026-06-22_at_13.20.25.webp",
        },
        {
          name: "twitter:image",
          content:
            "https://storage.googleapis.com/gpt-engineer-file-uploads/ojSg4sQALQSrP2ecpYSlmBrCWjn1/social-images/social-1782145257479-WhatsApp_Image_2026-06-22_at_13.20.25.webp",
        },
      ],
      links: [
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Manrope:wght@400;500;600;700&family=Sora:wght@500;600;700&display=swap",
        },
        {
          rel: "stylesheet",
          href: appCss,
        },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function PublicHead() {
  const nonce = useRouter().options.ssr?.nonce;
  const tags = useTags();
  return tags.map((tag) =>
    tag.tag === "link" && tag.attrs?.rel === "modulepreload" ? null : (
      <Asset {...tag} key={`tsr-meta-${JSON.stringify(tag)}`} nonce={nonce} />
    ),
  );
}

function RootShell({ children }: { children: ReactNode }) {
  const publicSite = useRouterState({
    select: (s) => s.matches.some((m) => m.routeId === "/site" || m.routeId === "/site-morar"),
  });
  // Decided server-side by the /site loader (Cordial public host only); stable across navigation.
  const gtmId = useRouterState({
    select: (state) => {
      const match = state.matches.find((m) => m.routeId === "/site");
      const gtm = (match?.loaderData as { gtm?: { id: string } | null } | undefined)?.gtm;
      return gtm && isGtmId(gtm.id) ? gtm.id : null;
    },
  });
  const sections = (
    <>
      <head>
        {gtmId ? (
          <script
            data-gtm={GTM_MARKER}
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: gtmHeadScript(gtmId) }}
          />
        ) : null}
        {import.meta.env.PROD && publicSite ? <PublicHead /> : <HeadContent />}
      </head>
      <body>
        {gtmId ? (
          <noscript data-gtm={GTM_MARKER} suppressHydrationWarning>
            <iframe
              src={gtmNoscriptSrc(gtmId)}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
              title="Google Tag Manager"
            />
          </noscript>
        ) : null}
        {children}
        <Scripts />
      </body>
    </>
  );
  // The public client hydrates the children of <html>. This keeps event
  // delegation separate from any contact form already mounted on the page.
  if (
    import.meta.env.PROD &&
    typeof document !== "undefined" &&
    document.documentElement.hasAttribute("data-public-site")
  )
    return sections;
  return (
    <html lang="pt-BR" data-public-site={publicSite ? "" : undefined}>
      {sections}
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const publicSite = useRouterState({
    select: (state) =>
      state.matches.some((m) => m.routeId === "/site" || m.routeId === "/site-morar"),
  });

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {!publicSite && (
        <Suspense fallback={null}>
          <Toaster position="bottom-center" richColors closeButton />
        </Suspense>
      )}
    </QueryClientProvider>
  );
}
