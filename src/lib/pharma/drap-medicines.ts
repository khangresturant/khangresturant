// Flame 9 / cafe Docker: empty registry. Full DRAP JSON is optional (pharmacy / local dev).
import emptyRegistry from "./drap-master-medicines.empty.json";

export interface MasterMedicineItem {
  name: string;
  formula: string;
  pack_size: number;
  purchase_price: number;
  sale_price: number;
  type: string;
  manufacturer: string;
  reg_number?: string;
  category?: string;
  effective_date?: string;
}

export const DRAP_MASTER_MEDICINES: MasterMedicineItem[] =
  emptyRegistry as MasterMedicineItem[];