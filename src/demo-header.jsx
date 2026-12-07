import "./demo-header.css";
import logoUrl from "./revecto-logo.svg";

/** A demo page's header: the Revecto logo linking to revecto.dev, the page title, a link back to the demo list and an API key link. */
export function DemoHeader({ title }) {
  return (
    <header className="demo-header">
      <a className="demo-header-home" href="https://www.revecto.dev" aria-label="revecto.dev">
        <img className="demo-header-logo" src={logoUrl} alt="Revecto" width="28" height="28" />
      </a>
      <h1>{title}</h1>
      <a className="demo-header-back" href="/">
        All demos
      </a>
      <a className="demo-header-cta" href="https://app.revecto.dev">
        Get an API key
      </a>
    </header>
  );
}
