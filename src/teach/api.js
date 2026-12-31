// The calls of contracts/teach-ai.md. `call` comes from RolePage and already carries the token.

/** `call` sends a Blob as it is, with its type as the Content-Type. A Blob's type is always
 *  lowercased, so the form is written here with a boundary that has no capitals. */
function form(fields) {
  const boundary = `teach${Date.now()}${Math.floor(Math.random() * 1e9)}`;
  const parts = [];
  for (const [name, value] of Object.entries(fields)) {
    if (value === null || value === undefined) continue;
    const file = value instanceof Blob;
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"${file ? `; filename="${name}.webm"\r\nContent-Type: ${value.type || 'audio/webm'}` : ''}\r\n\r\n`, value, '\r\n');
  }
  parts.push(`--${boundary}--\r\n`);
  return new Blob(parts, { type: `multipart/form-data; boundary=${boundary}` });
}

export const teachApi = (call) => ({
  topics: () => call('/api/teach/topics'),
  past: () => call('/api/teach'),
  start: (topicId, lang) => call('/api/teach', { topicId, lang, consent: true }),
  get: (id) => call(`/api/teach/${id}`),
  events: (id, events) => call(`/api/teach/${id}/events`, { events }),
  doubt: async (id, n, fields) => call(`/api/teach/${id}/steps/${n}/doubt`, form(fields)),
  answer: async (id, n, fields) => call(`/api/teach/${id}/steps/${n}/answer`, form(fields)),
  upload: (id, seq, piece) => call(`/api/teach/${id}/recording/${seq}`, new Blob([piece], { type: 'application/octet-stream' }), 'PUT'),
  finish: (id, chunks) => call(`/api/teach/${id}/finish`, { chunks }),
});
