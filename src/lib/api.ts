import type { ZodType } from "zod";
import { apiError } from "./auth";
import { HttpError } from "./rbac";

export async function withApiError(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    return apiError(error);
  }
}

export async function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body", "INVALID_JSON");
  }
  return schema.parse(body);
}
