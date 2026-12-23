# Read-Only PostgreSQL Query Evidence

**Target:** `ox-digital-verify-postgres` (`127.0.0.1:5435->5432/tcp`, DB `ox_digital_disposable_verify`, role `ox_verify`, schema `public`)  
**Session Enforcement:** `PGOPTIONS="-c default_transaction_read_only=on"` + `BEGIN TRANSACTION READ ONLY;`

## 1. Identity Gate Query & Output
```sql
SELECT current_database(), current_user, inet_server_addr(), inet_server_port(),
       current_schema(), current_setting('transaction_read_only'),
       current_setting('default_transaction_read_only'), version();
```
- `current_database`: `ox_digital_disposable_verify`
- `current_user`: `ox_verify`
- `current_schema`: `public`
- `transaction_read_only`: `on`
- `default_transaction_read_only`: `on`
- `version`: `PostgreSQL 15.19 on x86_64-pc-linux-musl`

## 2. Health, Extensions & `_prisma_migrations` Check
```sql
SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size,
       (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public') AS public_table_count,
       (SELECT count(*) FROM information_schema.schemata WHERE schema_name NOT LIKE 'pg_%' AND schema_name <> 'information_schema') AS user_schema_count;
SELECT extname, extversion FROM pg_extension ORDER BY extname;
SELECT to_regclass('public._prisma_migrations') AS prisma_migrations_table;
```
- `db_size`: `12 MB`, `public_table_count`: `67`, `user_schema_count`: `1`
- `pg_extension`: `plpgsql 1.0`
- `to_regclass('public._prisma_migrations')`: `NULL` (does not exist)

## 3. S-02 Preflight Queries & Outputs
```sql
SELECT e.enumlabel, e.enumsortorder FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid WHERE t.typname = 'CollectionStatus' ORDER BY e.enumsortorder;
SELECT status::text, count(*), coalesce(sum("amountCollected"),0) FROM "Collection" GROUP BY status;
SELECT count(*) AS total_collections, count(*) FILTER (WHERE notes LIKE '%[BRD_PAYMENT:%') AS brd_mirrored_collections, count(*) FILTER (WHERE "allocatedAmount" = 0 AND "unallocatedAmount" > 0 AND status = 'COLLECTED') AS unallocated_collected FROM "Collection";
SELECT "eventType", count(*) FROM "FinancialAuditEvent" WHERE "targetEntity" = 'Collection' GROUP BY "eventType";
SELECT status, count(*), coalesce(sum("totalAmount"),0) FROM "SubscriptionPayment" GROUP BY status;
```
- `CollectionStatus`: `COLLECTED (1)`, `DEPOSITED (2)`, `REVERSED (3)`
- `Collection`: `0` rows total (`0` BRD mirrored, `0` unallocated)
- `FinancialAuditEvent` (Collection): `0` rows
- `SubscriptionPayment`: `0` rows

## 4. S-03 Preflight Queries & Outputs
```sql
SELECT count(*) AS total_payments,
       count(*) FILTER (WHERE "providerOrderId" IS NULL) AS null_order_id,
       count(*) FILTER (WHERE "providerOrderId" IS NOT NULL AND btrim("providerOrderId") = '') AS empty_or_ws_order_id,
       count(*) FILTER (WHERE "providerOrderId" IS NOT NULL AND btrim("providerOrderId") <> '') AS non_empty_order_id
FROM "Payment";

SELECT lower(coalesce(provider, '<NULL>')) AS norm_provider, btrim("providerOrderId") AS norm_order_id,
       count(*) AS dup_count, array_agg(id ORDER BY "createdAt") AS payment_ids
FROM "Payment"
WHERE "providerOrderId" IS NOT NULL AND btrim("providerOrderId") <> ''
GROUP BY lower(coalesce(provider, '<NULL>')), btrim("providerOrderId")
HAVING count(*) > 1;
```
- `Payment`: `0` total rows, `0` NULL, `0` empty/whitespace, `0` non-empty, **`0` duplicate pairs**.

## 5. Catalog Indexes & Constraints
- Verified 17 indexes across `Collection` (7), `Payment` (6), `SubscriptionPayment` (4) and 15 constraints (PKs + FKs).
- Verified 48 columns across `Collection` (22), `Payment` (14), `SubscriptionPayment` (12) matching `schema.prisma` 1:1.
