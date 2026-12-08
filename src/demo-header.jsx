import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { useMediaQuery } from "@/hooks/use-media-query";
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
 * Docs and the repository instead. Below `lg` the page name and sources wrap onto a second row
 * under the logo and nav, and the DOM follows that order so Tab moves in reading order.
 */
export function DemoHeader({ page, sources = [] }) {
  const wide = useMediaQuery("lg");
  const logo = (
    <a
      className="flex shrink-0 items-center gap-1.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      href="/"
      aria-label="Revecto demos"
    >
      <Logo />
      <span className="text-sm font-semibold text-foreground">demos</span>
    </a>
  );
  const nav = (
    <nav className={`flex items-center gap-1 ${page && wide ? "" : "ms-auto"}`} aria-label="Revecto">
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
      {/* On a demo page the page's own Create or Render PDF is the one filled button. */}
      <Button size="sm" variant={page ? "outline" : "default"} render={<a href={API_KEY_URL} />}>
        Get an API key
      </Button>
    </nav>
  );
  const name = page && (
    <div className="flex min-w-0 items-center gap-3">
      <span className="hidden text-lg font-light text-border-strong lg:inline" aria-hidden="true">
        /
      </span>
      <h1 className="truncate text-sm font-medium text-text-secondary">{page}</h1>
    </div>
  );
  const source = page && (
    <div className="ms-auto">
      <SourceLinks sources={sources} />
    </div>
  );

  return (
    <header className="demo-header relative z-10 border-b bg-background">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:h-14 lg:flex-nowrap lg:px-6 lg:py-0">
        {logo}
        {!page || wide ? (
          <>
            {name}
            {source}
            {nav}
          </>
        ) : (
          <>
            {nav}
            <span className="basis-full" aria-hidden="true" />
            {name}
            {source}
          </>
        )}
      </div>
    </header>
  );
}
