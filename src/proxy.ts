import type { NextRequest } from "next/server";
import { refreshSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return refreshSession(request);
}

export const config = {
  // Everything except Next internals, static files (the calculator's scripts,
  // styles and fonts among them) and the public routes that never read a
  // session. A refresh there would only risk putting a member's new cookies
  // on a response a shared cache may keep: /api/headlines,
  // /api/dates/on-this-day, /api/movies, /api/movies/search and
  // /api/movies/trailer are marked public (PLAT-L1); /api/movies/tapes, where a
  // member adds a film, does read it. The daily clean-up (/api/cron/stories) carries its own secret and no
  // session either.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|db.txt|api/headlines|api/charts|api/legion|api/dates|api/movies(?:/search|/trailer)?$|api/cron|api/csp-report|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|js|css|woff2?|ttf|json|txt|html|map)$).*)"],
};
