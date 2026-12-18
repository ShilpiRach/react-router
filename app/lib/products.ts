export type Product = { slug: string; name: string; description: string; price: string };

export const products: Product[] = [
  { slug: "widget-1", name: "Widget 1", description: "A server-rendered sample product.", price: "$12.00" },
  { slug: "gadget-2", name: "Gadget 2", description: "Another product loaded by a route loader.", price: "$24.00" },
];

export function findProduct(slug: string | undefined): Product | undefined {
  return products.find((product) => product.slug === slug);
}
