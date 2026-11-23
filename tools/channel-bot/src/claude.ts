// Anthropic Messages API over fetch. Docs: https://docs.claude.com/en/api/messages

export interface ClaudeOpts { apiKey: string; model: string; maxTokens?: number; base?: string }

export async function ask(o: ClaudeOpts, system: string, user: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${o.base ?? 'https://api.anthropic.com'}/v1/messages`, {
      method: 'POST',
      headers: { 'x-api-key': o.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: o.model, max_tokens: o.maxTokens ?? 6000, system, messages: [{ role: 'user', content: user }] }),
    });
    if (r.ok) {
      const j = (await r.json()) as { content: { type: string; text?: string }[] };
      return j.content.filter(c => c.type === 'text').map(c => c.text).join('');
    }
    // 429 / 529 / 5xx: wait and retry a few times; anything else is a real error (never log the key)
    if ((r.status === 429 || r.status >= 500) && attempt < 4) { await new Promise(res => setTimeout(res, 15_000 * (attempt + 1))); continue; }
    throw new Error(`Anthropic: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  }
}

/** The first JSON object in a reply (the model may wrap it in a code fence). */
export function extractJson<T>(text: string): T {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const src = fenced ? fenced[1] : text;
  const start = src.indexOf('{');
  const end = src.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in the reply');
  return JSON.parse(src.slice(start, end + 1)) as T;
}
