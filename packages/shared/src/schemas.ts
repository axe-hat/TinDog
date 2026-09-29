import { z } from "zod";
import { PLAN_IDS } from "./plans";

// Request schemas. The API validates every body/query with these and the web
// client uses the same ones for form validation.

export const GENDERS = ["male", "female", "unknown"] as const;

const email = z.string().trim().toLowerCase().email("A valid email is required").max(254);
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");
const dogName = z.string().trim().min(1, "Your dog needs a name").max(40);
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

export const signupSchema = z.object({
  email,
  password,
  dogName,
  breed: z.string().trim().max(60).default("Mixed breed"),
  city: z.string().trim().max(80).default(""),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(128),
});

export const profileUpdateSchema = z
  .object({
    name: dogName,
    breed: z.string().trim().max(60),
    age: z.number().int().min(0).max(30),
    gender: z.enum(GENDERS),
    city: z.string().trim().max(80),
    bio: z.string().trim().max(280),
    location: z.object({ lat: latitude, lng: longitude }).nullable(),
  })
  .partial();

export const discoverQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  radiusKm: z.coerce.number().min(1).max(20000).optional(),
  gender: z.enum(GENDERS).optional(),
  minAge: z.coerce.number().int().min(0).max(30).optional(),
  maxAge: z.coerce.number().int().min(0).max(30).optional(),
});

export const swipeSchema = z.object({
  targetId: z.number().int().positive(),
  liked: z.boolean(),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, "Message cannot be empty").max(2000),
  /** Client-generated id so retries never create duplicate messages. */
  clientId: z.string().uuid().optional(),
});

export const messagesQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const changePlanSchema = z.object({
  plan: z.enum(PLAN_IDS),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type DiscoverQuery = z.infer<typeof discoverQuerySchema>;
export type SwipeInput = z.infer<typeof swipeSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;
