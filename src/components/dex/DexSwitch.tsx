import Link from "next/link";
import { NavIcon } from "../nav/NavIcon";
import design from "../nav/member.module.css";

type View = "numbers" | "cyphers" | "diary";
export function DexSwitch({ view, pick }: { view: View; pick?: (v: Exclude<View, "diary">) => void }) {
  return (
    <nav aria-label="Dex views" className={design.switch}>
      {(
        [
          ["numbers", "Numbers", "calculator", "/almanac"],
          ["cyphers", "Cyphers", "cryptogram", "/almanac?view=cyphers"],
          ["diary", "Index", "encrypt", "/diary"],
        ] as const
      ).map(([key, label, icon, href]) => {
        const content = (
          <>
            <NavIcon name={icon} size={16} />
            {label}
          </>
        );
        return key !== "diary" && pick ? (
          <button key={key} type="button" aria-pressed={view === key} onClick={() => pick(key)}>
            {content}
          </button>
        ) : (
          <Link key={key} href={href} aria-current={view === key ? "page" : undefined}>
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
