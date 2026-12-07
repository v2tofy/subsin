import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ??
  "https://aghslyvaxxocwifvijsf.supabase.co";

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "sb_publishable_4iNvfhLwbJFRLMbGeZudAA_dUtSm7Yy";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
