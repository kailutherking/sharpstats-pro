import { resolveApiUrl } from "./apiUrl";

describe("resolveApiUrl", () => {
  it("turns a deployed backend hostname with trailing newlines into an HTTPS API URL", () => {
    const base = resolveApiUrl("sharpstats-backend-production.up.railway.app\n\n", "sharpstats-pro.vercel.app");
    expect(base).toBe("https://sharpstats-backend-production.up.railway.app/api");
  });

  it.each([
    [" https://backend.example.com/custom/api/\n", "https://backend.example.com/custom/api"],
    ["http://localhost:4000/api/", "http://localhost:4000/api"],
    ["/proxy/api/", "/proxy/api"],
    [undefined, "http://local.test:4000/api"],
    [" \n", "http://local.test:4000/api"],
  ])("resolves %p to %s", (configured, expected) => {
    expect(resolveApiUrl(configured, "local.test")).toBe(expected);
  });
});
