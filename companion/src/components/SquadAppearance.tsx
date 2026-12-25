import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  artwork,
  defaults,
  logoSource,
  presets,
  shapes,
  type Appearance,
  type SquadLook,
  type useSquadAppearance,
} from "../lib/squadAppearance";
import { Crest } from "./SquadBuilder";
import { Icon } from "./Icon";
import SquadDialog from "./SquadDialog";
import "./SquadAppearance.css";

type Kind = "logo" | "banner";
type Source = { image: ImageBitmap; kind: Kind };
const colors = ["#bc70ff", "#ff478a", "#ff8940", "#ffce51", "#40e2bb", "#519dff"];
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const center = { x: 0.5, y: 0.5, zoom: 1 };

export function SquadLogo({ look, name }: { look: Appearance & { legacy?: string | null }; name: string }) {
  const url = logoSource(look);
  const [broken, setBroken] = useState("");
  const src = url !== broken ? url : null;
  if (!src && look.shape === "shield") return <Crest name={name} />;
  return (
    <span aria-hidden="true" className={"sq-emblem sq-" + look.shape}>
      {src ? (
        <img alt="" src={src} onError={() => setBroken(src)} />
      ) : (
        <b>{Array.from(name.trim()).slice(0, 2).join("").toUpperCase() || "HB"}</b>
      )}
    </span>
  );
}

