import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiErrorBody } from "@tindog/shared";
import { AppError } from "../lib/errors.js";
import { logger } from "../logger.js";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, "not_found", `No route for ${req.method} ${req.path}`));
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = String(req.id ?? "");
  let appErr: AppError;

  if (err instanceof AppError) {
    appErr = err;
  } else if (err?.type === "entity.parse.failed") {
    appErr = new AppError(400, "bad_json", "Request body is not valid JSON");
  } else if (err?.type === "entity.too.large") {
    appErr = new AppError(413, "payload_too_large", "Request body is too large");
  } else if (err?.name === "MulterError") {
    appErr = new AppError(400, "bad_upload", err.message);
  } else {
    (req.log ?? logger).error({ err }, "unhandled error");
    appErr = new AppError(500, "internal", "Something went wrong");
  }

  const body: ApiErrorBody = {
    error: { code: appErr.code, message: appErr.message, details: appErr.details, requestId },
  };
  res.status(appErr.status).json(body);
};
