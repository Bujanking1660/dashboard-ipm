# Dashboard Klaster IPM Kabupaten/Kota

Next.js 15 + Tailwind 3 + Recharts + Supabase (PostgreSQL). Tampilan liquid glass dengan background gradient.
Data: `data/dummy_ipm_2018.csv` (dummy, mengikuti struktur Muttaqin & Zulkarnain, 2020).

## Langkah menjalankan

1. **Buat project Supabase** (gratis), lalu buka *SQL Editor*, tempel isi `supabase/schema.sql`, klik *Run*.
2. **Isi environment**
   ```bash
   cp .env.example .env.local
   ```
   Isi `SUPABASE_URL`, `SUPABASE_ANON_KEY` (kunci publik), dan `SUPABASE_SERVICE_ROLE_KEY` (kunci rahasia, hanya untuk script Python).
3. **Hitung klaster dan simpan ke database**
   ```bash
   pip install -r scripts/requirements.txt
   python scripts/cluster.py --dry-run                 # cek hasil tanpa upload
   python scripts/cluster.py --year 2018 --k 3         # upload ke Supabase
   ```
4. **Jalankan dashboard**
   ```bash
   npm install
   npm run dev      # http://localhost:3000
   ```

## Struktur

| Path | Isi |
|---|---|
| `supabase/schema.sql` | Tabel, view `v_regency_cluster` / `v_cluster_centers`, dan RLS read-only |
| `scripts/cluster.py` | Z-score, K-Means, urutkan klaster rendah ke tinggi, upload |
| `app/page.tsx` | Server component: ambil data dari Supabase (cache 1 jam) |
| `components/Dashboard.tsx` | Seluruh UI dan chart |
| `public/bg.jpg` | Background gradient (ganti dengan gambarmu sendiri bila mau) |

## Catatan

- Kunci Supabase tidak diberi awalan `NEXT_PUBLIC_`, jadi hanya dipakai di server dan tidak ikut ke browser.
- Menjalankan ulang `cluster.py` menambah *run* baru; dashboard otomatis memakai run terbaru.
- Mengganti `--k` memakai label generik ("Klaster 1", dst.); label Rendah/Sedang/Tinggi khusus k=3.
- Hasil dummy berbeda dari paper (36/308/170 vs 19/381/114) karena datanya memang bukan data BPS asli.
"# dashboard-ipm" 
