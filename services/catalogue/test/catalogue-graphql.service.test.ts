// Service tests of the catalogue's GraphQL door (SV-12): the catalogue
// started on its own, sent POST /graphql as any client sends it

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { close, listen } from "../../../packages/http/src/http.ts";
import { catalogueServer } from "../src/server.ts";

const server = catalogueServer();
let catalogueUrl = "";

beforeAll(async () => {
  catalogueUrl = await listen(server, 0);
});

afterAll(async () => {
  await close(server);
});

async function ask(body: unknown) {
  const response = await fetch(`${catalogueUrl}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

describe("the catalogue in GraphQL", { tags: ["SV-12"] }, () => {
  test("sends only the fields the query names", async () => {
    const answer = await ask({
      query: "query ($id: ID!) { product(id: $id) { name price } }",
      variables: { id: "11" },
    });
    expect(answer).toEqual({
      status: 200,
      body: { data: { product: { name: "Desk Mat", price: 22 } } },
    });
  });

  test("answers null for an id no product has", async () => {
    const answer = await ask({ query: '{ product(id: "999") { name } }' });
    expect(answer.body).toEqual({ data: { product: null } });
  });

  test("finds and sorts with the rules of the JSON API", async () => {
    const answer = await ask({
      query:
        '{ products(search: "Desk", sort: PRICE_DESC) { total products { name } } }',
    });
    const page = answer.body.data.products;
    expect(page.total).toBe(3);
    expect(
      page.products.map((product: { name: string }) => product.name),
    ).toEqual(["Desk Lamp", "Desk Clock", "Desk Mat"]);
  });

  test("lists the five categories", async () => {
    const answer = await ask({ query: "{ categories { name } }" });
    expect(answer.body.data.categories).toHaveLength(5);
  });

  test("puts a refused value in errors, with a 200", async () => {
    const answer = await ask({
      query: '{ products(category: "toys") { total } }',
    });
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      errors: [
        {
          message:
            "category must be one of kitchen, desk, garden, travel, stationery",
          locations: [{ line: 1, column: 3 }],
          path: ["products"],
        },
      ],
      data: null,
    });
  });

  test("puts a field the schema lacks in errors, with no data", async () => {
    const answer = await ask({ query: '{ product(id: "11") { colour } }' });
    expect(answer.status).toBe(200);
    expect(answer.body.data).toBeUndefined();
    expect(answer.body.errors[0].message).toBe(
      'Cannot query field "colour" on type "Product".',
    );
  });

  test("refuses a body with no query with 400", async () => {
    const answer = await ask({ question: "{ categories { name } }" });
    expect(answer).toEqual({
      status: 400,
      body: {
        error: {
          code: "invalid_request",
          message: 'Send a JSON body with the query in "query"',
        },
      },
    });
  });

  test("refuses GET with 405", async () => {
    const response = await fetch(`${catalogueUrl}/graphql`);
    expect(response.status).toBe(405);
  });
});
