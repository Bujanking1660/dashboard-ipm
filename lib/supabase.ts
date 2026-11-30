import { createClient } from "@supabase/supabase-js";

// Dipanggil hanya dari server component, jadi kunci tidak ikut ke browser.
export function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
