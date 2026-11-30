#!/usr/bin/env python3
"""K-Means kab/kota berdasarkan 4 indikator IPM, lalu simpan hasilnya ke Supabase.

Contoh:
  python scripts/cluster.py --csv data/dummy_ipm_2018.csv --year 2018 --k 3
  python scripts/cluster.py --dry-run          # hitung saja, tanpa upload
"""
import argparse
import json
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans

RENAME = {
    "Provinsi": "province",
    "Kabupaten/Kota": "name",
    "AHH": "life",          # Angka Harapan Hidup
    "HLS": "eys",           # Harapan Lama Sekolah
    "RLS": "mys",           # Rata-rata Lama Sekolah
    "Pengeluaran": "spend",
    "IPM": "hdi",
}
FEATURES = ["life", "eys", "mys", "spend"]
Z_COLS = [f"z_{f}" for f in FEATURES]


def load(csv_path: str) -> pd.DataFrame:
    df = pd.read_csv(csv_path).rename(columns=RENAME)
    missing = set(RENAME.values()) - set(df.columns)
    if missing:
        sys.exit(f"Kolom CSV tidak lengkap, kurang: {sorted(missing)}")
    df["province"] = df["province"].str.strip()
    df["name"] = df["name"].str.strip()
    return df.dropna(subset=FEATURES + ["hdi"]).reset_index(drop=True)


def run_kmeans(df: pd.DataFrame, k: int, seed: int):
    X = df[FEATURES].astype(float)
    Z = (X - X.mean()) / X.std(ddof=1)          # z-score ala SPSS (sampel)
    Z.columns = Z_COLS

    km = KMeans(n_clusters=k, n_init=10, random_state=seed).fit(Z.values)

    # Urutkan klaster dari skor-z rata-rata terendah -> tertinggi (1..k)
    order = np.argsort(km.cluster_centers_.mean(axis=1))
    rank = np.empty(k, dtype=int)
    rank[order] = np.arange(1, k + 1)
    cluster = rank[km.labels_]
    labels = ["Rendah", "Sedang", "Tinggi"] if k == 3 else [f"Klaster {i}" for i in range(1, k + 1)]

    res = df[["province", "name"]].copy()
    res["cluster"] = cluster
    res["label"] = [labels[c - 1] for c in cluster]
    res["distance"] = km.transform(Z.values)[np.arange(len(Z)), km.labels_]
    res = pd.concat([res, Z], axis=1)

    rows = []
    for c in range(1, k + 1):
        m = cluster == c
        rows.append({
            "cluster": c, "label": labels[c - 1], "size": int(m.sum()),
            **{z: float(Z.loc[m, z].mean()) for z in Z_COLS},
            **{f"avg_{f}": float(df.loc[m, f].mean()) for f in FEATURES},
        })
    return res, pd.DataFrame(rows)


def records(df: pd.DataFrame) -> list[dict]:
    return json.loads(df.to_json(orient="records"))   # numpy -> tipe Python biasa


def batches(items: list, n: int = 500):
    for i in range(0, len(items), n):
        yield items[i:i + n]


def upload(df, res, centers, year: int, k: int):
    from supabase import create_client

    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        sys.exit("Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env.local atau .env")
    sb = create_client(url, key)

    # 1) regencies
    regs = records(df[["province", "name"]].drop_duplicates())
    for chunk in batches(regs):
        sb.table("regencies").upsert(chunk, on_conflict="province,name").execute()
    ids, start = {}, 0
    while True:
        page = sb.table("regencies").select("id,province,name").range(start, start + 999).execute().data
        ids.update({(r["province"], r["name"]): r["id"] for r in page})
        if len(page) < 1000:
            break
        start += 1000

    # 2) indikator
    ind = df[["province", "name", "hdi", *FEATURES]].copy()
    ind["regency_id"] = [ids[(p, n)] for p, n in zip(ind.province, ind.name)]
    ind["year"] = year
    ind = ind.drop(columns=["province", "name"])
    for chunk in batches(records(ind)):
        sb.table("hdi_indicators").upsert(chunk, on_conflict="regency_id,year").execute()

    # 3) run + hasil + pusat klaster
    run_id = sb.table("cluster_runs").insert({"year": year, "k": k}).execute().data[0]["id"]
    out = res.copy()
    out["regency_id"] = [ids[(p, n)] for p, n in zip(out.province, out.name)]
    out["run_id"] = run_id
    out = out.drop(columns=["province", "name"])
    for chunk in batches(records(out)):
        sb.table("cluster_results").insert(chunk).execute()

    ctr = centers.copy()
    ctr["run_id"] = run_id
    sb.table("cluster_centers").insert(records(ctr)).execute()
    print(f"Tersimpan: run_id={run_id}, {len(out)} kab/kota, k={k}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", default="data/dummy_ipm_2018.csv")
    ap.add_argument("--year", type=int, default=2018)
    ap.add_argument("--k", type=int, default=3)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    if not a.dry_run:
        from dotenv import load_dotenv
        root = Path(__file__).resolve().parent.parent
        # .env.local diutamakan (README), tapi .env di repo ini tetap ikut dibaca.
        load_dotenv(root / ".env.local")
        load_dotenv(root / ".env")

    df = load(a.csv)
    res, centers = run_kmeans(df, a.k, a.seed)
    print(centers[["cluster", "label", "size", *Z_COLS]].round(3).to_string(index=False))
    if a.dry_run:
        return
    upload(df, res, centers, a.year, a.k)


if __name__ == "__main__":
    main()
