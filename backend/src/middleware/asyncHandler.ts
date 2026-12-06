import type { RequestHandler } from "express";

/** Express 4 expects callbacks to return void. Forward async handler failures to its error middleware. */
export function asyncHandler(handler: (...args: Parameters<RequestHandler>) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next);
  };
}
