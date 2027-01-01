import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { CorsError } from "./cors";

/** An expected failure with a message written for the user. */
export class AppError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Route not found" });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  // A browser on an origin outside the allowlist: refuse it, without logging a stack trace per request.
  if (error instanceof CorsError) {
    res.status(403).json({ error: "Origin not allowed" });
    return;
  }
  if (error instanceof AppError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request", details: error.flatten() });
    return;
  }
  console.error("Request failed", error);
  res.status(500).json({ error: "Internal server error" });
};
