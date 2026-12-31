// The items that count for a tile, in the tile pop-ups of the Board, the Overview
// and the team page. items: names from the tile's item list.
export default function TileItems({ items = [] }) {
  return (
    <>
      <h3 className="sn-card-title mb-3">
        Associated Items
      </h3>
      {items.length === 0 ? (
        <p className="text-slate-400 text-sm">
          No items listed for this tile.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((item, i) => (
            <span
              key={`${item}-${i}`}
              className="bg-sn-inset px-3 py-1.5 rounded-full text-sm border border-sn-line text-slate-200"
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
