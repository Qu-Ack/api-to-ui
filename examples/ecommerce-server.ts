/**
 * Minimal in-memory e-commerce API server.
 * Implements every operationId declared in examples/ecommerce.yaml.
 *
 * Usage:
 *   npx tsx examples/ecommerce-server.ts
 *   # → http://localhost:4000
 */

import express, { type Request, type Response } from "express";

const app = express();
app.use(express.json());

// ── Types ────────────────────────────────────────────────────────────────────

type OrderStatus = "pending" | "processing" | "shipped" | "delivered" | "cancelled";

interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  inStock: boolean;
  createdAt: string;
}

interface Customer {
  id: string;
  name: string;
  email: string;
  city: string;
  totalOrders: number;
  totalSpent: number;
}

interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

interface Order {
  id: string;
  customerId: string;
  customerName: string;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  createdAt: string;
}

// ── Seed data ────────────────────────────────────────────────────────────────

const products: Product[] = [
  { id: "p1", name: "Wireless Headphones", category: "Electronics", price: 89.99, stock: 42, inStock: true,  createdAt: "2024-01-10T08:00:00Z" },
  { id: "p2", name: "Running Shoes",       category: "Footwear",    price: 64.99, stock: 28, inStock: true,  createdAt: "2024-01-15T09:00:00Z" },
  { id: "p3", name: "Yoga Mat",            category: "Sports",      price: 34.99, stock: 60, inStock: true,  createdAt: "2024-02-01T10:00:00Z" },
  { id: "p4", name: "Coffee Maker",        category: "Kitchen",     price: 119.00, stock: 15, inStock: true, createdAt: "2024-02-10T11:00:00Z" },
  { id: "p5", name: "Desk Lamp",           category: "Electronics", price: 29.99, stock: 0,  inStock: false, createdAt: "2024-02-14T12:00:00Z" },
  { id: "p6", name: "Backpack",            category: "Accessories", price: 49.99, stock: 35, inStock: true,  createdAt: "2024-03-01T08:00:00Z" },
  { id: "p7", name: "Water Bottle",        category: "Sports",      price: 19.99, stock: 80, inStock: true,  createdAt: "2024-03-05T09:00:00Z" },
  { id: "p8", name: "Bluetooth Speaker",   category: "Electronics", price: 59.99, stock: 22, inStock: true,  createdAt: "2024-03-12T10:00:00Z" },
];

const customers: Customer[] = [
  { id: "c1", name: "Alice Martin",  email: "alice@example.com", city: "New York",    totalOrders: 4, totalSpent: 374.95 },
  { id: "c2", name: "Bob Chen",      email: "bob@example.com",   city: "San Francisco", totalOrders: 2, totalSpent: 149.98 },
  { id: "c3", name: "Carol White",   email: "carol@example.com", city: "Chicago",     totalOrders: 5, totalSpent: 520.45 },
  { id: "c4", name: "David Kim",     email: "david@example.com", city: "Austin",      totalOrders: 1, totalSpent: 89.99 },
  { id: "c5", name: "Emma Torres",   email: "emma@example.com",  city: "Seattle",     totalOrders: 3, totalSpent: 284.97 },
];

