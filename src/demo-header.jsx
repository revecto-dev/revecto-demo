import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { useMediaQuery } from "@/hooks/use-media-query";
import { GitHubIcon } from "./github-icon.jsx";
import { API_KEY_URL, DOCS_URL, REPO_URL } from "./links.js";

const textLink =
  "inline-flex h-6 items-center rounded-sm px-1 text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/** "Example:" and a GitHub link to `example`; `name` prefixes the link's accessible name. */
export function ExampleLink({ example, name }) {
  return (
    <div className="flex items-center gap-1 text-sm text-text-secondary">
      <GitHubIcon className="size-4 shrink-0" />
      <span className="ms-1">Example:</span>
      <a className={textLink} href={example.href} aria-label={`${name} example (${example.label}) on GitHub`}>
        {example.label}
      </a>
    </div>
  );
}

/**
 * The top bar of every demo page: the logo linking to the demo home, the page name, the page's
 * example link, "All demos" and "Get an API key". Without `page` it is the landing's bar, with
 * Docs and the examples repository instead. Below `lg` the page name and example link wrap onto a
 * second row under the logo and nav, and the DOM follows that order so Tab moves in reading order.
 */
export function DemoHeader({ page, example }) {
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
          <Button variant="ghost" size="sm" render={<a href={REPO_URL} aria-label="Examples on GitHub" />}>
            <GitHubIcon className="size-4" />
            <span className="max-sm:hidden">Examples</span>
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
  const exampleLink = page && (
    <div className="ms-auto">
      <ExampleLink example={example} name={page} />
    </div>
  );

  return (
    <header className="demo-header relative z-10 border-b bg-background">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:h-14 lg:flex-nowrap lg:px-6 lg:py-0">
        {logo}
        {!page || wide ? (
          <>
            {name}
            {exampleLink}
            {nav}
          </>
        ) : (
          <>
            {nav}
            <span className="basis-full" aria-hidden="true" />
            {name}
            {exampleLink}
          </>
        )}
      </div>
    </header>
  );
}
