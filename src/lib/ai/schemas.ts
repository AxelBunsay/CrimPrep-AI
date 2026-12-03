import { z } from "zod";

export const objectiveQuestionSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["multiple_choice", "true_false", "identification", "multiple_response", "conceptual", "situational"]),
  question: z.string().trim().min(10).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(8).optional(),
  correctAnswer: z.string().trim().min(1).max(500),
  correctAnswers: z.array(z.string().trim().min(1).max(500)).min(1).max(8).optional(),
  acceptedAlternatives: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  explanation: z.string().trim().min(10).max(3000),
  difficulty: z.enum(["easy", "intermediate", "hard"]),
  subjectReference: z.string().trim().min(1).max(120),
  topicReference: z.string().trim().min(1).max(120).optional(),
  sourceChunkIds: z.array(z.string().uuid()).min(1).max(10),
  pdfPages: z.array(z.number().int().min(1)).max(50).default([]),
  flaggedAmbiguous: z.boolean().default(false),
}).superRefine((value, context) => {
  if (["multiple_choice", "multiple_response", "true_false"].includes(value.type) && !value.options) {
    context.addIssue({ code: "custom", path: ["options"], message: "This question type requires answer options." });
  }
  if (value.type === "multiple_response" && !value.correctAnswers?.length) {
    context.addIssue({ code: "custom", path: ["correctAnswers"], message: "Multiple-response questions require the complete correct option set." });
  }
  if (value.type === "multiple_response" && value.correctAnswers?.some((answer) => !value.options?.includes(answer))) {
    context.addIssue({ code: "custom", path: ["correctAnswers"], message: "Every correct response must match an available option." });
  }
  if (value.type !== "multiple_response" && value.correctAnswers?.length) {
    context.addIssue({ code: "custom", path: ["correctAnswers"], message: "Only multiple-response questions may have a correct option set." });
  }
  if (value.type === "multiple_choice" && value.correctAnswer && value.options && !value.options.includes(value.correctAnswer)) {
    context.addIssue({ code: "custom", path: ["correctAnswer"], message: "The correct answer must match an option." });
  }
});

export const essayQuestionSchema = z.object({
  id: z.string().uuid(),
  prompt: z.string().trim().min(10).max(3000),
  expectedKeyConcepts: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  criteria: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  difficulty: z.enum(["easy", "intermediate", "hard"]),
  sourceChunkIds: z.array(z.string().uuid()).min(1).max(10),
  pdfPages: z.array(z.number().int().min(1)).max(50).default([]),
});

export const generatedReviewSchema = z.object({
  objectiveQuestions: z.array(objectiveQuestionSchema).max(200).default([]),
  essayQuestions: z.array(essayQuestionSchema).max(50).default([]),
  aiGenerated: z.literal(true),
}).superRefine((value, context) => {
  const ids = [...value.objectiveQuestions.map((item) => item.id), ...value.essayQuestions.map((item) => item.id)];
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", path: ["objectiveQuestions"], message: "Duplicate question IDs are not allowed." });
  }
});

export type GeneratedReview = z.infer<typeof generatedReviewSchema>;
