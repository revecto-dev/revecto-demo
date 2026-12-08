import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { GitHubIcon } from "./github-icon.jsx";
import { API_KEY_URL, DOCS_URL, REPO_URL } from "./links.js";

const textLink =
  "inline-flex h-6 items-center rounded-sm px-1 text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/** "Source:" and a GitHub link per entry of `sources`; `name` prefixes each link's accessible name. */
export function SourceLinks({ sources, name }) {
  return (
    <div className="flex items-center gap-1 text-sm text-text-secondary">
      <GitHubIcon className="size-4 shrink-0" />
      <span className="ms-1">Source:</span>
      {sources.map(({ label, href }, index) => (
        <Fragment key={href}>
          {index > 0 && <span aria-hidden="true">·</span>}
          <a className={textLink} href={href} aria-label={`${name ? `${name} ` : ""}${label} source on GitHub`}>
            {label}
          </a>
        </Fragment>
      ))}
    </div>
  );
}

/**
 * The top bar of every demo page: the logo linking to the demo home, the page name, the page's
 * source links, "All demos" and "Get an API key". Without `page` it is the landing's bar, with
 * Docs and the repository instead. Below `lg` it wraps onto two rows.
 */
export function DemoHeader({ page, sources = [] }) {
  return (
    <header className="demo-header relative z-10 border-b bg-background">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:h-14 lg:flex-nowrap lg:px-6 lg:py-0">
        <a
          className="order-1 flex shrink-0 items-center gap-1.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          href="/"
          aria-label="Revecto demos"
        >
          <Logo />
          <span className="text-sm font-semibold text-foreground">demos</span>
        </a>
        {page && (
          <div className="order-4 flex min-w-0 items-center gap-3 lg:order-2">
            <span className="hidden text-lg font-light text-border-strong lg:inline" aria-hidden="true">
              /
            </span>
            <h1 className="truncate text-sm font-medium text-text-secondary">{page}</h1>
          </div>
        )}
        {page && (
          <>
            <div className="order-5 ms-auto lg:order-3">
              <SourceLinks sources={sources} />
            </div>
            <span className="order-3 basis-full lg:hidden" aria-hidden="true" />
          </>
        )}
        <nav className={`order-2 ms-auto flex items-center gap-1 lg:order-4 ${page ? "lg:ms-0" : ""}`} aria-label="Revecto">
          {page ? (
            <Button className="max-sm:hidden" variant="ghost" size="sm" render={<a href="/" />}>
              All demos
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" render={<a href={REPO_URL} aria-label="Source" />}>
                <GitHubIcon className="size-4" />
                <span className="max-sm:hidden">Source</span>
              </Button>
              <Button variant="ghost" size="sm" render={<a href={DOCS_URL} />}>
                Docs
              </Button>
            </>
          )}
          <Button size="sm" render={<a href={API_KEY_URL} />}>
            Get an API key
          </Button>
        </nav>
      </div>
    </header>
  );
}
