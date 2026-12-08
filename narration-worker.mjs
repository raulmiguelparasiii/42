import { commentsAPI } from './comments-api.mjs';
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/comments' || path.startsWith('/api/comments/')) return commentsAPI(request, env);
    const response = await env.ASSETS.fetch(request);
    if (new URL(request.url).pathname !== '/script.mp3' || response.status !== 200) return response;
    if (request.method !== 'GET' && request.method !== 'HEAD') return response;

    const headers = new Headers(response.headers);
    headers.set('Accept-Ranges', 'bytes');
    const range = request.headers.get('Range');
    const match = range && /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
    const validator = request.headers.get('If-Range');
    const etag = headers.get('ETag');
    const validatorMatches = !validator || (validator === etag && !validator.startsWith('W/')) ||
      validator === headers.get('Last-Modified');

    if (request.method === 'HEAD' || !match || (!match[1] && !match[2]) || !validatorMatches) {
      return new Response(response.body, { headers });
    }

    // The static binding can return the whole MP3 even for a single-range request.
    const audio = await response.arrayBuffer();
    const size = audio.byteLength;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    headers.delete('Content-Encoding');
    if (start >= size || end < start) {
      headers.set('Content-Range', `bytes */${size}`);
      headers.set('Content-Length', '0');
      return new Response(null, { status: 416, headers });
    }

    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(new Uint8Array(audio, start, end - start + 1), { status: 206, headers });
  }
};
