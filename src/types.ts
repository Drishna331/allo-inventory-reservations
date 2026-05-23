export type Product = {
  id: string;
  sku: string;
  name: string;
  description: string;
  warehouses: WarehouseStock[];
};

export type WarehouseStock = {
  id: string;
  code: string;
  name: string;
  city: string;
  totalUnits: number;
  reservedUnits: number;
  availableUnits: number;
};

export type Reservation = {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  status: "pending" | "confirmed" | "released";
  expiresAt: string;
  productName: string;
  productSku: string;
  warehouseName: string;
  warehouseCode: string;
};
