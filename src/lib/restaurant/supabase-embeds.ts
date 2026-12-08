/**
 * PostgREST embed hints when multiple FKs link the same tables.
 * invoices.table_id → restaurant_tables AND restaurant_tables.active_invoice_id → invoices.
 */
export const EMBED_INVOICE_RESTAURANT_TABLE =
  "restaurant_tables!invoices_table_id_fkey";

export const EMBED_INVOICE_RESTAURANT_TABLE_NAME = `${EMBED_INVOICE_RESTAURANT_TABLE} ( name )`;