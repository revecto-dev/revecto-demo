import Mustache from "mustache";

class BudgetExceeded extends Error {
  constructor(kind) {
    super(kind === "too_large" ? "output exceeds maximum size" : "template exceeds render budget");
    this.kind = kind;
  }
}

// Output is the concatenation of leaf values (text, escaped and raw variables), so counting leaves
// bounds the final length without counting nested section buffers twice. Counting token visits per
// renderTokens call bounds loops that emit nothing, such as nested sections over empty bodies.
class BoundedWriter extends Mustache.Writer {
  #length = 0;
  #steps = 0;
  #limits;

  constructor(limits) {
    super();
    this.#limits = limits;
  }

  #emit(value) {
    if (typeof value === "string") {
      this.#length += value.length;
      if (this.#length > this.#limits.maxOutputLength) throw new BudgetExceeded("too_large");
    }
    return value;
  }

  renderTokens(tokens, ...rest) {
    this.#steps += tokens.length + 1;
    if (this.#steps > this.#limits.maxSteps) throw new BudgetExceeded("too_complex");
    return super.renderTokens(tokens, ...rest);
  }

  rawValue(...args) {
    return this.#emit(super.rawValue(...args));
  }

  escapedValue(...args) {
    return this.#emit(super.escapedValue(...args));
  }

  unescapedValue(...args) {
    return this.#emit(super.unescapedValue(...args));
  }
}

/**
 * Fills `html` with `data` the way Revecto fills a template: Mustache with `{{x}}` HTML-escaped and
 * `{{{x}}}` raw, no partials. `limits` bounds the output length (UTF-16 code units) and the token
 * visits, every section iteration included. Gives `{ ok: true, html }`, or `{ ok: false, kind, error }`
 * with `kind` one of `invalid`, `too_large` and `too_complex`.
 */
export function interpolate(html, data, limits) {
  const writer = new BoundedWriter(limits);
  try {
    return { ok: true, html: writer.render(html, data) };
  } catch (error) {
    if (error instanceof BudgetExceeded) return { ok: false, kind: error.kind, error: error.message };
    return { ok: false, kind: "invalid", error: error instanceof Error ? error.message : String(error) };
  }
}