const orders: Order[] = [
  {
    id: "o1", customerId: "c1", customerName: "Alice Martin", status: "delivered",
    items: [{ productId: "p1", productName: "Wireless Headphones", quantity: 1, unitPrice: 89.99 },
            { productId: "p3", productName: "Yoga Mat", quantity: 2, unitPrice: 34.99 }],
    total: 159.97, createdAt: "2024-03-01T10:00:00Z",
  },
  {
    id: "o2", customerId: "c2", customerName: "Bob Chen", status: "shipped",
    items: [{ productId: "p2", productName: "Running Shoes", quantity: 1, unitPrice: 64.99 },
            { productId: "p7", productName: "Water Bottle",  quantity: 2, unitPrice: 19.99 }],
    total: 104.97, createdAt: "2024-03-05T11:00:00Z",
  },
  {
    id: "o3", customerId: "c3", customerName: "Carol White", status: "processing",
    items: [{ productId: "p4", productName: "Coffee Maker", quantity: 1, unitPrice: 119.00 }],
    total: 119.00, createdAt: "2024-03-10T09:00:00Z",
  },
  {
    id: "o4", customerId: "c1", customerName: "Alice Martin", status: "pending",
    items: [{ productId: "p8", productName: "Bluetooth Speaker", quantity: 1, unitPrice: 59.99 }],
    total: 59.99, createdAt: "2024-03-14T14:00:00Z",
  },
  {
    id: "o5", customerId: "c4", customerName: "David Kim", status: "delivered",
    items: [{ productId: "p1", productName: "Wireless Headphones", quantity: 1, unitPrice: 89.99 }],
    total: 89.99, createdAt: "2024-03-15T08:00:00Z",
  },
  {
    id: "o6", customerId: "c5", customerName: "Emma Torres", status: "cancelled",
    items: [{ productId: "p6", productName: "Backpack", quantity: 1, unitPrice: 49.99 },
            { productId: "p3", productName: "Yoga Mat",  quantity: 1, unitPrice: 34.99 }],
    total: 84.98, createdAt: "2024-03-16T15:00:00Z",
  },
  {
    id: "o7", customerId: "c3", customerName: "Carol White", status: "delivered",
    items: [{ productId: "p2", productName: "Running Shoes", quantity: 2, unitPrice: 64.99 },
            { productId: "p7", productName: "Water Bottle",  quantity: 1, unitPrice: 19.99 }],
    total: 149.97, createdAt: "2024-03-18T10:00:00Z",
  },
  {
    id: "o8", customerId: "c5", customerName: "Emma Torres", status: "shipped",
    items: [{ productId: "p8", productName: "Bluetooth Speaker", quantity: 2, unitPrice: 59.99 }],
    total: 119.98, createdAt: "2024-03-20T13:00:00Z",
  },
];

// ── ID generator ──────────────────────────────────────────────────────────────

let nextId = 100;
const genId = (prefix: string) => `${prefix}${nextId++}`;

// ── Products ──────────────────────────────────────────────────────────────────

app.get("/products", (req: Request, res: Response) => {
  let result = [...products];
  if (req.query.category) {
    result = result.filter((p) => p.category === req.query.category);
  }
  if (req.query.inStock !== undefined) {
    const flag = req.query.inStock === "true";
    result = result.filter((p) => p.inStock === flag);
  }
  res.json(result);
});

app.get("/products/:id", (req: Request, res: Response) => {
  const product = products.find((p) => p.id === req.params.id);
  if (!product) { res.status(404).json({ error: "Not found" }); return; }
  res.json(product);
});

app.post("/products", (req: Request, res: Response) => {
  const { name, category, price, stock } = req.body as Partial<Product>;
  if (!name || !category || price === undefined || stock === undefined) {
    res.status(400).json({ error: "name, category, price and stock are required" });
    return;
  }
  const product: Product = {
    id: genId("p"),
    name, category,
    price: Number(price),
    stock: Number(stock),
    inStock: Number(stock) > 0,
    createdAt: new Date().toISOString(),
  };
  products.push(product);
  res.status(201).json(product);
});

app.put("/products/:id", (req: Request, res: Response) => {
  const idx = products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) { res.status(404).json({ error: "Not found" }); return; }
  const { name, category, price, stock } = req.body as Partial<Product>;
  const updated: Product = {
    ...products[idx],
    ...(name !== undefined && { name }),
    ...(category !== undefined && { category }),
    ...(price !== undefined && { price: Number(price) }),
    ...(stock !== undefined && { stock: Number(stock), inStock: Number(stock) > 0 }),
  };
  products[idx] = updated;
  res.json(updated);
});

app.delete("/products/:id", (req: Request, res: Response) => {
  const idx = products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) { res.status(404).json({ error: "Not found" }); return; }
  products.splice(idx, 1);
  res.json({ message: `Product ${req.params.id} deleted` });
});

// ── Customers ─────────────────────────────────────────────────────────────────

app.get("/customers", (_req: Request, res: Response) => {
  res.json(customers);
});

app.get("/customers/:id", (req: Request, res: Response) => {
  const customer = customers.find((c) => c.id === req.params.id);
  if (!customer) { res.status(404).json({ error: "Not found" }); return; }
  res.json(customer);
});

app.post("/customers", (req: Request, res: Response) => {
  const { name, email, city } = req.body as Partial<Customer>;
  if (!name || !email || !city) {
    res.status(400).json({ error: "name, email and city are required" });
    return;
  }
  const customer: Customer = { id: genId("c"), name, email, city, totalOrders: 0, totalSpent: 0 };
  customers.push(customer);
  res.status(201).json(customer);
});

