interface Env {
  API: Fetcher;
}

// Reenvía la request completa (HTTP y WebSocket) al Worker por service binding,
// así la cookie de sesión es de primera parte.
export const onRequest: PagesFunction<Env> = (context) => context.env.API.fetch(context.request);
