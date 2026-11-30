"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Building2, ChevronDown, Gauge, MapPin, TrendingDown, TrendingUp } from "lucide-react";
import type { Center, Row } from "@/lib/types";

/* ---------- konstanta & helper ---------- */

// Warna per klaster (1 = terendah). Merah muda -> ungu muda -> ungu tua.
const PALETTE = ["#F0708C", "#B9A8F4", "#6A4CD8", "#F4A76B", "#5BB5A2", "#3D2C8D"];
const colorOf = (cluster: number) => PALETTE[(cluster - 1) % PALETTE.length];

const INDICATORS = [
  { z: "z_life", short: "Harapan hidup", full: "Angka Harapan Hidup" },
  { z: "z_eys", short: "Harapan sekolah", full: "Harapan Lama Sekolah" },
  { z: "z_mys", short: "Rata-rata sekolah", full: "Rata-rata Lama Sekolah" },
  { z: "z_spend", short: "Pengeluaran", full: "Pengeluaran per kapita" },
] as const;

const nf = (n: number, d = 2) =>
  n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
// Bulatkan koordinat SVG supaya hasil render server & klien identik
// (Math.sin/Math.cos bisa beda 1 digit terakhir antara mesin JS).
const rnd = (v: number, p = 2) => Math.round(v * 10 ** p) / 10 ** p;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const signed = (n: number) => (n >= 0 ? "+" : "−") + nf(Math.abs(n), 1);

/* ---------- komponen kecil ---------- */

function Logo() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="16" fill="none" stroke="#7a5ce6" strokeWidth="7" />
      <circle cx="22" cy="22" r="5" fill="#B9A8F4" />
    </svg>
  );
}

function Kpi({
  icon,
  value,
  label,
  dot,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  dot?: string;
}) {
  return (
    <div className="glass rounded-[28px] p-5 sm:p-6">
      <div className="flex items-start justify-between">
        <span className="grid size-11 place-items-center rounded-2xl bg-white/70">{icon}</span>
        {dot && <span className="mt-1 size-2.5 rounded-full" style={{ background: dot }} />}
      </div>
      <p className="mt-5 text-[30px] font-semibold leading-none tracking-tight">{value}</p>
      <p className="mt-2 text-[15px] leading-snug text-muted">{label}</p>
    </div>
  );
}

function Big({ value }: { value: number }) {
  const [int, dec] = nf(value, 2).split(",");
  return (
    <span className="text-[34px] font-semibold leading-none tracking-tight sm:text-[40px]">
      {int}
      <span className="text-muted/60">,{dec}</span>
    </span>
  );
}

