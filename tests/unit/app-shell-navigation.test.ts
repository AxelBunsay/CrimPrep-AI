import { createElement, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { usePathnameMock } = vi.hoisted(() => ({ usePathnameMock: vi.fn(() => "/tos") }));
vi.mock("next/navigation", () => ({ usePathname: usePathnameMock }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...props }, children),
}));

import { AppShell } from "../../src/components/layout/app-shell";

afterEach(() => {
  cleanup();
  usePathnameMock.mockReturnValue("/tos");
});

function renderShell() {
  return render(createElement(
    AppShell,
    { fullName: "Alex Student", email: "alex@example.test" },
    createElement("main", null, "Protected page content"),
  ));
}

describe("AppShell navigation and profile link", () => {
  it("removes duplicate top navigation and makes the full profile a direct settings link", () => {
    renderShell();

    expect(screen.queryByText("Student workspace")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Logout" })).not.toBeInTheDocument();
    expect(screen.queryByText("Account Settings")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "PRC Coverage" })).toHaveAttribute("aria-current", "page");

    const profile = screen.getByRole("link", { name: "Account Settings for Alex Student, alex@example.test" });
    expect(profile).toHaveAttribute("href", "/settings");
    expect(profile).toHaveTextContent("Alex Student");
    expect(screen.getByText("alex@example.test")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(profile.querySelector("svg")).toBeNull();
  });

  it("marks Account Settings active and preserves a visible hover treatment", () => {
    usePathnameMock.mockReturnValue("/settings/profile");
    renderShell();
    const profile = screen.getByRole("link", { name: /Account Settings for Alex Student/ });
    expect(profile).toHaveAttribute("aria-current", "page");
    expect(profile).toHaveClass("bg-accent/10", "text-highlight");
    expect(profile).toHaveClass("hover:bg-accent/15");
  });

  it("keeps the profile link accessible in collapsed mode and restores focus when mobile navigation closes", () => {
    renderShell();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    const collapsedProfile = screen.getByRole("link", { name: "Account Settings for Alex Student, alex@example.test" });
    expect(collapsedProfile).toHaveAttribute("href", "/settings");
    expect(collapsedProfile).not.toHaveTextContent("Alex Student");

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    expect(screen.getByRole("dialog", { name: "Mobile navigation" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Mobile navigation" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open navigation" })).toHaveFocus();
  });

  it("navigates directly from the mobile profile link and closes the navigation drawer", () => {
    renderShell();
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const dialog = screen.getByRole("dialog", { name: "Mobile navigation" });
    const mobileProfile = within(dialog).getByRole("link", { name: /Account Settings for Alex Student/ });
    expect(mobileProfile).toHaveAttribute("href", "/settings");
    fireEvent.click(mobileProfile);
    expect(screen.queryByRole("dialog", { name: "Mobile navigation" })).not.toBeInTheDocument();
  });
});
