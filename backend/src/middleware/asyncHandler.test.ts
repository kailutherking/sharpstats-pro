import express from "express";
import type { ErrorRequestHandler } from "express";
import request from "supertest";
import { asyncHandler } from "./asyncHandler";

it("forwards a rejected route promise to Express error handling", async () => {
  const app = express();
  const failure = new Error("Query failed");
  let received: unknown;
  const captureError: ErrorRequestHandler = (error, _req, res, _next) => {
    received = error;
    res.sendStatus(503);
  };
  app.get("/", asyncHandler(() => Promise.reject(failure)));
  app.use(captureError);

  await request(app).get("/").expect(503);
  expect(received).toBe(failure);
});
