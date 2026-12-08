import type { LiveDbSnapshot } from "./snapshot";
import type { AiDataScope } from "./policy";

export function buildScopedFallback(
  message: string,
  snapshot: LiveDbSnapshot | null,
  scope: AiDataScope | null
): string {
  const lower = message.toLowerCase();

  if (!snapshot || !scope) {
    return `Assalam-o-Alaikum! 👋 Welcome to **Falcon Swift**.\n\nExplore plans and features, then [Start Free Trial](/register) or [Login](/login).\n💬 [WhatsApp Support](https://wa.me/923263392082)`;
  }

  if (
    (lower.includes("sale") || lower.includes("aaj ki") || lower.includes("revenue")) &&
    scope.sales
  ) {
    return `📊 **Sales (${snapshot.shopProfile.name}):**\n- Today: ${snapshot.metrics.todaySalesRevenue} (${snapshot.metrics.todaySalesCount} invoices)\n- Month: ${snapshot.metrics.monthSalesRevenue}\n\n[Sales register](/dashboard/sales)`;
  }

  if (
    (lower.includes("stock") || lower.includes("product") || lower.includes("low")) &&
    scope.products
  ) {
    return `📦 **Stock:** ${snapshot.metrics.totalProducts} products, low alerts: ${snapshot.metrics.lowStockCount}.\n\n[Products](/dashboard/products)`;
  }

  if (
    (lower.includes("udhaar") || lower.includes("khata") || lower.includes("customer")) &&
    scope.khata
  ) {
    return `👥 **Khata:** Pending receivables ${snapshot.metrics.totalReceivableUdhaar}.\n\n[Customer Khata](/dashboard/khata)`;
  }

  if (
    (lower.includes("cash") || lower.includes("bank")) &&
    scope.accounts
  ) {
    const accounts = snapshot.metrics.cashAndBankAccounts;
    const list = Array.isArray(accounts) && accounts.length ? accounts.join("\n• ") : "No accounts.";
    return `💰 **Cash & bank:**\n• ${list}\n\n[Accounts](/dashboard/accounts)`;
  }

  if (lower.includes("sale") || lower.includes("stock") || lower.includes("khata") || lower.includes("cash")) {
    return "Aap ke role par is data ki access allowed nahi hai. Shop admin se **Staff & permissions** update karwayen, phir dubara poochhein. [Staff](/dashboard/staff)";
  }

  return `Assalam-o-Alaikum **${snapshot.shopProfile.name}**! Main sirf **Falcon Swift helping guide** hoon — aap ke **role / permissions** ke mutabiq POS, stock, khata, reports waghera me madad kar sakta hoon. Jo module aap ko assign nahi, us data ko share nahi kar sakta.`;
}