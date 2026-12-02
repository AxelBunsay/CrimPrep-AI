import type { AiProvider, AiResponse } from "./provider";

export class DisabledAiProvider implements AiProvider {
  readonly name = "disabled";
  isConfigured() { return false; }
  async complete(): Promise<AiResponse> {
    throw new Error("AI providers are disabled until credentials and terms are verified.");
  }
}
