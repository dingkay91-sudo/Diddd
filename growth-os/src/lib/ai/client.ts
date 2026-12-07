import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { GeminiError, geminiErrorMessage } from "./gemini";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/**
 * Server-side refusal fallback: if the primary model declines a request, the
 * API re-runs it on a fallback model chosen by refusal category.
 */
export const FALLBACK = {
  betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[],
  fallbacks: "default" as const,
};

export type AiProvider = "anthropic" | "gemini";

/**
 * Which AI service to use. AI_PROVIDER ("anthropic" or "gemini") forces one;
 * otherwise Anthropic is used when its key is set, else Gemini.
 */
export function aiProvider(): AiProvider | null {
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const pref = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (pref === "gemini") return hasGemini ? "gemini" : null;
  if (pref === "anthropic") return hasAnthropic ? "anthropic" : null;
  return hasAnthropic ? "anthropic" : hasGemini ? "gemini" : null;
}

export function isAiConfigured() {
  return aiProvider() !== null;
}

export const AI_NOT_CONFIGURED = "The AI assistant is not configured. Set GEMINI_API_KEY (free) or ANTHROPIC_API_KEY on the server.";

let client: Anthropic | null = null;
export function getAnthropic() {
  if (aiProvider() !== "anthropic") throw new AiNotConfiguredError();
  client ??= new Anthropic({ maxRetries: 2 });
  return client;
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super(AI_NOT_CONFIGURED);
  }
}

/** Human-readable message for API failures (never leaks the key). */
export function aiErrorMessage(err: unknown): string {
  if (err instanceof AiNotConfiguredError) return err.message;
  if (err instanceof GeminiError) return geminiErrorMessage(err);
  if (err instanceof Anthropic.AuthenticationError) return "The Anthropic API key is invalid. Check ANTHROPIC_API_KEY.";
  if (err instanceof Anthropic.PermissionDeniedError) return "The Anthropic API key does not have access to this model.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limited by the Anthropic API — wait a moment and try again.";
  if (err instanceof Anthropic.BadRequestError) return `The AI request was rejected: ${err.message}`;
  if (err instanceof Anthropic.InternalServerError) return "The Anthropic API is having trouble right now. Try again shortly.";
  if (err instanceof Anthropic.APIConnectionError) return "Could not reach the Anthropic API. Check the server's network connection.";
  if (err instanceof Anthropic.APIError) return `AI service error (${err.status ?? "unknown"}).`;
  return err instanceof Error ? err.message : "Unexpected AI error.";
}