// ── Orders ────────────────────────────────────────────────────────────────────

app.get("/orders", (req: Request, res: Response) => {
  let result = [...orders];
  if (req.query.status) {
    result = result.filter((o) => o.status === req.query.status);
  }
  if (req.query.customerId) {
    result = result.filter((o) => o.customerId === req.query.customerId);
  }
  res.json(result);
});

app.get("/orders/:id", (req: Request, res: Response) => {
  const order = orders.find((o) => o.id === req.params.id);
  if (!order) { res.status(404).json({ error: "Not found" }); return; }
  res.json(order);
});

app.post("/orders", (req: Request, res: Response) => {
  const { customerId, items } = req.body as { customerId?: string; items?: Array<{ productId: string; quantity: number }> };
  if (!customerId || !items?.length) {
    res.status(400).json({ error: "customerId and items are required" });
    return;
  }
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }

  const orderItems: OrderItem[] = [];
  let total = 0;
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) { res.status(404).json({ error: `Product ${item.productId} not found` }); return; }
    const lineTotal = product.price * item.quantity;
    orderItems.push({ productId: product.id, productName: product.name, quantity: item.quantity, unitPrice: product.price });
    total += lineTotal;
  }

  const order: Order = {
    id: genId("o"),
    customerId,
    customerName: customer.name,
    status: "pending",
    items: orderItems,
    total: Math.round(total * 100) / 100,
    createdAt: new Date().toISOString(),
  };
  orders.push(order);

  // Update customer aggregates
  customer.totalOrders += 1;
  customer.totalSpent = Math.round((customer.totalSpent + total) * 100) / 100;

  res.status(201).json(order);
});

app.patch("/orders/:id", (req: Request, res: Response) => {
  const idx = orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) { res.status(404).json({ error: "Not found" }); return; }
  const { status } = req.body as { status?: OrderStatus };
  if (!status) { res.status(400).json({ error: "status is required" }); return; }
  orders[idx] = { ...orders[idx], status };
  res.json(orders[idx]);
});

// ── Analytics ─────────────────────────────────────────────────────────────────

app.get("/analytics", (_req: Request, res: Response) => {
  const deliveredOrders = orders.filter((o) => o.status === "delivered");

  // Total revenue from delivered orders
  const totalRevenue = Math.round(
    deliveredOrders.reduce((sum, o) => sum + o.total, 0) * 100
  ) / 100;

  // Revenue by category (from delivered orders)
  const categoryRevMap: Record<string, number> = {};
  for (const order of deliveredOrders) {
    for (const item of order.items) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) continue;
      categoryRevMap[product.category] = (categoryRevMap[product.category] ?? 0) + item.unitPrice * item.quantity;
    }
  }
  const revenueByCategory = Object.entries(categoryRevMap)
    .map(([category, revenue]) => ({ category, revenue: Math.round(revenue * 100) / 100 }))
    .sort((a, b) => b.revenue - a.revenue);

  // Orders by status
  const statusMap: Record<string, number> = {};
  for (const order of orders) {
    statusMap[order.status] = (statusMap[order.status] ?? 0) + 1;
  }
  const ordersByStatus = Object.entries(statusMap)
    .map(([status, count]) => ({ status, count }));

  // Top 5 products by units sold (across all orders)
  const unitsSoldMap: Record<string, { productName: string; unitsSold: number; revenue: number }> = {};
  for (const order of orders) {
    for (const item of order.items) {
      if (!unitsSoldMap[item.productId]) {
        unitsSoldMap[item.productId] = { productName: item.productName, unitsSold: 0, revenue: 0 };
      }
      unitsSoldMap[item.productId].unitsSold += item.quantity;
      unitsSoldMap[item.productId].revenue += item.unitPrice * item.quantity;
    }
  }
  const topProducts = Object.values(unitsSoldMap)
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 5)
    .map((p) => ({ ...p, revenue: Math.round(p.revenue * 100) / 100 }));

  res.json({
    totalRevenue,
    totalOrders: orders.length,
    totalCustomers: customers.length,
    totalProducts: products.length,
    revenueByCategory,
    ordersByStatus,
    topProducts,
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = 4000;
app.listen(PORT, () => {
  console.log(`E-commerce API running at http://localhost:${PORT}`);
  console.log(`Endpoints: products, customers, orders, analytics`);
});
