function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export function handleRequest(request: Request): Response {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/health' && request.method === 'GET') {
    return json({ ok: true });
  }
  return json({ ok: false, error: 'not_found' }, 404);
}

export default {
  fetch(request: Request): Response {
    return handleRequest(request);
  },
} satisfies ExportedHandler;
