import { z } from "zod";
import { STAR_SIGNS, LISTEN_TIMES, MIN_ARTISTS, MAX_ARTISTS } from "./constants";

const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM")
  .nullable();
const age = z.number().int().min(13).max(110).nullable();
const optStr = z.string().trim().max(120).nullable();
const optInt = z.number().int().min(0).max(100000).nullable();

export const OnboardingSchema = z.object({
  me: z.object({
    city: z.string().trim().min(1, "City is required").max(120),
    country: z.string().trim().min(1, "Country is required").max(80),
    wrappedAge: age,
    actualAge: age,
    starSign: z.enum(STAR_SIGNS),
    joinedMonth: month,
    topArtists: z
      .array(z.string().trim().min(1).max(120))
      .min(MIN_ARTISTS, `Add at least ${MIN_ARTISTS} artists`)
      .max(MAX_ARTISTS, `At most ${MAX_ARTISTS} artists`),
  }),
  twin: z.object({
    city: z.string().trim().min(1, "Twin's city is required").max(120),
    country: z.string().trim().min(1, "Twin's country is required").max(80),
    age,
    starSign: z.enum(STAR_SIGNS),
    usuallyListens: z.enum(LISTEN_TIMES).nullable(),
    joinedMonth: month,
  }),
  connection: z.object({
    artistFrom: optStr,
    artistTo: optStr,
    sharedTopArtists: optInt,
    song: optStr,
    songArtist: optStr,
    playCount: optInt,
  }),
});
export type Onboarding = z.infer<typeof OnboardingSchema>;

export const SignupSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  displayName: z.string().trim().min(2).max(40),
  confirm18: z.literal(true, { message: "You must be 18 or older" }),
});

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
