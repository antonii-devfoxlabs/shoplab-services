// The catalogue's GraphQL door (SV-12): one address, POST /graphql. It
// answers as GraphQL servers have long done for JSON: 200 for every
// request it can read, with what went wrong in `errors`, and 400 only
// for a body that is not a GraphQL request at all. The first edition of
// the GraphQL over HTTP specification (September 2026) asks for 422 and
// 294 in some of these cases instead (lesson 2.9.10).

import { readFileSync } from "node:fs";
import { buildSchema, graphql, GraphQLError } from "graphql";
import { error, json, type Reply } from "../../../packages/http/src/http.ts";
import { findProducts, readProductQuery } from "./catalogue.ts";
import { categories, type Product } from "./products.ts";

const schema = buildSchema(
  readFileSync(new URL("./catalogue.graphql", import.meta.url), "utf8"),
);

const sortNames: Record<string, string> = {
  NAME_ASC: "name-asc",
  PRICE_ASC: "price-asc",
  PRICE_DESC: "price-desc",
};

type ProductArguments = {
  search?: string | null;
  category?: string | null;
  sort?: string | null;
  page?: number | null;
  limit?: number | null;
};

// The arguments become the query string GET /api/v1/products reads, so
// both doors keep one set of rules and one set of messages
function asParameters(args: ProductArguments): URLSearchParams {
  const parameters = new URLSearchParams();
  if (args.search != null) parameters.set("search", args.search);
  if (args.category != null) parameters.set("category", args.category);
  if (args.sort != null) parameters.set("sort", sortNames[args.sort]);
  if (args.page != null) parameters.set("page", String(args.page));
  if (args.limit != null) parameters.set("limit", String(args.limit));
  return parameters;
}

function productFields(product: Product) {
  return {
    id: String(product.id),
    slug: product.slug,
    name: product.name,
    description: product.description,
    category: product.category,
    price: product.priceCents / 100,
    currency: "EUR",
    inStock: product.inStock,
    imageUrl: product.imageUrl,
  };
}

function resolvers(products: Product[]) {
  return {
    product: ({ id }: { id: string }) => {
      const product = products.find((known) => String(known.id) === id);
      return product === undefined ? null : productFields(product);
    },
    products: (args: ProductArguments) => {
      const query = readProductQuery(asParameters(args));
      if ("problem" in query) {
        throw new GraphQLError(query.problem);
      }
      const page = findProducts(products, query);
      return { ...page, products: page.products.map(productFields) };
    },
    categories: () => categories,
  };
}

type GraphqlRequest = {
  query: string;
  variables?: Record<string, unknown>;
  operationName?: string;
};

function isGraphqlRequest(body: unknown): body is GraphqlRequest {
  return (
    typeof body === "object" &&
    body !== null &&
    typeof (body as { query?: unknown }).query === "string"
  );
}

export async function answerGraphql(
  body: unknown,
  products: Product[],
): Promise<Reply> {
  if (!isGraphqlRequest(body)) {
    return error(
      400,
      "invalid_request",
      'Send a JSON body with the query in "query"',
    );
  }
  const result = await graphql({
    schema,
    source: body.query,
    rootValue: resolvers(products),
    variableValues: body.variables,
    operationName: body.operationName,
  });
  return json(200, result);
}
