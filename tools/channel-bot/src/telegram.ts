// Minimal Telegram Bot API client (fetch + FormData, no dependencies). Docs: https://core.telegram.org/bots/api

export interface Photo { name: string; bytes: Uint8Array }
export interface UrlButton { text: string; url: string }
const keyboard = (buttons?: UrlButton[]) => (buttons?.length ? { reply_markup: { inline_keyboard: [buttons.map(b => ({ text: b.text, url: b.url }))] } } : {});
export interface Update { update_id: number; message?: { message_id: number; chat: { id: number; type: string }; from?: { id: number }; text?: string } }

export class Telegram {
  private token: string;
  private base: string;
  constructor(token: string, base = 'https://api.telegram.org') { this.token = token; this.base = base; }

  private async call<T>(method: string, body: Record<string, unknown> | FormData): Promise<T> {
    const isForm = body instanceof FormData;
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(`${this.base}/bot${this.token}/${method}`, {
        method: 'POST',
        headers: isForm ? undefined : { 'content-type': 'application/json' },
        body: isForm ? body : JSON.stringify(body),
      });
      const j = (await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }))) as { ok: boolean; result: T; description?: string; parameters?: { retry_after?: number } };
      if (j.ok) return j.result;
      const wait = j.parameters?.retry_after;
      if (wait && attempt < 3) { await new Promise(res => setTimeout(res, (wait + 1) * 1000)); continue; }
      // never put the token in an error
      throw new Error(`Telegram ${method}: ${j.description ?? 'error'}`);
    }
  }

  sendMessage(chatId: string | number, html: string, buttons?: UrlButton[]) {
    return this.call<{ message_id: number }>('sendMessage', {
      chat_id: chatId, text: html, parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...keyboard(buttons),
    });
  }

  /** 2–10 photos as one album; the caption goes on the first photo (≤ 1024 visible chars). Albums cannot carry buttons. */
  sendAlbum(chatId: string | number, photos: Photo[], captionHtml?: string) {
    const fd = new FormData();
    fd.set('chat_id', String(chatId));
    fd.set('media', JSON.stringify(photos.map((p, i) => ({
      type: 'photo', media: `attach://p${i}`,
      ...(i === 0 && captionHtml ? { caption: captionHtml, parse_mode: 'HTML' } : {}),
    }))));
    photos.forEach((p, i) => fd.set(`p${i}`, new Blob([p.bytes as BlobPart], { type: 'image/png' }), p.name));
    return this.call<{ message_id: number }[]>('sendMediaGroup', fd);
  }

  sendPhoto(chatId: string | number, photo: Photo, captionHtml?: string, buttons?: UrlButton[]) {
    const fd = new FormData();
    fd.set('chat_id', String(chatId));
    fd.set('photo', new Blob([photo.bytes as BlobPart], { type: 'image/png' }), photo.name);
    if (captionHtml) { fd.set('caption', captionHtml); fd.set('parse_mode', 'HTML'); }
    if (buttons?.length) fd.set('reply_markup', JSON.stringify(keyboard(buttons).reply_markup));
    return this.call<{ message_id: number }>('sendPhoto', fd);
  }

  /** Quiz polls in channels are anonymous. Explanation ≤ 200 chars, question ≤ 300, 2–10 options of ≤ 100. */
  sendQuiz(chatId: string | number, question: string, options: string[], correct: number, explanation?: string, buttons?: UrlButton[]) {
    return this.call<{ message_id: number }>('sendPoll', {
      chat_id: chatId, question, options: options.map(text => ({ text })), type: 'quiz', is_anonymous: true,
      correct_option_id: correct, ...(explanation ? { explanation } : {}), ...keyboard(buttons),
    });
  }

  deleteMessages(chatId: string | number, ids: number[]) {
    return this.call<boolean>('deleteMessages', { chat_id: chatId, message_ids: ids });
  }

  getUpdates(offset: number, timeoutSec = 50) {
    return this.call<Update[]>('getUpdates', { offset, timeout: timeoutSec, allowed_updates: ['message'] });
  }

  getChat(chatId: string | number) {
    return this.call<{ id: number; title?: string; username?: string }>('getChat', { chat_id: chatId });
  }
}
