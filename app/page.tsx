import Dashboard from "@/components/Dashboard";
import EmptyState from "@/components/EmptyState";
import { getSupabase } from "@/lib/supabase";
import type { Center, Row } from "@/lib/types";

export const revalidate = 3600; // data di-cache 1 jam

export default async function Page() {
  const sb = getSupabase();
  if (!sb) {
    return (
      <EmptyState
        title="Database belum terhubung"
        steps={[
          "Salin .env.example menjadi .env.local.",
          "Isi SUPABASE_URL dan SUPABASE_ANON_KEY dari Project Settings > API di Supabase.",
          "Jalankan ulang npm run dev.",
        ]}
      />
    );
  }

  const [rowsRes, centersRes] = await Promise.all([
    sb.from("v_regency_cluster").select("*").limit(1000),
    sb.from("v_cluster_centers").select("*").order("cluster"),
  ]);

  const rows = (rowsRes.data ?? []) as Row[];
  const centers = (centersRes.data ?? []) as Center[];

  if (rowsRes.error || centersRes.error || rows.length === 0 || centers.length === 0) {
    return (
      <EmptyState
        title="Belum ada hasil klaster"
        steps={[
          "Jalankan supabase/schema.sql di SQL Editor Supabase.",
          "Jalankan python scripts/cluster.py untuk menghitung dan menyimpan klaster.",
          "Muat ulang halaman ini.",
          ...(rowsRes.error ? [`Pesan error: ${rowsRes.error.message}`] : []),
        ]}
      />
    );
  }

  return <Dashboard rows={rows} centers={centers} />;
}
