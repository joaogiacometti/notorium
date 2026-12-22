/**
 * Why the app sends a Content Security Policy at all: EPUB books are HTML
 * from anywhere, rendered by foliate-js in same-origin `blob:` frames whose
 * sandbox must allow scripts. Those frames inherit the policy of the page
 * that creates them, and Next navigates without reloading the document, so
 * the policy has to cover every page, not only the reader's.
 *
 * Scripts run only with the request's nonce (Next stamps it on its own
 * scripts) or when loaded by such a script, so a book's inline scripts,
 * event handlers, and `javascript:` links never run. Images stay open to
 * `https:` because notes may embed external images; a stricter policy inside
 * each chapter (src/components/epubs/epub-book.ts) keeps books from loading
 * remote files.
 */

const VERCEL_BLOB_API = "https://vercel.com/api/blob/";

interface ContentSecurityPolicyInput {
  nonce: string;
  /** React's development build evaluates code for debugging. */
  development: boolean;
}

// Every directive but `script-src`, which carries each response's nonce.
const FIXED_DIRECTIVES = Object.entries({
  // Components set inline styles and foliate-js styles its shadow roots; it
  // loads a book's own stylesheets from `blob:` URLs.
  "style-src": ["'self'", "'unsafe-inline'", "blob:"],
  "img-src": ["'self'", "blob:", "data:", "https:"],
  "font-src": ["'self'", "blob:", "data:"],
  "media-src": ["'self'", "blob:"],
  // Files upload from the browser straight to Vercel Blob.
  "connect-src": ["'self'", VERCEL_BLOB_API],
  "frame-src": ["'self'", "blob:"],
  "worker-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
})
  .map(([name, sources]) => `${name} ${sources.join(" ")}`)
  .join("; ");

/**
 * @example buildContentSecurityPolicy({ nonce, development: false });
 */
export function buildContentSecurityPolicy({
  nonce,
  development,
}: ContentSecurityPolicyInput): string {
  const scriptSources = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    ...(development ? ["'unsafe-eval'"] : []),
  ];
  return `default-src 'self'; script-src ${scriptSources.join(" ")}; ${FIXED_DIRECTIVES}`;
}

/**
 * A fresh, unguessable nonce for one response.
 * @example createCspNonce(); // "3q2+7w..."
 */
export function createCspNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
