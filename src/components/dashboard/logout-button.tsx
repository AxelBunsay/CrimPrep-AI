import { logout } from "@/app/actions/auth";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  return (
    <form action={logout}>
      <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-md border border-red-400/30 px-4 text-sm font-semibold text-red-300 transition hover:border-red-400/60 hover:bg-red-400/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-300"><LogOut size={16} aria-hidden="true" />Logout</button>
    </form>
  );
}
