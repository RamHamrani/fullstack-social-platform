const HASHTAG_SPAN_RE = /<span class="pe-hashtag">#([A-Za-z][A-Za-z0-9_]{1,49})<\/span>/g;

/** The editor marks hashtags with a span; turn each into a link to that hashtag's page. */
export function linkHashtags(html) {
  return html.replace(
    HASHTAG_SPAN_RE,
    (_, tag) => `<a class="pe-hashtag" href="/tags/${tag.toLowerCase()}">#${tag}</a>`,
  );
}
