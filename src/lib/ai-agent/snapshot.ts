import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiDataScope } from "./policy";

export type LiveDbSnapshot = {
  shopProfile: {
    name: string;
    businessType: string;
    currency: string;
    phone: string;
    address: string;
    plan: string;
  };
  metrics: Record<string, string | number | string[]>;
};

export async function gatherLiveDbSnapshot(
  supabase: SupabaseClient,
  shopId: string,
  scope: AiDataScope
): Promise<LiveDbSnapshot | null> {
  try {
    const { data: shopRecord } = await supabase
      .from("shops")
      .select("id, name, industry_type, currency, plan")
      .eq("id", shopId)
      .maybeSingle();

    const { data: company } = await supabase
      .from("company_details")
      .select("company_name, business_type, currency, phone, address")
      .eq("shop_id", shopId)
      .maybeSingle();

    const shopProfile = {
      name: company?.company_name || shopRecord?.name || "Falcon Swift",
      businessType: company?.business_type || shopRecord?.industry_type || "retail",
      currency: company?.currency || shopRecord?.currency || "Rs",
      phone: company?.phone || "N/A",
      address: company?.address || "N/A",
      plan: shopRecord?.plan || "Professional",
    };

    const metrics: Record<string, string | number | string[]> = {
      totalProducts: 0,
      totalUnitsInStock: 0,
      outOfStockCount: 0,
      lowStockCount: 0,
    };

    if (scope.sales) {
      const { data: allInvoices } = await supabase
        .from("invoices")
        .select(
          `id, total_amount, created_at, status, payment_mode, party_id, parties ( name )`
        )
        .eq("shop_id", shopId)
        .eq("is_voided", false)
        .neq("status", "draft")
        .order("created_at", { ascending: false })
        .limit(200);

      const todayDate = new Date().toISOString().split("T")[0];
      const currentYearMonth = new Date().toISOString().slice(0, 7);
      const todayInvoices = (allInvoices || []).filter((inv) => {
        const invDate = inv.created_at
          ? new Date(inv.created_at).toISOString().split("T")[0]
          : "";
        return invDate === todayDate;
      });
      const monthInvoices = (allInvoices || []).filter(
        (inv) => inv.created_at && inv.created_at.startsWith(currentYearMonth)
      );

      const todaySalesRevenue = todayInvoices.reduce(
        (sum, i) => sum + (Number(i.total_amount) || 0),
        0
      );
      const monthSalesRevenue = monthInvoices.reduce(
        (sum, i) => sum + (Number(i.total_amount) || 0),
        0
      );
      const allTimeSalesRevenue = (allInvoices || []).reduce(
        (sum, i) => sum + (Number(i.total_amount) || 0),
        0
      );

      metrics.todaySalesCount = todayInvoices.length;
      metrics.todaySalesRevenue = `${shopProfile.currency} ${todaySalesRevenue.toLocaleString()}`;
      metrics.monthSalesRevenue = `${shopProfile.currency} ${monthSalesRevenue.toLocaleString()}`;
      metrics.allTimeSalesRevenue = `${shopProfile.currency} ${allTimeSalesRevenue.toLocaleString()}`;
      metrics.recentSales = (allInvoices || []).slice(0, 5).map((s) => {
        const pName = (s.parties as { name?: string } | null)?.name || "Walk-In";
        const invNum = s.id ? s.id.substring(0, 8).toUpperCase() : "INV";
        return `Inv #${invNum}: ${shopProfile.currency} ${Number(s.total_amount || 0).toLocaleString()} (${pName})`;
      });
    } else {
      metrics.salesAccess = "denied";
    }

    if (scope.products) {
      const { data: prods } = await supabase
        .from("products")
        .select(
          `id, name, unit, current_stock, min_stock_level, sale_price_single, purchase_price_single`
        )
        .eq("shop_id", shopId);

      metrics.totalProducts = prods?.length || 0;
      metrics.totalUnitsInStock = (prods || []).reduce(
        (sum, p) => sum + (Number(p.current_stock) || 0),
        0
      );
      const outOfStockItems = (prods || []).filter((p) => (Number(p.current_stock) || 0) <= 0);
      const lowStockProducts = (prods || []).filter(
        (p) =>
          (Number(p.current_stock) || 0) > 0 &&
          (Number(p.current_stock) || 0) <= (Number(p.min_stock_level) || 5)
      );

      metrics.outOfStockCount = outOfStockItems.length;
      metrics.outOfStockSample = outOfStockItems.slice(0, 8).map((p) => p.name);
      metrics.lowStockCount = lowStockProducts.length;
      metrics.lowStockItemsSample = lowStockProducts
        .slice(0, 8)
        .map(
          (p) =>
            `${p.name} (Stock: ${p.current_stock || 0}, Min: ${p.min_stock_level || 5})`
        );

      metrics.topCatalogSample = (prods || []).slice(0, 12).map((p) => {
        const costPart = scope.showCostPrices
          ? `, Cost: ${shopProfile.currency} ${p.purchase_price_single || 0}`
          : "";
        return `${p.name} — Stock: ${p.current_stock || 0} ${p.unit || "pcs"} (Sale: ${shopProfile.currency} ${p.sale_price_single || 0}${costPart})`;
      });

      if (scope.showCostPrices) {
        const totalStockCostValue = (prods || []).reduce(
          (sum, p) =>
            sum + (Number(p.current_stock) || 0) * (Number(p.purchase_price_single) || 0),
          0
        );
        metrics.totalStockCostValue = `${shopProfile.currency} ${totalStockCostValue.toLocaleString()}`;
      }

      const totalStockRetailValue = (prods || []).reduce(
        (sum, p) =>
          sum + (Number(p.current_stock) || 0) * (Number(p.sale_price_single) || 0),
        0
      );
      metrics.totalStockRetailValue = `${shopProfile.currency} ${totalStockRetailValue.toLocaleString()}`;
    } else {
      metrics.productsAccess = "denied";
    }

    if (scope.khata) {
      const { data: allParties } = await supabase
        .from("parties")
        .select("id, name, type, current_balance")
        .eq("shop_id", shopId);

      const customerParties = (allParties || []).filter((p) => p.type === "customer");
      const debtors = customerParties
        .filter((p) => Number(p.current_balance || 0) > 0)
        .sort((a, b) => Number(b.current_balance || 0) - Number(a.current_balance || 0));

      metrics.totalRegisteredCustomers = customerParties.length;
      metrics.totalReceivableUdhaar = `${shopProfile.currency} ${debtors
        .reduce((sum, p) => sum + Number(p.current_balance || 0), 0)
        .toLocaleString()}`;
      metrics.topDebtors = debtors
        .slice(0, 8)
        .map(
          (d) =>
            `${d.name}: ${shopProfile.currency} ${Number(d.current_balance || 0).toLocaleString()}`
        );
    } else {
      metrics.khataAccess = "denied";
    }

    if (scope.purchase) {
      const { data: supplierParties } = await supabase
        .from("parties")
        .select("name, type, current_balance")
        .eq("shop_id", shopId)
        .eq("type", "supplier");

      const suppliersWithDues = (supplierParties || [])
        .filter((p) => Number(p.current_balance || 0) > 0)
        .sort((a, b) => Number(b.current_balance || 0) - Number(a.current_balance || 0));

      metrics.totalPayableSuppliers = `${shopProfile.currency} ${suppliersWithDues
        .reduce((sum, p) => sum + Number(p.current_balance || 0), 0)
        .toLocaleString()}`;
      metrics.topSuppliersToPay = suppliersWithDues
        .slice(0, 8)
        .map(
          (s) =>
            `${s.name}: ${shopProfile.currency} ${Number(s.current_balance || 0).toLocaleString()}`
        );
    }

    if (scope.accounts) {
      const { data: cashAccounts } = await supabase
        .from("cash_accounts")
        .select("name, type, current_balance")
        .eq("shop_id", shopId);

      metrics.cashAndBankAccounts =
        cashAccounts?.map(
          (a) =>
            `${a.name} (${a.type}): ${shopProfile.currency} ${Number(a.current_balance || 0).toLocaleString()}`
        ) || [];
    } else {
      metrics.accountsAccess = "denied";
    }

    return { shopProfile, metrics };
  } catch (err) {
    console.error("[ai-agent] snapshot failed:", err);
    return null;
  }
}