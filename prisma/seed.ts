import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const products = [
  {
    sku: "BAG-CANVAS-OLV",
    name: "Canvas Market Tote",
    description: "Heavy canvas tote with reinforced straps."
  },
  {
    sku: "MUG-STONE-BLK",
    name: "Stoneware Mug",
    description: "Matte black 12oz mug for daily rituals."
  },
  {
    sku: "TEE-CORE-WHT",
    name: "Core Cotton Tee",
    description: "Soft mid-weight cotton tee in white."
  }
];

const warehouses = [
  { code: "BLR", name: "Bengaluru Fulfillment", city: "Bengaluru" },
  { code: "DEL", name: "Delhi NCR Fulfillment", city: "Gurugram" },
  { code: "BOM", name: "Mumbai Fulfillment", city: "Bhiwandi" }
];

async function main() {
  await prisma.reservation.deleteMany();
  await prisma.idempotencyKey.deleteMany();
  await prisma.stockLevel.deleteMany();
  await prisma.product.deleteMany();
  await prisma.warehouse.deleteMany();

  const createdProducts = await Promise.all(
    products.map((product) => prisma.product.create({ data: product }))
  );
  const createdWarehouses = await Promise.all(
    warehouses.map((warehouse) => prisma.warehouse.create({ data: warehouse }))
  );

  const quantities = [
    [5, 2, 8],
    [3, 7, 1],
    [12, 4, 6]
  ];

  for (const [productIndex, product] of createdProducts.entries()) {
    for (const [warehouseIndex, warehouse] of createdWarehouses.entries()) {
      await prisma.stockLevel.create({
        data: {
          productId: product.id,
          warehouseId: warehouse.id,
          totalUnits: quantities[productIndex][warehouseIndex],
          reservedUnits: 0
        }
      });
    }
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
