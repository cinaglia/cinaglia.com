// Serves card.txt instead of the page to command-line HTTP clients, so
// `curl -L cinaglia.com` prints a short text card.
const CLI_CLIENT = /^(curl|wget|httpie|xh)\//i;

export async function onRequestGet({ request, env, next }) {
  const userAgent = request.headers.get('User-Agent') ?? '';
  const response = CLI_CLIENT.test(userAgent)
    ? await env.ASSETS.fetch(new URL('/card.txt', request.url))
    : await next();

  const varied = new Response(response.body, response);
  varied.headers.append('Vary', 'User-Agent');
  return varied;
}

export const onRequestHead = onRequestGet;
