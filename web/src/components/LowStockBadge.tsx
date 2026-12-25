export function LowStockBadge({ currentStock, reorderPoint }: { currentStock: number; reorderPoint: number }) {
  const low = currentStock <= reorderPoint;
  if (!low) return <span className="badge badge-emerald">In stock</span>;
  const shortfall = reorderPoint - currentStock;
  return (
    <span className="badge badge-rose" title={`${currentStock} on hand, reorder at ${reorderPoint}`}>
      Low stock · {shortfall} to reorder
    </span>
  );
}
