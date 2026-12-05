import "./demo-header.css";
import logoUrl from "./revecto-logo.svg";

/** A demo page's header: the Revecto logo, the page title and a link back to the demo list. */
export function DemoHeader({ title }) {
  return (
    <header className="demo-header">
      <img className="demo-header-logo" src={logoUrl} alt="Revecto" width="28" height="28" />
      <h1>{title}</h1>
      <a className="demo-header-back" href="/">
        All demos
      </a>
    </header>
  );
}
