import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Local review only. Never ship unsigned installers in the site's public assets.
export async function GET(request: Request, context: { params: Promise<{ system: string }> }) {
  if (process.env.NODE_ENV !== "development" || process.env.DESKTOP_LOCAL_PREVIEW !== "1" ||
      !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.get("host") ?? "")) {
    return new Response(null, { status: 404 });
  }
  const { system } = await context.params;
  const file = system === "mac" ? "Cyphers-Desktop-Mac.dmg" :
    system === "windows" ? "Cyphers-Desktop-Windows-x64-Setup.exe" : null;
  if (!file) return new Response(null, { status: 404 });
  const data = await readFile(join(process.cwd(), ".desktop-preview", file)).catch(() => null);
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), { headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="' + file + '"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