function Badge({ tone, children }: { tone: "up" | "down"; children: React.ReactNode }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold text-white ${
        tone === "up" ? "bg-[#5cb800]" : "bg-[#ff4b1f]"
      }`}
    >
      {children}
    </span>
  );
}

function Gauge90({ pct, color }: { pct: number; color: string }) {
  const N = 28;
  const start = 200;
  const end = -20;
  const cx = 150;
  const cy = 150;
  const r1 = 100;
  const r2 = 128;
  const filled = Math.round((pct / 100) * N);
  return (
    <svg viewBox="0 0 300 200" className="w-full" role="img" aria-label={`${nf(pct, 1)} persen`}>
      {Array.from({ length: N }, (_, i) => {
        const a = ((start - (i * (start - end)) / (N - 1)) * Math.PI) / 180;
        return (
          <line
            key={i}
            x1={rnd(cx + r1 * Math.cos(a))}
            y1={rnd(cy - r1 * Math.sin(a))}
            x2={rnd(cx + r2 * Math.cos(a))}
            y2={rnd(cy - r2 * Math.sin(a))}
            stroke={i < filled ? color : "rgba(255,255,255,0.9)"}
            strokeWidth={9}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

type TipProps = {
  active?: boolean;
  label?: string;
  payload?: { name?: string; value?: number | null; color?: string }[];
};

function ChartTip({ active, payload, label }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-soft rounded-2xl px-3.5 py-2.5 text-sm">
      <p className="mb-1.5 font-semibold">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold">
            {p.value == null ? "–" : nf(p.value, 2)}
          </span>
        </p>
      ))}
    </div>
  );
}

/* ---------- dashboard ---------- */

export default function Dashboard({ rows, centers }: { rows: Row[]; centers: Center[] }) {
  const [province, setProvince] = useState("all");
  const [rankMode, setRankMode] = useState<"top" | "bottom">("top");

  const clusters = useMemo(() => [...centers].sort((a, b) => a.cluster - b.cluster), [centers]);
  const provinces = useMemo(
    () => Array.from(new Set(rows.map((r) => r.province))).sort((a, b) => a.localeCompare(b, "id")),
    [rows],
  );
  const view = useMemo(
    () => (province === "all" ? rows : rows.filter((r) => r.province === province)),
    [rows, province],
  );
  const sorted = useMemo(() => [...view].sort((a, b) => b.hdi - a.hdi), [view]);

  const total = view.length;
  const avgHdi = mean(view.map((r) => r.hdi)) ?? 0;
  const highest = sorted[0];
  const lowest = sorted[sorted.length - 1];

  const counts = clusters.map((c) => ({ ...c, n: view.filter((r) => r.cluster === c.cluster).length }));
  const lowC = counts[0];
  const highC = counts[counts.length - 1];
  const highShare = total ? (highC.n / total) * 100 : 0;
  const allHighShare = (rows.filter((r) => r.cluster === highC.cluster).length / rows.length) * 100;

  const chartData = INDICATORS.map((ind) => {
    const point: Record<string, string | number | null> = { indicator: ind.short };
    for (const c of clusters) {
      point[c.label] = mean(view.filter((r) => r.cluster === c.cluster).map((r) => r[ind.z]));
    }
    return point;
  });

  const ranked = rankMode === "top" ? sorted.slice(0, 5) : sorted.slice(-5).reverse();
  const rankOf = (i: number) => (rankMode === "top" ? i + 1 : total - i);
  const colorByLabel = (label: string) => colorOf(clusters.find((c) => c.label === label)?.cluster ?? 1);

  if (!highest || !lowest) return null;

  return (
    <main className="mx-auto max-w-[1500px] p-3 sm:p-6 lg:p-10">
      <div className="glass-shell flex flex-col gap-5 rounded-[32px] p-4 sm:rounded-[40px] sm:p-8 lg:flex-row lg:items-start">
        {/* Sidebar */}
        <aside
          aria-label="Navigasi utama"
          className="glass shrink-0 rounded-[28px] p-4 sm:p-5 lg:sticky lg:top-8 lg:w-60"
        >
          <div className="flex items-center gap-3 px-1">
            <Logo />
            <p className="font-semibold tracking-tight">IPM Dashboard</p>
          </div>
          <nav aria-label="Bagian halaman" className="mt-4 flex flex-col gap-1 text-[15px]">
            {[
              ["#ringkasan", "Ringkasan"],
              ["#profil", "Profil klaster"],
              ["#peringkat", "Peringkat"],
            ].map(([href, text]) => (
              <a
                key={href}
                href={href}
                className="rounded-xl px-4 py-2.5 text-ink/70 transition-colors hover:bg-white/80 hover:text-ink"
              >
                {text}
              </a>
            ))}
          </nav>
          <p className="glass-soft mt-4 rounded-2xl px-4 py-3 text-sm text-ink/70">
            IPM 2018 · K-Means, {clusters.length} klaster
          </p>
        </aside>

        {/* Konten utama */}
        <div className="min-w-0 flex-1">
          <section id="ringkasan" className="scroll-mt-6">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
              Klaster IPM kabupaten/kota
            </h1>
            <p className="mt-1 max-w-[60ch] text-[15px] text-muted">
              {rows.length} kabupaten/kota dikelompokkan dari empat indikator: harapan hidup, harapan
              dan rata-rata lama sekolah, serta pengeluaran per kapita.
            </p>
          </section>

          <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Kolom kiri */}
          <div className="min-w-0 space-y-5">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <Kpi icon={<Building2 size={22} />} value={nf(total, 0)} label="Kabupaten/kota" />
              <Kpi icon={<Gauge size={22} />} value={nf(avgHdi, 2)} label="Rata-rata IPM" />
              <Kpi
                icon={<TrendingDown size={22} />}
                value={nf(lowC.n, 0)}
                label={`Klaster ${lowC.label.toLowerCase()}`}
                dot={colorOf(lowC.cluster)}
              />
              <Kpi
                icon={<TrendingUp size={22} />}
                value={nf(highC.n, 0)}
                label={`Klaster ${highC.label.toLowerCase()}`}
                dot={colorOf(highC.cluster)}
              />
            </div>

            {/* Profil klaster */}
            <section id="profil" className="glass scroll-mt-6 rounded-[32px] p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">Profil klaster</h2>
                  <p className="mt-1 text-[15px] text-muted">
                    Rata-rata skor-z per indikator. Nol berarti sama dengan rata-rata nasional.
                  </p>
                </div>
                <label className="glass-soft relative inline-flex items-center rounded-full">
                  <MapPin size={17} className="pointer-events-none absolute left-4 text-ink/70" />
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    aria-label="Filter provinsi"
                    className="cursor-pointer appearance-none rounded-full bg-transparent py-2.5 pl-11 pr-10 text-[15px] outline-none"
                  >
                    <option value="all">Semua provinsi</option>
                    {provinces.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} className="pointer-events-none absolute right-4 text-ink/70" />
                </label>
              </div>

              <div className="mt-6 flex flex-wrap gap-x-10 gap-y-5">
                <div className="min-w-0">
                  <p className="text-[15px] text-muted">IPM tertinggi</p>
                  <div className="mt-2 flex items-center gap-3">
                    <Big value={highest.hdi} />
                    <Badge tone="up">{signed(highest.hdi - avgHdi)}</Badge>
                  </div>
                  <p className="mt-1.5 truncate text-sm text-ink/70">
                    {highest.name}, {highest.province}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] text-muted">IPM terendah</p>
                  <div className="mt-2 flex items-center gap-3">
                    <Big value={lowest.hdi} />
                    <Badge tone="down">{signed(lowest.hdi - avgHdi)}</Badge>
                  </div>
                  <p className="mt-1.5 truncate text-sm text-ink/70">
                    {lowest.name}, {lowest.province}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-2">
                {counts.map((c) => (
                  <span key={c.cluster} className="glass-soft inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm">
                    <span className="size-2.5 rounded-full" style={{ background: colorOf(c.cluster) }} />
                    {c.label}
                    <span className="text-muted">{nf(c.n, 0)}</span>
                  </span>
                ))}
              </div>

              <div className="mt-4 h-[300px] w-full sm:h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={6} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="rgba(120,110,150,0.25)" strokeDasharray="3 6" />
                    <XAxis dataKey="indicator" tickLine={false} axisLine={false} tick={{ fill: "#8e8b9c", fontSize: 13 }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#8e8b9c", fontSize: 13 }}
                      tickFormatter={(v: number) => nf(v, 1)}
                    />
                    <ReferenceLine y={0} stroke="rgba(29,27,38,0.35)" />
                    <Tooltip cursor={{ fill: "rgba(255,255,255,0.35)" }} content={<ChartTip />} />
                    {clusters.map((c) => (
                      <Bar
                        key={c.cluster}
                        dataKey={c.label}
                        fill={colorOf(c.cluster)}
                        radius={[10, 10, 10, 10]}
                        maxBarSize={26}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Peringkat */}
            <section id="peringkat" className="glass scroll-mt-6 rounded-[32px] p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold tracking-tight">Peringkat IPM</h2>
                <div className="glass-soft flex rounded-full p-1 text-sm" role="group" aria-label="Urutan peringkat">
                  {(
                    [
                      ["top", "Tertinggi"],
                      ["bottom", "Terendah"],
                    ] as const
                  ).map(([mode, text]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setRankMode(mode)}
                      aria-pressed={rankMode === mode}
                      className={`rounded-full px-4 py-1.5 transition-colors ${
                        rankMode === mode ? "bg-white text-ink shadow-sm" : "text-ink/60 hover:text-ink"
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
              <ol className="mt-3 divide-y divide-white/70">
                {ranked.map((r, i) => (
                  <li
                    key={r.id}
                    className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-3 sm:grid-cols-[36px_minmax(0,1.4fr)_minmax(0,1fr)_auto_64px] sm:gap-x-4"
                  >
                    <span className="grid size-9 place-items-center rounded-full bg-white/70 text-sm font-semibold">
                      {rankOf(i)}
                    </span>
                    <span className="truncate font-medium">{r.name}</span>
                    <span className="order-last col-span-2 col-start-2 truncate text-sm text-muted sm:order-none sm:col-span-1 sm:col-start-auto sm:text-[15px]">
                      {r.province}
                    </span>
                    <span className="hidden items-center gap-2 rounded-full bg-white/60 px-3 py-1 text-sm sm:inline-flex">
                      <span className="size-2 rounded-full" style={{ background: colorByLabel(r.label) }} />
                      {r.label}
                    </span>
                    <span className="text-right font-semibold tabular-nums">{nf(r.hdi, 2)}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {/* Kolom kanan */}
          <aside className="space-y-5">
            <section className="glass rounded-[32px] p-6">
              <h2 className="text-xl font-semibold tracking-tight">Komposisi klaster</h2>
              <p className="mt-1 text-[15px] text-muted">
                {province === "all" ? "Seluruh Indonesia" : province}
              </p>

              <div
                className="mt-5 flex h-12 gap-1 overflow-hidden rounded-full bg-white/70 p-1.5"
                role="img"
                aria-label={counts.map((c) => `${c.label} ${c.n}`).join(", ")}
              >
                {counts.map((c) =>
                  c.n > 0 ? (
                    <div
                      key={c.cluster}
                      className="rounded-full"
                      style={{
                        width: `${(c.n / total) * 100}%`,
                        minWidth: 14,
                        background: `repeating-linear-gradient(135deg, ${colorOf(c.cluster)} 0 6px, ${colorOf(c.cluster)}b3 6px 12px)`,
                      }}
                    />
                  ) : null,
                )}
              </div>

              <ul className="mt-5 space-y-3">
                {counts.map((c) => (
                  <li key={c.cluster} className="flex items-center gap-3 text-[15px]">
                    <span className="size-2.5 rounded-full" style={{ background: colorOf(c.cluster) }} />
                    <span>{c.label}</span>
                    <span className="ml-auto font-semibold tabular-nums">{nf(c.n, 0)}</span>
                    <span className="w-14 text-right text-muted tabular-nums">
                      {total ? nf((c.n / total) * 100, 1) : "0,0"}%
                    </span>
                  </li>
                ))}
              </ul>

              <a
                href="#peringkat"
                className="mt-6 block rounded-full bg-white py-3 text-center text-[15px] font-semibold shadow-sm transition-shadow hover:shadow-md"
              >
                Lihat peringkat
              </a>
            </section>

            <section className="glass rounded-[32px] p-6">
              <h2 className="text-xl font-semibold tracking-tight">Klaster {highC.label.toLowerCase()}</h2>
              <p className="mt-1 text-[15px] text-muted">Porsi kabupaten/kota di klaster tertinggi</p>

              <div className="relative mx-auto mt-4 max-w-[300px]">
                <Gauge90 pct={highShare} color={colorOf(highC.cluster)} />
                <div className="absolute inset-x-0 top-[46%] text-center">
                  <p className="text-[40px] font-semibold leading-none tracking-tight">{nf(highShare, 1)}%</p>
                  <p className="mt-1.5 text-sm text-muted">
                    {province === "all"
                      ? `${nf(highC.n, 0)} dari ${nf(total, 0)}`
                      : `${signed(highShare - allHighShare)} poin vs nasional`}
                  </p>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-4 text-center">
                <div>
                  <p className="text-sm text-muted">Klaster {lowC.label.toLowerCase()}</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{nf(lowC.n, 0)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted">Klaster {highC.label.toLowerCase()}</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{nf(highC.n, 0)}</p>
                </div>
              </div>
            </section>
          </aside>
        </div>

          <footer className="mt-8 text-sm text-muted">
            Data dummy mengikuti struktur Muttaqin &amp; Zulkarnain (2020). Klaster diurutkan dari skor-z
            rata-rata terendah ke tertinggi.
          </footer>
        </div>
      </div>
    </main>
  );
}
