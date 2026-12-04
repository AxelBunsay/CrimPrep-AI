import { createElement } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AssessmentLauncher } from "@/components/review/assessment-launcher";

vi.mock("@/app/actions/assessment", () => ({
  startAssessmentAttempt: vi.fn(),
}));

describe("AssessmentLauncher", () => {
  it("keeps duration in Exam Mode and preserves resume and results links", () => {
    render(createElement(AssessmentLauncher, {
      reviewSessionId: "review-session-1",
      available: true,
      attempts: [
        {
          id: "active-attempt-1",
          mode_code: "learning",
          status: "in_progress",
          started_at: "2026-12-04T00:00:00.000Z",
          submitted_at: null,
        },
        {
          id: "completed-attempt-1",
          mode_code: "exam",
          status: "submitted",
          started_at: "2026-12-03T00:00:00.000Z",
          submitted_at: "2026-12-03T00:15:00.000Z",
        },
      ],
    }));

    const learningSection = screen.getByRole("region", { name: "Learning Mode" });
    const examSection = screen.getByRole("region", { name: "Exam Mode" });

    expect(within(learningSection).getByRole("button", { name: "Start Learning Mode" })).toBeVisible();
    expect(within(learningSection).queryByLabelText("Duration")).not.toBeInTheDocument();
    expect(within(examSection).getByLabelText("Duration")).toHaveValue("30");
    expect(within(examSection).getByRole("button", { name: "Start Exam Mode" })).toBeVisible();

    expect(screen.getByRole("link", { name: /Learning Mode.*Resume/ })).toHaveAttribute(
      "href",
      "/assessments/active-attempt-1",
    );
    expect(screen.getByRole("link", { name: /Exam Mode.*View results/ })).toHaveAttribute(
      "href",
      "/assessments/completed-attempt-1/results",
    );
  });
});
