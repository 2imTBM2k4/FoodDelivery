# API context — checkout & PayOS reconciliation

## Access and branch operations
- `GET /api/branch/managed`: branches owned by or assigned to caller. Lazily ensures an existing legacy owner's Merchant/MAIN mapping.
- `GET /api/branch/admin/list`: administrators only.

## Checkout compatibility
Quote and order placement share `resolveCheckoutLocation`. The cart is authoritative for its restaurant/branch. All deliveries are fulfilled by shippers using road-distance quotes. Legacy restaurant checkout also checks its original opening hours/lock and any existing MAIN branch/merchant operational state.

## PayOS payment confirmation
See [ADR 0002](docs/adr/0002-payos-on-demand-reconciliation.md). The signed webhook and authenticated on-demand verification share one conditional payment claim. Ownership is checked before querying PayOS; browser redirect parameters are not evidence. Only pending unpaid PayOS orders are queried, with bounded gateway timeout and no background sweep. Only the first confirmation starts shipper assignment; late payments preserve cancelled/final states and require manual review rather than automatic refund. Unpaid cancellation requires gateway confirmation and an unpaid conditional update. Customer confirmation emits `orderStatusUpdated`.
