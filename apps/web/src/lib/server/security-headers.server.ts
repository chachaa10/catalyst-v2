const contentSecurityPolicy = (development: boolean) => {
  const script = development
    ? "'self' 'unsafe-inline' 'unsafe-eval'"
    : "'self' 'unsafe-inline'";

  const connect = development ? "'self' ws: wss:" : "'self'";

  return [
    "default-src 'self'",
    "base-uri 'self'",
    `connect-src ${connect}`,
    "font-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "img-src 'self' data: blob:",
    "object-src 'none'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
  ].join("; ");
};

export const securityHeaders = (development: boolean) => ({
  "Content-Security-Policy": contentSecurityPolicy(development),
  "Permissions-Policy":
    "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": development
    ? undefined
    : "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
});

export const applySecurityHeaders = (
  response: Response,
  development: boolean
) => {
  const headers = new Headers(response.headers);

  for (const [name, value] of Object.entries(securityHeaders(development))) {
    if (value !== undefined && !headers.has(name)) {
      headers.set(name, value);
    }
  }

  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
};
