import { invoke } from "@tauri-apps/api/core";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./Icon";
import "./UpdateCenter.css";

type UpdateStatus = {
  current_version: string;
  latest_version: string;
  update_available: boolean;
};

const messages = {
  checking: ["refresh", "Vérification en cours…"],
  current: ["check", "Companion est à jour"],
  available: ["download", "Mise à jour disponible"],
  installing: ["refresh", "Téléchargement en cours…"],
  error: ["alert-circle", "Vérification impossible"],
  installError: ["alert-circle", "Installation impossible"],
  desktop: ["monitor", "Companion pour Windows"],
} satisfies Record<string, [IconName, string]>;
type UpdatePhase = keyof typeof messages;
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export default function UpdateCenter() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<UpdatePhase>(
    isTauri ? "checking" : "desktop",
  );
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checked, setChecked] = useState<Date | null>(null);
  const [error, setError] = useState("");
  const [position, setPosition] = useState<CSSProperties>({});
  const busy = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);

  const checkForUpdate = useCallback(async () => {
    if (!isTauri || busy.current) return;
    busy.current = true;
    setPhase("checking");
    setError("");
    try {
      const next = await invoke<UpdateStatus>("check_companion_update");
      setStatus(next);
      setChecked(new Date());
      setPhase(next.update_available ? "available" : "current");
    } catch (reason) {
      setError(String(reason));
      setPhase("error");
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isTauri) return;
    const initialCheck = window.setTimeout(() => void checkForUpdate(), 1200);
    const interval = window.setInterval(
      () => void checkForUpdate(),
      CHECK_INTERVAL_MS,
    );
    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") void checkForUpdate();
    };
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      window.clearTimeout(initialCheck);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [checkForUpdate]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = trigger.current;
      if (!button) return;
      const bounds = button.getBoundingClientRect();
      const width = Math.min(380, window.innerWidth - 24);
      const top = Math.max(
        12,
        Math.min(window.innerHeight - 180, bounds.bottom + 10),
      );
      const theme = getComputedStyle(button);
      setPosition({
        width,
        top,
        maxHeight: Math.max(1, window.innerHeight - top - 12),
        left: Math.max(
          12,
          Math.min(window.innerWidth - width - 12, bounds.right - width),
        ),
        "--patch-tint":
          theme.getPropertyValue("--accent-light-rgb") || "218,146,255",
        "--patch-main": theme.getPropertyValue("--accent-rgb") || "169,61,249",
      } as CSSProperties);
      const shell = button.closest(".gm-shell");
      for (const token of ["contrast-high", "reduced-motion"]) {
        popup.current?.classList.toggle(
          token,
          !!shell?.classList.contains(token),
        );
      }
    };
    const outside = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !popup.current?.contains(target) &&
        !trigger.current?.contains(target)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    place();
    popup.current?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function installUpdate() {
    if (!isTauri || !status?.update_available || busy.current) return;
    busy.current = true;
    setPhase("installing");
    setError("");
    try {
      // The native installer closes the application once the download succeeds.
      await invoke("install_companion_update");
    } catch (reason) {
      busy.current = false;
      setError(String(reason));
      setPhase("installError");
    }
  }

  const updateAvailable =
    phase === "available" || phase === "installing" || phase === "installError";
  const pending = phase === "checking" || phase === "installing";
  const [icon, heading] = messages[phase];
  const action =
    phase === "available"
      ? "Mettre à jour maintenant"
      : phase === "current"
        ? "Rechercher une mise à jour"
        : phase === "installError"
          ? "Réessayer l’installation"
          : "Réessayer";
  return (
    <>
      <div
        className={"gm-update-center" + (updateAvailable ? " has-update" : "")}
      >
        <button
          ref={trigger}
          type="button"
          className="gm-update-trigger"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? "hb-patch" : undefined}
          aria-label={
            updateAvailable
              ? "Mise à jour " + status?.latest_version + " disponible"
              : "Vérifier les mises à jour"
          }
          title="Mises à jour"
        >
          <Icon name={pending ? "refresh" : "download"} size={18} />
          {updateAvailable && <i aria-hidden="true" />}
        </button>
      </div>
      {open &&
        createPortal(
          <div
            id="hb-patch"
            ref={popup}
            className="hb-patch"
            data-phase={phase}
            style={position}
            role="dialog"
            tabIndex={-1}
            aria-labelledby="patch-title"
          >
            <header>
              <div>
                <small>HUSHBACK Companion</small>
                <h2 id="patch-title">Mises à jour</h2>
              </div>
              <button
                type="button"
                aria-label="Fermer les mises à jour"
                onClick={close}
              >
                <Icon name="close" size={18} />
              </button>
            </header>
            <div className="patch-info">
              <div role="status" aria-live="polite">
                <span className="patch-icon">
                  <Icon name={icon} size={22} />
                </span>
                <div>
                  <strong>{heading}</strong>
                  {status && (
                    <p>
                      Version {status.current_version}
                      {updateAvailable && (
                        <>
                          {" "}
                          <Icon name="arrow-right" size={14} />{" "}
                          <b>{status.latest_version}</b>
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>
              {phase === "desktop" && (
                <p>Ouvre l’application Windows pour vérifier sa version.</p>
              )}
              {phase === "error" && <p>Vérifie ta connexion et réessaie.</p>}
              {updateAvailable && (
                <p>
                  À la fin du téléchargement, le Companion se fermera et
                  l’installateur s’ouvrira.
                </p>
              )}
              {error && (
                <details>
                  <summary>Détails de l’erreur</summary>
                  <p>{error}</p>
                </details>
              )}
              {checked && (
                <p className="patch-date">
                  <Icon name="clock" size={15} />
                  Dernier contrôle réussi
                  <time dateTime={checked.toISOString()}>
                    {checked.toLocaleString("fr-FR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </p>
              )}
              {pending ? (
                <div className="patch-wait" aria-hidden="true" />
              ) : (
                isTauri && (
                  <button
                    className="patch-action"
                    type="button"
                    onClick={() =>
                      void (updateAvailable
                        ? installUpdate()
                        : checkForUpdate())
                    }
                  >
                    <Icon
                      name={updateAvailable ? "download" : "refresh"}
                      size={17}
                    />
                    {action}
                  </button>
                )
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
