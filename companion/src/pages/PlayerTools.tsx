import { Icon } from "../components/Icon";
import "./PlayerTools.css";

export function ToolHeader({ support = false }: { support?: boolean }) {
  const key = support ? "hx-aid" : "hx-tune";
  const fill = "url(#" + key + ")";
  return (
    <header className={"hx-heading" + (support ? " hx-help" : "")}>
      <div>
        <span className="hx-label">
          <Icon name={support ? "life-buoy" : "monitor"} size={15} />
          {support ? "Assistance joueurs" : "Companion Windows"}
        </span>
        <h1>{support ? "Centre d’aide" : "Paramètres"}</h1>
        <p>
          {support
            ? "Contacte l’équipe et suis tes demandes."
            : "Personnalise ton espace de jeu."}
        </p>
      </div>
      <svg
        className="hx-art"
        aria-hidden="true"
        viewBox="0 0 450 156"
        fill="none"
      >
        <defs>
          <linearGradient id={key} x1="0" x2=".95" y1="0" y2="1">
            <stop stopColor={support ? "#a8feff" : "#ffc0fb"} />
            <stop offset=".48" stopColor={support ? "#71c6ff" : "#de82ff"} />
            <stop offset="1" stopColor="#9565fc" />
          </linearGradient>
          <linearGradient id={key + "-glass"} x1="0" y1="0" x2=".9" y2="1">
            <stop stopColor="#554299" />
            <stop offset=".65" stopColor="#272046" />
            <stop offset="1" stopColor="#191629" />
          </linearGradient>
        </defs>
        <g stroke={fill} transform="rotate(-13 293 74)">
          {[75, 98, 124, 163, 210].map((r) => (
            <ellipse
              key={r}
              cx="293"
              cy="79"
              rx={r * 1.52}
              ry={r * 0.62}
              opacity={45 / r}
              strokeDasharray={r === 124 ? "4 8" : undefined}
            />
          ))}
          <circle cx="406" cy="76" r="4" fill="#d3a9ff" />
          <circle cx="141" cy="34" r="3" fill="#ffc7f4" />
          <path
            d="M75 65h9m-4.5-4.5v9M400 49h12m-6-6v12M167 106h11m-5.5-5v10"
            strokeWidth="2"
          />
        </g>
        {support ? (
          <g
            transform="translate(239 28) rotate(9 50 50)"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d="M9 55V44a41 41 0 0 1 82 0v15"
              stroke="#18122f"
              strokeWidth="17"
            />
            <path
              d="M9 55V44a41 41 0 0 1 82 0v15"
              stroke={fill}
              strokeWidth="10"
            />
            <path d="M84 76Q84 98 57 98" stroke={fill} strokeWidth="4" />
            <rect x="44" y="93" width="21" height="10" rx="5" fill="#ceb0ff" />
            {[0, 76].map((x) => (
              <rect
                key={x}
                x={x}
                y="43"
                width="24"
                height="38"
                rx="10"
                fill={"url(#" + key + "-glass)"}
                stroke={fill}
                strokeWidth="3"
              />
            ))}
            <path
              d="M35 55v7m8-14v19m8-26v31m8-22v16m8-11v6"
              stroke={fill}
              strokeWidth="3"
            />
          </g>
        ) : (
          <g transform="translate(235 25) rotate(12 54 54)">
            <rect
              x="4"
              y="7"
              width="108"
              height="102"
              rx="25"
              fill="#322453"
              stroke="#855ad4"
              strokeWidth="2"
            />
            <rect
              width="108"
              height="102"
              rx="25"
              stroke={fill}
              strokeWidth="2.5"
              fill={"url(#" + key + "-glass)"}
            />
            {[47, 70, 37].map((x, i) => (
              <g transform={"translate(0 " + (29 + i * 22) + ")"} key={x}>
                <path
                  d="M24 0H84"
                  stroke="#141025"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <path
                  d={"M24 0H" + x}
                  stroke={fill}
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <circle cx={x} cy="1" r="8" fill="#18142b" />
                <circle
                  cx={x}
                  r="6"
                  fill="#fff1ff"
                  stroke={fill}
                  strokeWidth="2"
                />
              </g>
            ))}
          </g>
        )}
      </svg>
    </header>
  );
}
export function SearchBox({
  label,
  value,
  onChange,
  choose,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  choose?: () => void;
}) {
  return (
    <label className="hx-search">
      <Icon name="search" size={17} />
      <input
        aria-label={label}
        type="search"
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onChange("");
          if (e.key === "Enter" && !e.nativeEvent.isComposing) choose?.();
        }}
      />
      {value && (
        <button
          type="button"
          aria-label="Effacer la recherche"
          onClick={() => onChange("")}
        >
          <Icon name="close" size={15} />
        </button>
      )}
    </label>
  );
}
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
