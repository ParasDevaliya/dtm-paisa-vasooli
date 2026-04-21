import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useLoaderData, useFetcher } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";
import {
  getStoreResearch,
  performStoreResearch,
  createExternalAdminClient,
} from "../models/research.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const research = await getStoreResearch(session.shop);

  return { research };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "check-health") {
    const days = parseInt(formData.get("days") as string) || 90;
    const research = await performStoreResearch(admin, session.shop, days);
    return { research };
  }

  if (intent === "check-external-health") {
    const shop = formData.get("shop") as string;
    const accessToken = formData.get("accessToken") as string;
    const days = parseInt(formData.get("days") as string) || 60;

    if (!shop || !accessToken) {
      return { error: "Shop URL and Access Token are required" };
    }

    try {
      const externalClient = createExternalAdminClient(shop, accessToken);
      const externalResearch = await performStoreResearch(
        externalClient,
        shop,
        days,
        true, // isExternal = true (temp mode)
      );
      return { externalResearch };
    } catch (error: any) {
      return { error: error.message };
    }
  }

  return null;
};

interface ResearchData {
  grossSales: number;
  totalSessions: number;
  successOrdersCount: number;
  cancelledOrdersCount: number;
  healthScore: string;
  lastSync: string | Date;
  shop?: string;
  metadata?: any;
}

export default function Index() {
  const { research } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<any>();
  const externalFetcher = useFetcher<any>();

  const isLoading =
    ["loading", "submitting"].includes(fetcher.state) &&
    fetcher.formData?.get("intent") === "check-health";

  const isExternalLoading =
    ["loading", "submitting"].includes(externalFetcher.state) &&
    externalFetcher.formData?.get("intent") === "check-external-health";

  const checkHealth = (days = 90) => {
    fetcher.submit(
      { intent: "check-health", days: days.toString() },
      { method: "POST" },
    );
  };

  const currentResearch = (fetcher.data?.research ||
    research) as ResearchData | null;
  const externalResearch = externalFetcher.data
    ?.externalResearch as ResearchData | null;

  return (
    <s-page id="main-analytics-page" heading="Store Performance & Intelligence">
      {/* SEO & Meta Tags */}
      <head>
        <title>Paisa Vasooli | Store Health & Intelligence</title>
        <meta
          name="description"
          content="Audit your store performance, analyze order integrity, and perform external shop checks."
        />
      </head>

      <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
        <s-stack direction="block" gap="extra-loose">
          {/* Local Store Health Card */}
          <s-box
            id="local-audit-card"
            padding="large"
            background="surface"
            borderRadius="base"
            borderWidth="base"
          >
            <s-stack direction="block" gap="loose">
              {!currentResearch ? (
                <s-stack direction="block" gap="base" align="center">
                  <s-heading variant="headingLg">
                    <h1>Welcome to Paisa Vasooli Analytics! 🚀</h1>
                  </s-heading>
                  <s-paragraph tone="subdued">
                    Start by auditing your own store's performance. We'll
                    analyze the last 60 days of activity.
                  </s-paragraph>
                  <s-button
                    id="btn-analyze-my-store"
                    variant="primary"
                    size="large"
                    onClick={() => checkHealth(60)}
                    {...(isLoading ? { loading: true } : {})}
                  >
                    Analyze My Store Now
                  </s-button>
                </s-stack>
              ) : (
                <s-stack direction="block" gap="loose">
                  <s-heading id="health-summary-title" variant="headingMd">
                    My Store Health Summary
                  </s-heading>
                  <ResearchResults research={currentResearch} />
                  <s-divider />
                  <s-stack direction="inline" gap="base" align="center">
                    <s-button
                      id="btn-refresh-sync"
                      onClick={() => checkHealth(60)}
                      {...(isLoading ? { loading: true } : {})}
                    >
                      Refresh Sync
                    </s-button>
                    <s-text tone="subdued" fontSize="sm">
                      Last updated:{" "}
                      {new Date(currentResearch.lastSync).toLocaleString()}
                    </s-text>
                  </s-stack>
                </s-stack>
              )}
            </s-stack>
          </s-box>

          {/* External Audit Section */}
          <s-box
            id="external-audit-card"
            padding="large"
            background="surface"
            borderRadius="base"
            borderWidth="base"
          >
            <s-stack direction="block" gap="loose">
              <s-heading variant="headingMd">
                External Store Audit (On-Demand)
              </s-heading>
              <s-paragraph tone="subdued">
                Audit another Shopify store by providing its domain and API
                token. Results are displayed temporarily and not saved.
              </s-paragraph>

              <externalFetcher.Form method="POST" id="form-external-audit">
                <input
                  type="hidden"
                  name="intent"
                  value="check-external-health"
                />
                <s-stack direction="block" gap="base">
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "50px",
                      padding: "10px",
                    }}
                  >
                    <s-stack direction="block" gap="extra-tight">
                      <s-text fontWeight="bold" fontSize="sm">
                        Store Domain
                      </s-text>
                      <input
                        id="input-external-shop"
                        name="shop"
                        style={{
                          width: "100%",
                          padding: "12px",
                          borderRadius: "8px",
                          border: "1px solid var(--s-color-border-subdued)",
                          backgroundColor: "var(--s-color-background-surface)",
                          fontSize: "14px",
                        }}
                        placeholder="example.myshopify.com"
                        required
                      />
                    </s-stack>
                    <s-stack direction="block" gap="extra-tight">
                      <s-text fontWeight="bold" fontSize="sm">
                        Admin Access Token
                      </s-text>
                      <input
                        id="input-external-token"
                        name="accessToken"
                        type="password"
                        style={{
                          width: "100%",
                          padding: "12px",
                          borderRadius: "8px",
                          border: "1px solid var(--s-color-border-subdued)",
                          backgroundColor: "var(--s-color-background-surface)",
                          fontSize: "14px",
                        }}
                        placeholder="shpat_..."
                        required
                      />
                    </s-stack>
                  </div>
                  <s-button
                    id="btn-start-external-audit"
                    variant="primary"
                    type="submit"
                    {...(isExternalLoading ? { loading: true } : {})}
                  >
                    Start External Audit
                  </s-button>
                </s-stack>
              </externalFetcher.Form>

              {externalFetcher.data?.error && (
                <s-box padding="base" background="critical" borderRadius="base">
                  <s-text tone="critical">{externalFetcher.data.error}</s-text>
                </s-box>
              )}

              {externalResearch && (
                <s-box
                  padding="large"
                  background="subdued"
                  borderRadius="base"
                  style={{ marginTop: "20px" }}
                >
                  <s-stack direction="block" gap="loose">
                    <s-heading variant="headingSm">
                      Results for: {externalResearch.shop}
                    </s-heading>
                    <ResearchResults research={externalResearch} />
                  </s-stack>
                </s-box>
              )}
            </s-stack>
          </s-box>
        </s-stack>
      </div>
    </s-page>
  );
}

