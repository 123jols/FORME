import { unavailable } from "./security";

const value = (name: string) => process.env[name]?.trim() || undefined;

export interface SupabaseConfig { url: string; publishableKey: string; secretKey: string; databaseUrl: string; /** The site's own address, for links in mails. Never taken from a request. */ origin: string }

/** All four belong together. A half-filled configuration is reported instead of quietly falling back to local files. */
export function supabaseConfig(): SupabaseConfig | null {
  const url = value("NEXT_PUBLIC_SUPABASE_URL"), publishableKey = value("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  const secretKey = value("SUPABASE_SECRET_KEY"), databaseUrl = value("DATABASE_URL");
  if (!url && !publishableKey && !secretKey && !databaseUrl) return null;
  if (!url || !publishableKey || !secretKey || !databaseUrl) {
    throw unavailable("Accounts are not fully set up on this server. See .env.example for the four Supabase settings.");
  }
  const origin = value("APP_ORIGIN")?.split(",")[0]?.trim();
  if (!origin) throw unavailable("Accounts are not fully set up on this server. APP_ORIGIN is missing.");
  return { url, publishableKey, secretKey, databaseUrl, origin };
}

/** Local accounts keep their data in a folder, so they work on one computer and never on a serverless host. */
export const localAllowed = () => !process.env.VERCEL && (process.env.NODE_ENV !== "production" || value("FORME_LOCAL_BACKEND") === "1");
export const localDir = () => value("FORME_DATA_DIR") ?? ".data";

export type BackendMode = "supabase" | "local";
/** Throws a 503 with a truthful reason when this deployment has no accounts. The guest app does not need any of this. */
export function backendMode(): BackendMode {
  if (supabaseConfig()) return "supabase";
  if (localAllowed()) return "local";
  throw unavailable("Accounts are not set up on this server. Everything you make stays in this browser.");
}
