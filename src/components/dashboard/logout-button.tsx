import { logout } from "@/app/actions/auth";

export function LogoutButton() {
  return (
    <form action={logout}>
      <button type="submit" className="h-10 rounded-md border border-border px-4 text-sm font-semibold text-secondary transition hover:border-accent/50 hover:text-primary">Logout</button>
    </form>
  );
}