function ResearchResults({ research }: { research: ResearchData }) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(value);
  };

  return (
    <s-stack direction="block" gap="loose">
      <s-stack direction="inline" gap="base" align="center">
        <s-text color="subdued" fontSize="sm">
          Performance Index:
        </s-text>
        <s-box
          background={
            research.healthScore === "Excellent" ? "success" : "subdued"
          }
          padding="extra-tight"
          borderRadius="base"
        >
          <s-text
            fontWeight="bold"
            tone={research.healthScore === "Excellent" ? "success" : "default"}
          >
            {research.healthScore}
          </s-text>
        </s-box>
      </s-stack>

      {/* Row 1: Sales & Traffic */}
      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}
      >
        <s-box
          padding="large"
          background="subdued"
          borderRadius="base"
          borderWidth="base"
        >
          <s-stack direction="block" gap="extra-tight">
            <s-text tone="subdued" fontSize="sm">
              Gross Sales (60 Days)
            </s-text>
            <s-heading variant="headingLg">
              {formatCurrency(research.grossSales)}
            </s-heading>
          </s-stack>
        </s-box>
        <s-box
          padding="large"
          background="subdued"
          borderRadius="base"
          borderWidth="base"
        >
          <s-stack direction="block" gap="extra-tight">
            <s-text tone="subdued" fontSize="sm">
              Store Traffic
            </s-text>
            <s-heading variant="headingLg">
              {research.totalSessions.toLocaleString()}
            </s-heading>
          </s-stack>
        </s-box>
      </div>

      {/* Row 2: Success & Failure */}
      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}
      >
        <s-box
          padding="large"
          background="surface"
          borderWidth="base"
          borderRadius="base"
        >
          <s-stack direction="block" gap="extra-tight">
            <s-text fontWeight="bold" tone="success" fontSize="sm">
              Orders Completed
            </s-text>
            <s-heading variant="headingLg">
              {research.successOrdersCount}
            </s-heading>
          </s-stack>
        </s-box>
        <s-box
          padding="large"
          background="surface"
          borderWidth="base"
          borderRadius="base"
        >
          <s-stack direction="block" gap="extra-tight">
            <s-text fontWeight="bold" tone="critical" fontSize="sm">
              Orders Failed / Voided
            </s-text>
            <s-heading variant="headingLg">
              {research.cancelledOrdersCount}
            </s-heading>
          </s-stack>
        </s-box>
      </div>
    </s-stack>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
