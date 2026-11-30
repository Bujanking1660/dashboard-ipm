export type Row = {
  id: number;
  province: string;
  name: string;
  hdi: number;
  life: number;
  eys: number;
  mys: number;
  spend: number;
  cluster: number;
  label: string;
  distance: number;
  z_life: number;
  z_eys: number;
  z_mys: number;
  z_spend: number;
};

export type Center = {
  cluster: number;
  label: string;
  size: number;
  z_life: number;
  z_eys: number;
  z_mys: number;
  z_spend: number;
  avg_life: number;
  avg_eys: number;
  avg_mys: number;
  avg_spend: number;
};
