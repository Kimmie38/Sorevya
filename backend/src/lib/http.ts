import type { FastifyRequest } from "fastify";
import type { ZodType, ZodTypeDef } from "zod";
import { config } from "../config.js";

/** Throw to send a JSON error: { error: code, message } with the given status. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message ?? code);
  }
}

export const badRequest = (code: string, message?: string, extra?: Record<string, unknown>) => new HttpError(400, code, message, extra);
export const unauthorized = (message = "Please sign in") => new HttpError(401, "unauthorized", message);
export const forbidden = (code = "forbidden", message = "You can't do that") => new HttpError(403, code, message);
export const notFound = (message = "Not found") => new HttpError(404, "not_found", message);
export const conflict = (code: string, message?: string) => new HttpError(409, code, message);

/** Validate input with zod; 400 with field errors on failure. */
export function parse<T>(schema: ZodType<T, ZodTypeDef, unknown>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw badRequest("invalid_input", "Please check the highlighted fields", { fields: r.error.flatten().fieldErrors });
  }
  return r.data;
}

/** The visitor's address. Behind Cloudflare it is in CF-Connecting-IP (X-Forwarded-For can be spoofed). */
export const clientIp = (req: FastifyRequest) => (config.TRUST_CLOUDFLARE && String(req.headers["cf-connecting-ip"] ?? "")) || req.ip;

/** UUID check for route params (avoids 500s on bad ids). */
export function uuid(id: unknown): string {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw notFound();
  return id;
}

/** Sorevya AI stopped a post. */
export const contentBlocked = (v: { reason: string | null; categories: string[] }): never => {
  throw new HttpError(422, "content_blocked", v.reason ?? "This can't be posted on Sorevya.", { categories: v.categories });
};

/** A paid-for limit was reached (search, AI, groups…). */
export const limitReached = (code: string, message: string, extra?: Record<string, unknown>) => new HttpError(402, code, message, extra);
