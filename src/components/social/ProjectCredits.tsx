import d from "./discover.module.css";

export type Credit = { name: string; role: string };
export function Credits({ credits }: { credits: Credit[] }) {
  return (
    <div className={d.credits}>
      {credits.map(({ name, role }, i) => (
        <span key={i}>
          <b>{name}</b> <small>{role}</small>
        </span>
      ))}
    </div>
  );
}
