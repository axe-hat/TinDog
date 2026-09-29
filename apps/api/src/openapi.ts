import { z } from "zod";
import {
  changePlanSchema, discoverQuerySchema, loginSchema, messagesQuerySchema,
  profileUpdateSchema, sendMessageSchema, signupSchema, swipeSchema,
} from "@tindog/shared";

// OpenAPI 3.1 document built from the same zod schemas the API validates
// with, so the docs can't describe a request shape the server rejects.

const json = (schema: z.ZodType) => ({
  content: { "application/json": { schema: z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) } },
});

const queryParams = (schema: z.ZodObject) =>
  Object.entries(schema.shape).map(([name, s]) => ({
    name,
    in: "query",
    required: false,
    schema: z.toJSONSchema(s as z.ZodType, { io: "input", unrepresentable: "any" }),
  }));

const idParam = { name: "id", in: "path", required: true, schema: { type: "integer" } };
const secured = [{ bearerAuth: [] }];
const ok = (description: string) => ({ description });

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "TinDog API",
    version: "3.0.0",
    description:
      "REST API for TinDog. Access tokens are short-lived bearer JWTs; refresh tokens live in an httpOnly cookie and rotate on every use. Realtime events are delivered over Socket.IO at /socket.io (auth: { token: <access token> }).",
  },
  servers: [{ url: "/api" }],
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
  },
  paths: {
    "/auth/signup": { post: { tags: ["auth"], summary: "Create account + dog", requestBody: json(signupSchema), responses: { 201: ok("Session"), 409: ok("Email taken") } } },
    "/auth/login": { post: { tags: ["auth"], summary: "Log in", requestBody: json(loginSchema), responses: { 200: ok("Session"), 401: ok("Bad credentials"), 429: ok("Rate limited") } } },
    "/auth/refresh": { post: { tags: ["auth"], summary: "Rotate refresh cookie, get a new access token", responses: { 200: ok("Session"), 401: ok("No / reused / expired session") } } },
    "/auth/logout": { post: { tags: ["auth"], summary: "Revoke the session family", responses: { 204: ok("Logged out") } } },
    "/auth/me": { get: { tags: ["auth"], summary: "Current user, dog and daily usage", security: secured, responses: { 200: ok("Me") } } },
    "/plans": { get: { tags: ["plans"], summary: "Plan catalogue", responses: { 200: ok("Plans") } } },
    "/plans/current": { put: { tags: ["plans"], summary: "Switch plan (demo - no payment)", security: secured, requestBody: json(changePlanSchema), responses: { 200: ok("Me") } } },
    "/dogs/discover": { get: { tags: ["dogs"], summary: "Swipe deck (keyset-paginated, optional radius/gender/age filters)", security: secured, parameters: queryParams(discoverQuerySchema), responses: { 200: ok("Dogs + nextCursor") } } },
    "/dogs/me": {
      get: { tags: ["dogs"], summary: "My dog", security: secured, responses: { 200: ok("Dog") } },
      patch: { tags: ["dogs"], summary: "Update my dog", security: secured, requestBody: json(profileUpdateSchema), responses: { 200: ok("Dog") } },
    },
    "/dogs/me/photo": {
      post: {
        tags: ["dogs"], summary: "Upload a photo (JPEG/PNG/WebP, max 5 MB)", security: secured,
        requestBody: { content: { "multipart/form-data": { schema: { type: "object", properties: { photo: { type: "string", format: "binary" } } } } } },
        responses: { 200: ok("Dog") },
      },
    },
    "/dogs/me/avatar": { post: { tags: ["dogs"], summary: "Replace photo with a new generated avatar", security: secured, responses: { 200: ok("Dog") } } },
    "/swipes": { post: { tags: ["swipes"], summary: "Like or pass; returns the match when mutual", security: secured, requestBody: json(swipeSchema), responses: { 200: ok("Swipe result"), 429: ok("Daily match quota reached") } } },
    "/matches": { get: { tags: ["matches"], summary: "My matches, most recent activity first", security: secured, parameters: [{ name: "cursor", in: "query", schema: { type: "string" } }], responses: { 200: ok("Matches + nextCursor") } } },
    "/matches/{id}": { delete: { tags: ["matches"], summary: "Unmatch", security: secured, parameters: [idParam], responses: { 204: ok("Removed") } } },
    "/matches/{id}/messages": {
      get: { tags: ["matches"], summary: "Conversation page (older via ?before=<messageId>)", security: secured, parameters: [idParam, ...queryParams(messagesQuerySchema)], responses: { 200: ok("Thread") } },
      post: { tags: ["matches"], summary: "Send a message (idempotent with clientId)", security: secured, parameters: [idParam], requestBody: json(sendMessageSchema), responses: { 201: ok("Message"), 429: ok("Daily message quota reached") } },
    },
  },
} as const;
