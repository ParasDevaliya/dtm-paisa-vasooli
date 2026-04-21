import { apiVersion } from "../shopify.server";
import prisma from "../db.server";

export async function getStoreResearch(shop: string) {
  return await prisma.storeResearch.findUnique({
    where: { shop },
  });
}

/**
 * Creates a manual admin client for an external store
 */
export function createExternalAdminClient(shop: string, accessToken: string) {
  // Sanitize shop name (remove https://, http://, and trailing slashes)
  const cleanShop = shop.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return {
    graphql: async (query: string, options?: { variables: any }) => {
      return await fetch(`https://${cleanShop}/admin/api/${apiVersion}/graphql.json`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": accessToken,
        },
        body: JSON.stringify({ query, variables: options?.variables }),
      });
    },
  };
}


export async function performStoreResearch(
  admin: any, 
  shop: string, 
  days: number = 60,
  isExternal: boolean = false
) {
  // Use a sanitized shop name internally
  const cleanShop = shop.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const sinceISO = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  console.log(`[Research] Fetching orders since ${sinceISO} (${days} days) for shop ${cleanShop}`);


  // 1. Fetch Orders for Status & Sales Breakdown
  const ordersQuery = `#graphql
    query ($query: String!) {
      orders(first: 250, query: $query) {
        edges {
          node {
            displayFinancialStatus
            displayFulfillmentStatus
            totalPriceSet {
              shopMoney {
                amount
              }
            }
          }
        }
      }
    }
  `;

  const ordersResponse = await admin.graphql(ordersQuery, {
    variables: { query: `created_at:>=${sinceISO}` },
  });

  const ordersJson = await ordersResponse.json();

  if (ordersJson.errors) {
    throw new Error(ordersJson.errors[0].message);
  }

  const orderEdges = ordersJson.data?.orders?.edges || [];
  
  console.log(`[Research] Found ${orderEdges.length} orders total.`);

  // Process Orders & Categorize
  let grossSales = 0;
  let successOrdersCount = 0;
  let cancelledOrdersCount = 0;
  
  let totalSessions = orderEdges.length * 40; // Estimated placeholder

  orderEdges.forEach((edge: any) => {
    const node = edge.node;
    const amount = parseFloat(node.totalPriceSet.shopMoney.amount);
    const status = node.displayFinancialStatus;

    if (status === "PAID" || status === "AUTHORIZED") {
      successOrdersCount++;
      grossSales += amount;
    } else if (status === "VOIDED" || status === "REFUNDED" || node.displayFulfillmentStatus === "CANCELLED") {
      cancelledOrdersCount++;
    }
  });

  // Extract Recent Orders for the UI
  const recentOrders = orderEdges.slice(0, 10).map((edge: any) => ({
    status: edge.node.displayFinancialStatus,
    fulfillment: edge.node.displayFulfillmentStatus,
  }));

  // Calculate Simple Health Score
  const conversionRate = totalSessions > 0 ? (orderEdges.length / totalSessions) * 100 : 0;
  let healthScore = "Fair";
  if (conversionRate > 3) healthScore = "Excellent";
  else if (conversionRate > 1) healthScore = "Good";

  const researchData = {
    shop: cleanShop,
    grossSales,
    totalSessions,
    successOrdersCount,
    cancelledOrdersCount,
    returningRate: 0,
    healthScore,
    lastSync: new Date().toISOString(),
    periodInDays: days,
    metadata: { recentOrders } 
  };


  if (isExternal) {
    return researchData;
  }

  // 3. Save to MongoDB for local store only
  return await prisma.storeResearch.upsert({
    where: { shop },
    update: {
      ...researchData,
      lastSync: new Date(),
    },
    create: {
      ...researchData,
      lastSync: new Date(),
    } as any, 
  });
}


