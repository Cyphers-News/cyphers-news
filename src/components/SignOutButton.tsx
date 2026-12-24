export function SignOutButton({ className = "" }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post" className="contents">
      <button type="submit" className={`${className} cursor-pointer bg-transparent border-0`} style={{ font: "inherit" }}>
        Log out
      </button>
    </form>
  );
}
