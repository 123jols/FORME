import { backendMode } from "../config";
import { localAuth } from "./local";
import { supabaseAuth } from "./supabase";
import type { AuthAdapter } from "./types";

export type { AuthAdapter, AuthResult, SessionUser, SignInService } from "./types";
export const auth = (): AuthAdapter => (backendMode() === "supabase" ? supabaseAuth : localAuth);
