-- Jalankan di Supabase: SQL Editor > New query > paste > Run

create table if not exists regencies (
  id        integer generated always as identity primary key,
  province  text not null,
  name      text not null,
  unique (province, name)
);

create table if not exists hdi_indicators (
  regency_id integer not null references regencies(id) on delete cascade,
  year       integer not null,
  hdi        numeric(5,2),   -- IPM
  life       numeric(5,2),   -- Angka Harapan Hidup (AHH)
  eys        numeric(5,2),   -- Harapan Lama Sekolah (HLS)
  mys        numeric(5,2),   -- Rata-rata Lama Sekolah (RLS)
  spend      integer,        -- Pengeluaran per kapita
  primary key (regency_id, year)
);

create table if not exists cluster_runs (
  id         bigint generated always as identity primary key,
  year       integer not null,
  k          integer not null,
  method     text not null default 'kmeans',
  created_at timestamptz not null default now()
);

create table if not exists cluster_results (
  run_id     bigint  not null references cluster_runs(id) on delete cascade,
  regency_id integer not null references regencies(id) on delete cascade,
  cluster    smallint not null,          -- 1 = terendah ... k = tertinggi
  label      text not null,
  distance   numeric(8,5),               -- jarak Euclidean ke pusat klaster (ruang skor-z)
  z_life     numeric(8,5),
  z_eys      numeric(8,5),
  z_mys      numeric(8,5),
  z_spend    numeric(8,5),
  primary key (run_id, regency_id)
);

create table if not exists cluster_centers (
  run_id     bigint   not null references cluster_runs(id) on delete cascade,
  cluster    smallint not null,
  label      text not null,
  size       integer not null,
  z_life     numeric(8,5), z_eys numeric(8,5), z_mys numeric(8,5), z_spend numeric(8,5),
  avg_life   numeric(8,2), avg_eys numeric(8,2), avg_mys numeric(8,2), avg_spend numeric(10,0),
  primary key (run_id, cluster)
);

-- View: hasil klaster dari run terbaru (dibaca dashboard)
create or replace view v_regency_cluster with (security_invoker = true) as
with latest as (select id, year from cluster_runs order by id desc limit 1)
select r.id, r.province, r.name,
       i.hdi, i.life, i.eys, i.mys, i.spend,
       c.cluster, c.label, c.distance,
       c.z_life, c.z_eys, c.z_mys, c.z_spend
from latest l
join cluster_results c on c.run_id = l.id
join regencies r       on r.id = c.regency_id
join hdi_indicators i  on i.regency_id = r.id and i.year = l.year;

create or replace view v_cluster_centers with (security_invoker = true) as
with latest as (select id from cluster_runs order by id desc limit 1)
select c.cluster, c.label, c.size,
       c.z_life, c.z_eys, c.z_mys, c.z_spend,
       c.avg_life, c.avg_eys, c.avg_mys, c.avg_spend
from latest l join cluster_centers c on c.run_id = l.id;

-- Keamanan: dashboard hanya boleh membaca (anon). Penulisan lewat service role (script Python).
alter table regencies       enable row level security;
alter table hdi_indicators  enable row level security;
alter table cluster_runs    enable row level security;
alter table cluster_results enable row level security;
alter table cluster_centers enable row level security;

create policy "read regencies"       on regencies       for select to anon using (true);
create policy "read hdi_indicators"  on hdi_indicators  for select to anon using (true);
create policy "read cluster_runs"    on cluster_runs    for select to anon using (true);
create policy "read cluster_results" on cluster_results for select to anon using (true);
create policy "read cluster_centers" on cluster_centers for select to anon using (true);

grant select on v_regency_cluster, v_cluster_centers to anon;
