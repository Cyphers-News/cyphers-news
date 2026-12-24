import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";

export async function POST(request: NextRequest) {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  return NextResponse.redirect(`${siteOrigin(new URL(request.url).origin)}/`, { status: 303 });
}
