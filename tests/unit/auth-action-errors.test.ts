import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: {
    signUp: vi.fn(),
    updateUser: vi.fn(),
  },
  getAuthenticatedUser: vi.fn(),
}));

vi.mock("../../src/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: mocks.auth })),
}));

vi.mock("../../src/lib/auth/get-user", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { register, updatePassword } from "../../src/app/actions/auth";

describe("authentication action error responses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not expose provider sign-up errors that can enumerate accounts", async () => {
    mocks.auth.signUp.mockResolvedValue({
      data: { session: null },
      error: { message: "User already registered" },
    });

    const formData = new FormData();
    formData.set("fullName", "Synthetic Reviewer");
    formData.set("email", "reviewer@example.test");
    formData.set("password", "StrongPass9!");
    formData.set("confirmPassword", "StrongPass9!");

    await expect(register(undefined, formData)).resolves.toEqual({
      error: "Could not create an account. Check the information and try again.",
    });
  });

  it("does not expose provider password-update errors", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue({ id: "synthetic-user" });
    mocks.auth.updateUser.mockResolvedValue({
      error: { message: "Internal provider detail" },
    });

    const formData = new FormData();
    formData.set("password", "StrongPass9!");
    formData.set("confirmPassword", "StrongPass9!");

    await expect(updatePassword(undefined, formData)).resolves.toEqual({
      error: "Could not update your password. Check the requirements and try again.",
    });
  });
});
