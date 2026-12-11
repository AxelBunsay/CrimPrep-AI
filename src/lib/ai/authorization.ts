import { getExternalAiConfigurationIssue, type AiConfiguration } from "./provider";

export function hasExternalAiConsent(value: FormDataEntryValue | null): boolean {
  return value === "on";
}

export function getAiGenerationBlockReason(
  configuration: AiConfiguration,
  useTestMock: boolean,
  externalDataConsent: boolean,
): string | null {
  if (useTestMock) return null;
  const configurationIssue = getExternalAiConfigurationIssue(configuration);
  if (configurationIssue) return configurationIssue;
  if (!externalDataConsent) return "Confirm that selected study text and optional notes may be sent to the configured external AI provider.";
  return null;
}
