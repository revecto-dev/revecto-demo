import { useRef, useState } from "react";
import { ArrowUpRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HttpChip } from "@/components/ui/http-chip";
import { cn } from "@/lib/utils";
import { DemoHeader, SourceLinks } from "../demo-header.jsx";
import { API_KEY_URL, DOCS_URL } from "../links.js";
import { DEMOS, searchFor, selectedDemo } from "./demos.js";

const linkClass =
  "inline-flex h-6 items-center gap-1.5 rounded-sm text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

function ApiCall({ demo }) {
  return (
    <span className="flex items-center gap-2 font-mono text-xs text-text-secondary">
      <HttpChip>{demo.method}</HttpChip>
      {demo.path}
    </span>
  );
}

function OpenLink({ demo }) {
  return (
    <a className={cn(linkClass, "text-iris")} href={demo.href}>
      Open demo
      <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
    </a>
  );
}

/** A plus mark centred on a frame-line intersection. */
function Plus({ className }) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute size-[11px] -translate-x-1/2 -translate-y-1/2", className)}>
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border-strong" />
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border-strong" />
    </span>
  );
}

function Preview({ demo }) {
  return (
    <section
      id="demo-preview"
      aria-label={`${demo.name} preview`}
      className="relative overflow-hidden rounded-xl border border-border-strong bg-card shadow-[0_24px_64px_-24px_rgb(0_0_0/0.7)]"
    >
      <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 border-b bg-background px-4 py-2">
        <h2 className="text-sm font-semibold text-foreground">{demo.name}</h2>
        <ApiCall demo={demo} />
        <span className="ms-auto flex flex-wrap items-center gap-x-4">
          <OpenLink demo={demo} />
          <SourceLinks sources={demo.sources} name={demo.name} />
        </span>
      </div>
      <div className="relative aspect-[16/10] bg-background">
        {DEMOS.filter(({ preview }) => preview).map(({ id, preview }) => (
          <img
            key={id}
            className={cn("absolute inset-0 size-full object-cover object-top", id !== demo.id && "hidden")}
            src={preview.src}
            alt={preview.alt}
            width="1440"
            height="900"
            decoding="async"
          />
        ))}
        {!demo.preview && (
          <div className="bg-grid absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
            <p className="text-base font-medium text-foreground">{demo.name}</p>
            <p className="max-w-sm text-sm text-text-secondary">{demo.line}</p>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The demo home: the pitch and the list of demos on the left, a large preview of the selected demo
 * on the right. The selection lives in `?demo=`; the arrow keys move it between the list items.
 */
export function LandingPage() {
  const [selected, setSelected] = useState(() => selectedDemo(window.location.search));
  const buttons = useRef([]);

  const select = (demo) => {
    setSelected(demo);
    window.history.replaceState(null, "", searchFor(window.location.search, demo.id) + window.location.hash);
  };

  // Below 960px the preview sits under the list, so a click brings it into view; the arrow keys keep focus in the list.
  const pick = (event, demo) => {
    select(demo);
    if (event.detail > 0 && !window.matchMedia("(min-width: 960px)").matches) {
      document.getElementById("demo-preview")?.scrollIntoView({ block: "nearest" });
    }
  };

  const onKeyDown = (event, index) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + DEMOS.length) % DEMOS.length;
    select(DEMOS[next]);
    buttons.current[next]?.focus();
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <DemoHeader />
      <main className="relative mx-auto grid w-full max-w-[1248px] flex-1 min-[960px]:grid-cols-[420px_minmax(0,1fr)] min-[960px]:border-x">
        <Plus className="left-0 top-0 max-[959px]:hidden" />
        <Plus className="left-[420px] top-0 max-[959px]:hidden" />
        <Plus className="left-full top-0 max-[959px]:hidden" />
        <div className="px-4 pt-10 sm:px-8 min-[960px]:border-e min-[960px]:pt-12">
          <h1 className="text-[1.625rem] font-medium tracking-[-0.03em] text-foreground sm:leading-[1.15]">
            Try the API. Get the <em className="font-serif text-[1.08em] font-normal tracking-[-0.01em] text-iris italic">PDF</em>.
          </h1>
          <p className="mt-3 max-w-[34ch] text-base text-text-secondary">
            Three demos that call the real Revecto API. No account needed, and each one links to its source.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="lg" render={<a href={API_KEY_URL} />}>
              Get an API key
            </Button>
            <Button size="lg" variant="outline" render={<a href={DOCS_URL} />}>
              Read the docs
            </Button>
          </div>
          <ul className="-mx-4 mt-8 border-t sm:-mx-8" aria-label="Demos">
            {DEMOS.map((demo, index) => {
              const on = demo.id === selected.id;
              return (
                // The row also selects on a click outside its button and links; the button carries the keyboard.
                <li
                  key={demo.id}
                  onClick={(event) => pick(event, demo)}
                  className={cn(
                    "cursor-pointer border-b border-l-[3px] pb-5 hover:bg-card/60",
                    on ? "border-l-iris bg-card hover:bg-card" : "border-l-transparent",
                  )}
                >
                  <button
                    ref={(element) => {
                      buttons.current[index] = element;
                    }}
                    type="button"
                    aria-pressed={on}
                    aria-controls="demo-preview"
                    onKeyDown={(event) => onKeyDown(event, index)}
                    className="block w-full cursor-pointer px-4 pt-5 pb-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-[29px]"
                  >
                    <span className="block text-[15px] font-semibold tracking-[-0.01em] text-foreground">{demo.name}</span>
                    <span className="mt-0.5 block text-sm text-text-secondary">{demo.line}</span>
                  </button>
                  <div className="flex flex-col gap-1 px-4 sm:px-[29px]">
                    <div className="flex items-center justify-between gap-4">
                      <ApiCall demo={demo} />
                      <OpenLink demo={demo} />
                    </div>
                    <SourceLinks sources={demo.sources} name={demo.name} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="relative px-4 py-8 sm:px-6 min-[960px]:py-6">
          <div
            aria-hidden="true"
            className="bg-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(#000,transparent_70%)]"
          />
          <div className="relative">
            <Preview demo={selected} />
          </div>
        </div>
      </main>
    </div>
  );
}
