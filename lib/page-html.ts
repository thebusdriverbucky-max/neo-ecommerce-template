import sanitizeHtml from "sanitize-html";

const { allowedTags, allowedAttributes } = sanitizeHtml.defaults;

/**
 * Makes the text of a page (Admin -> Settings) safe to show. Formatting, links,
 * pictures, videos and tables stay. Scripts and all that can run them, style
 * sheets, forms and embedded frames go.
 *
 * Keep sanitize-html out of `serverExternalPackages` in next.config.js. Vercel
 * switches off require() of ES modules, so it works there only inside the bundle.
 */
export function cleanPageHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [...allowedTags, "img", "picture", "source", "video", "details", "summary", "del", "ins"],
    allowedAttributes: {
      ...allowedAttributes,
      "*": ["class", "id", "style", "title", "lang", "dir", "align"],
      a: ["href", "name", "target", "rel"],
      source: ["src", "srcset", "sizes", "type", "media"],
      video: ["src", "poster", "width", "height", "controls", "autoplay", "loop", "muted", "playsinline"],
      ol: ["start", "type", "reversed"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan", "scope"],
      details: ["open"],
    },
  });
}
