const BARE_HOSTNAME = /^(?:[a-z\d-]+\.)+[a-z][a-z\d-]*$/i;

export function resolveApiUrl(configuredUrl: string | undefined, browserHostname: string): string {
  const configured = configuredUrl?.trim();
  if (!configured) { return `http://${browserHostname}:4000/api`; }

  const base = configured.replace(/\/+$/, "");
  // Hosting providers can supply a public hostname in place of the full API URL.
  if (BARE_HOSTNAME.test(base)) { return `https://${base}/api`; }
  return base;
}
