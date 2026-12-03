export const STAR_SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;
export type StarSign = (typeof STAR_SIGNS)[number];

export const LISTEN_TIMES = ["Morning", "Afternoon", "Evening", "Night"] as const;

export const MIN_ARTISTS = 5;
export const MAX_ARTISTS = 20;

/** Score at or above which a candidate is shown to users. */
export const MATCH_THRESHOLD = 50;
export const STRONG_MATCH = 75;