function Crop({
  source,
  onClose,
  onApply,
}: {
  source: Source;
  onClose: () => void;
  onApply: (data: string) => void;
}) {
  const { image, kind } = source;
  const logo = kind === "logo";
  const width = logo ? 320 : 1600,
    height = logo ? 320 : 400;
  const [view, setView] = useState(center);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const scale = Math.max(width / image.width, height / image.height) * view.zoom;
  const dx = Math.max(0, scale * image.width - width),
    dy = Math.max(0, scale * image.height - height);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, -view.x * dx, -view.y * dy, width + dx, height + dy);
  }, [dx, dy, height, image, view, width]);
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const origin = drag.current;
    if (!origin || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const factor = width / e.currentTarget.getBoundingClientRect().width;
    setView({
      ...view,
      x: dx ? clamp(origin.x - ((e.clientX - origin.px) * factor) / dx) : 0.5,
      y: dy ? clamp(origin.y - ((e.clientY - origin.py) * factor) / dy) : 0.5,
    });
  }
  function apply() {
    try {
      // Re-encode just the visible region, with no EXIF data or original filename.
      const out = document.createElement("canvas");
      for (const ratio of [1, 0.75, 0.5, 0.375]) {
        out.width = width * ratio;
        out.height = height * ratio;
        const ctx = out.getContext("2d")!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(canvas.current!, 0, 0, out.width, out.height);
        for (const q of [0.91, 0.78, 0.62]) {
          const data = out.toDataURL("image/webp", q);
          if (data.startsWith("data:image/webp;base64,") && data.length <= (logo ? 85000 : 350000)) {
            onApply(data);
            return;
          }
        }
      }
    } catch {
      /* Leave the original design intact. */
    }
    setError("Impossible de convertir cette image. Essaie un autre fichier.");
  }
  return (
    <SquadDialog titleId="sq-crop-title" busy={false} onClose={onClose}>
      <div className="sq-crop">
        <h2 id="sq-crop-title">Recadrer {logo ? "le logo" : "la bannière"}</h2>
        <p>
          Déplace l’image ou utilise les curseurs.{" "}
          {logo ? "Le contour sera appliqué à l’aperçu." : "Garde le sujet au centre, à droite du nom."}
        </p>
        <canvas
          width={width}
          height={height}
          ref={canvas}
          aria-label="Zone visible"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { px: e.clientX, py: e.clientY, ...view };
          }}
          onLostPointerCapture={() => (drag.current = null)}
          onPointerMove={move}
        />
        {(["zoom", "x", "y"] as const).map((key) => (
          <label key={key}>
            {{ zoom: "Zoom", x: "Horizontal", y: "Vertical" }[key]}
            <input
              type="range"
              min={key === "zoom" ? 1 : 0}
              max={key === "zoom" ? 4 : 1}
              step=".01"
              value={view[key]}
              disabled={(key === "x" && !dx) || (key === "y" && !dy)}
              onChange={(e) => setView({ ...view, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button className="sq-link" onClick={() => setView(center)}>
            Recentrer
          </button>
          <button onClick={onClose}>Annuler</button>
          <button className="sq-primary" onClick={apply}>
            Appliquer
          </button>
        </footer>
      </div>
    </SquadDialog>
  );
}

export function SquadStudio({
  model,
  onPreview,
}: {
  model: ReturnType<typeof useSquadAppearance>;
  onPreview: (value: SquadLook | null) => void;
}) {
  const { saved, failed, reload, save } = model;
  const [draft, setDraft] = useState<SquadLook | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      onPreview(null);
    };
  }, [onPreview]);
  useEffect(() => () => source?.image.close(), [source]);
  const current = draft ?? saved;
  const outdated = draft && draft.version !== saved?.version;
  function change(next: SquadLook | null) {
    setDraft(next);
    onPreview(next);
    setSuccess(false);
    setError("");
  }
  if (!current)
    return (
      <section className="sq-card sq-studio" role="status">
        {failed ? (
          <>
            <p>Apparence indisponible.</p>
            <button onClick={reload}>Réessayer</button>
          </>
        ) : (
          "Chargement de l’apparence…"
        )}
      </section>
    );
  function patch(changes: Partial<Appearance>) {
    if (current) change({ ...current, ...changes });
  }
  async function open(kind: Kind, file: File) {
    setSuccess(false);
    setError("");
    if (!["image/jpeg", "image/webp", "image/png"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Choisis un fichier JPG, PNG ou WebP de 10 Mo maximum.");
      return;
    }
    setDecoding(true);
    try {
      const image = await createImageBitmap(file);
      if (!active.current) {
        image.close();
        return;
      }
      if (image.width * image.height > 32000000 || Math.max(image.width, image.height) > 12000) {
        image.close();
        setError("Image trop grande. Réduis-la à 32 mégapixels et 12 000 px par côté maximum.");
        return;
      }
      setSource({ image, kind });
    } catch {
      setError("Image illisible. Essaie une autre image JPG, PNG ou WebP.");
    } finally {
      setDecoding(false);
    }
  }
  async function submit() {
    if (!draft || busy) return;
    setBusy(true);
    setError("");
    try {
      if (await save(draft)) {
        if (active.current) {
          change(null);
          setSuccess(true);
        }
      } else setError("L’apparence a changé. Recharge la version de la squad.");
    } catch {
      setError(
        "Échec de l’enregistrement. Vérifie ta connexion et ton rôle de chef. Ton aperçu est conservé.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="sq-card sq-studio" aria-label="Apparence de la squad">
      <header>
        <div>
          <span className="sq-kicker">
            <Icon name="palette" size={15} />
            Personnalisation
          </span>
          <h2>Identité visuelle</h2>
        </div>
        <button
          className="sq-link"
          disabled={busy || decoding}
          onClick={() => patch({ ...defaults, use_legacy: false })}
        >
          <Icon name="refresh" size={15} />
          Par défaut
        </button>
      </header>
      <fieldset disabled={busy || decoding}>
        <div className="sq-media">
          {(["logo", "banner"] as const).map((kind) => {
            const logo = kind === "logo",
              has = logo ? !!logoSource(current) : !!current.banner;
            return (
              <div key={kind}>
                <strong>{logo ? "Logo" : "Bannière"}</strong>
                <input
                  type="file"
                  id={"sq-file-" + kind}
                  hidden
                  accept="image/png,image/jpeg,image/webp"
                  aria-label={logo ? "Importer un logo" : "Importer une bannière"}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void open(kind, file);
                  }}
                />
                <button onClick={() => document.getElementById("sq-file-" + kind)?.click()}>
                  <Icon name="upload" size={16} />
                  {has ? "Changer" : "Importer"}
                </button>
                {has && (
                  <button
                    aria-label={logo ? "Retirer le logo" : "Retirer la bannière"}
                    onClick={() => patch(logo ? { logo: null, use_legacy: false } : { banner: null })}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <small>JPG, PNG ou WebP · 10 Mo max. par image · Recadrage avant l’enregistrement</small>
        <div className="sq-design-options">
          <div>
            <strong>Décor</strong>
            <div className="sq-scenes">
              {(Object.keys(presets) as (keyof typeof presets)[]).map((key) => (
                <button
                  key={key}
                  aria-pressed={!current.banner && current.preset === key}
                  onClick={() => patch({ preset: key, banner: null })}
                >
                  <span style={artwork({ ...defaults, preset: key })} />
                  {presets[key]}
                </button>
              ))}
            </div>
          </div>
          <div className="sq-look-controls">
            <strong>Forme du logo</strong>
            <div className="sq-shapes">
              {(Object.keys(shapes) as (keyof typeof shapes)[]).map((key) => (
                <button key={key} aria-pressed={current.shape === key} onClick={() => patch({ shape: key })}>
                  {shapes[key]}
                </button>
              ))}
            </div>
            <strong>Couleur de la squad</strong>
            <div className="sq-swatches">
              {colors.map((color, i) => (
                <button
                  key={color}
                  style={{ backgroundColor: color }}
                  aria-label={["Violet", "Rose", "Orange", "Or", "Menthe", "Bleu"][i]}
                  aria-pressed={current.accent === color}
                  onClick={() => patch({ accent: color })}
                >
                  {current.accent === color && <Icon name="check" size={17} />}
                </button>
              ))}
              <label title="Couleur personnalisée">
                <Icon name="plus" size={16} />
                <input
                  aria-label="Couleur personnalisée"
                  type="color"
                  value={current.accent ?? colors[0]}
                  onChange={(e) => patch({ accent: e.target.value })}
                />
              </label>
            </div>
          </div>
        </div>
      </fieldset>
      {source && (
        <Crop
          source={source}
          onClose={() => setSource(null)}
          onApply={(data) => {
            patch(source.kind === "logo" ? { logo: data, use_legacy: false } : { banner: data });
            setSource(null);
          }}
        />
      )}
      {(error || failed || outdated) && (
        <div role="alert">
          {outdated ? "L’apparence a changé sur un autre appareil." : error || "La synchronisation a échoué."}
          {(outdated || failed) && (
            <button
              disabled={busy}
              onClick={() => {
                change(null);
                reload();
              }}
            >
              Recharger
            </button>
          )}
        </div>
      )}
      <footer>
        <small role="status">
          {decoding
            ? "Lecture de l’image…"
            : success
              ? "Apparence enregistrée pour toute la squad."
              : draft
                ? "Aperçu privé · Modifications non enregistrées"
                : "Seul le chef peut modifier l’apparence."}
        </small>
        {draft && (
          <button disabled={busy} onClick={() => change(null)}>
            Annuler
          </button>
        )}
        <button
          className="sq-primary"
          disabled={busy || !draft || !!outdated || decoding || failed}
          onClick={() => void submit()}
        >
          {busy ? "Enregistrement…" : "Enregistrer l’apparence"}
        </button>
      </footer>
    </section>
  );
}
