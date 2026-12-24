import Link from "next/link";

/** The page for something that is not there, in the site's own colours. */
export default function NotFound() {
  return (
    <div className="flex flex-col gap-3 max-w-[980px]">
      <h1 className="text-display font-semibold text-ink-1 m-0 leading-[1.1]">There is nothing here</h1>
      <p className="m-0 text-small text-ink-2">
        This page does not exist, or not any more. <Link href="/">Back to the calculator</Link>
      </p>
    </div>
  );
}
