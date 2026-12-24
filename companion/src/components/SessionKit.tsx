import { gameArt } from "./gameArt";
import { Icon } from "./Icon";
import "./SessionKit.css";

const normalized = (name: string) => name.trim().toLowerCase();
const byName = new Map(
  Object.values(gameArt).map(([name, n]) => [normalized(name), n]),
);

export function GameTile({
  id,
  name,
}: {
  id: string | number | null;
  name: string | null;
}) {
  const match = gameArt[Number(id)];
  const title = normalized(name || "");
  const index =
    match && normalized(match[0]) === title ? match[1] : byName.get(title);
  if (index === undefined)
    return (
      <span aria-hidden="true" className="hb-tile fallback">
        <Icon name="gamepad" size={26} />
      </span>
    );
  return (
    <span
      aria-hidden="true"
      className="hb-tile"
      style={{
        backgroundPosition:
          ((index % 8) * 100) / 7 +
          "% " +
          (Math.floor(index / 8) * 100) / 7 +
          "%",
      }}
    />
  );
}

export function PartySlots({ size }: { size: number }) {
  return (
    <div className="hb-party" aria-hidden="true">
      <span>
        <Icon name="user" size={17} />
      </span>
      {Array.from({ length: size - 1 }, (_, i) => (
        <span key={i}>
          <Icon name="plus" size={14} />
        </span>
      ))}
    </div>
  );
}
