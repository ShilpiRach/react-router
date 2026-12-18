import { data, isRouteErrorResponse, Link } from "react-router";

import type { Route } from "./+types/product";
import { findProduct } from "../lib/products";

export async function loader({ params }: Route.LoaderArgs) {
  const product = findProduct(params.slug);
  if (!product) {
    throw data({ slug: params.slug }, { status: 404 });
  }
  return { product };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData ? loaderData.product.name : "Product not found" }];
}

export default function Product({ loaderData }: Route.ComponentProps) {
  const { product } = loaderData;
  return (
    <section>
      <h1>{product.name}</h1>
      <p>{product.description}</p>
      <p>Price: {product.price}</p>
      <Link to="/">Back home</Link>
    </section>
  );
}

export function ErrorBoundary({ error, params }: Route.ErrorBoundaryProps) {
  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <section>
        <h1>Product not found</h1>
        <p>
          No product matches <code>{params.slug}</code>. This is the product route&apos;s ErrorBoundary.
        </p>
      </section>
    );
  }
  return (
    <section>
      <h1>Product error</h1>
    </section>
  );
}
