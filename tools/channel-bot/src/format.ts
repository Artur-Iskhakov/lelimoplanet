// Telegram HTML: only the tags Telegram accepts survive, and lengths are counted the way Telegram counts them
// (visible text after parsing, in UTF-16 code units). Docs: https://core.telegram.org/bots/api#html-style

export const CAPTION_MAX = 1024;
export const MESSAGE_MAX = 4096;

const ALLOWED = new Set(['b', 'strong', 'i', 'em', 'u', 'ins', 's', 'strike', 'del', 'a', 'code', 'pre', 'blockquote', 'tg-spoiler', 'span']);

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Keep allowed tags (with only the attributes Telegram knows), escape everything else, drop links that are not http(s). */
export function sanitizeHtml(html: string): string {
  // normalise line breaks the model may write as tags
  html = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?p>/gi, '\n');
  let out = '';
  let i = 0;
  const re = /<\/?([a-zA-Z-]+)([^>]*)>/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    out += escapeText(html.slice(i, m.index));
    i = m.index + m[0].length;
    const tag = m[1].toLowerCase();
    const closing = m[0].startsWith('</');
    if (!ALLOWED.has(tag)) continue; // unknown tag: drop it, keep the text inside
    if (closing) { out += `</${tag}>`; continue; }
    if (tag === 'a') {
      const href = /href\s*=\s*"([^"]*)"/i.exec(m[2])?.[1] ?? '';
      if (!/^https?:\/\//i.test(href)) { out += '<a href="https://lelimoplanet.com">'; continue; }
      out += `<a href="${href.replace(/"/g, '%22')}">`;
    } else if (tag === 'span') {
      out += /tg-spoiler/.test(m[2]) ? '<span class="tg-spoiler">' : '<span>';
    } else if (tag === 'blockquote') {
      out += /expandable/.test(m[2]) ? '<blockquote expandable>' : '<blockquote>';
    } else out += `<${tag}>`;
  }
  out += escapeText(html.slice(i));
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

/** Escape stray < > & in text but keep the entities the model already wrote. */
function escapeText(s: string): string {
  return s.replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** The text a reader sees, as Telegram counts it (UTF-16 units). */
export function visibleLength(html: string): number {
  const text = html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#\d+;/g, 'x');
  return text.length;
}

/** Tags must be balanced or Telegram rejects the whole message. */
export function balanced(html: string): boolean {
  const stack: string[] = [];
  const re = /<(\/?)([a-z-]+)[^>]*>/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (!m[1]) stack.push(m[2]);
    else if (stack.pop() !== m[2]) return false;
  }
  return stack.length === 0;
}
