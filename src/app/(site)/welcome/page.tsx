import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { loadProfile } from "@/lib/profile";
import { safeNext } from "@/lib/next-path";
import { cardClass } from "@/components/form-styles";
import { UsernameForm } from "./UsernameForm";

export const metadata: Metadata = { title: "Choose your username" };

/**
 * The one step every new member passes through: a username. Email sign-ups
 * already chose one on the form and go straight on; Discord and Google
 * sign-ups arrive without one and pick it here.
 */
export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <Suspense fallback={<p className="text-ink-3">One moment…</p>}>
      <WelcomeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function WelcomeContent({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const { next: rawNext } = await searchParams;
  const next = safeNext(Array.isArray(rawNext) ? rawNext[0] : rawNext);

  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) redirect(`/login?next=${encodeURIComponent(`/welcome?next=${next}`)}`);

  const profile = await loadProfile(supabase, user.id);
  if (profile?.username) redirect(next);

  return (
    <div className="flex justify-center desk:py-6">
      <section className={`${cardClass} w-full desk:w-[420px] flex flex-col gap-5`}>
        <h1 className="text-title font-semibold text-ink-1 m-0 leading-tight">Choose your username</h1>
        <UsernameForm userId={user.id} next={next} />
      </section>
    </div>
  );
}
