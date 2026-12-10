import { useEffect, useMemo, useState } from "react";
import { LANGUAGE_NAMES, locale, t, type AgentStatus, type FaceInfo, type Language, type VoiceStatus } from "@decka/shared";
import { RingFace, type RingState } from "@decka/ui";
import { call, listen, onFace } from "../ipc";
import type { useUpdates } from "../updates";
import Button from "../ui/Button";
import Keycaps from "../ui/Keycaps";
import PhIcon from "../ui/PhIcon";

export interface HomeRecentItem {
  id: string;
  heard: string;
  outcome: "ok" | "fail" | "unknown";
  time: string;
}

export interface HomeTabProps {
  onNavigate?: (target: string) => void;
  updates?: ReturnType<typeof useUpdates>;
  theme?: "light" | "dark";
  initialStatus?: AgentStatus | null;
  initialVoice?: VoiceStatus | null;
  initialFace?: FaceInfo | null;
  initialRecent?: HomeRecentItem[];
}

export function greetingKeyForHour(hour: number) {
  if (hour >= 5 && hour < 12) return "home.greeting.morning" as const;
  if (hour >= 12 && hour < 18) return "home.greeting.day" as const;
  if (hour >= 18 && hour < 23) return "home.greeting.evening" as const;
  return "home.greeting.night" as const;
}

export function toRecentItem(r: { heard: string; result: string; at: number }, index: number): HomeRecentItem {
  return {
    id: `${r.at}-${index}`,
    heard: r.heard,
    outcome: r.result === "done" ? "ok" : r.result === "failed" ? "fail" : "unknown",
    time: new Date(r.at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
  };
}

export type HomeHeroMode ="ready" | "off" | "no_model" | "downloading" | "waking" | "no_mic";

function resolveHeroMode(voice: VoiceStatus | null, face: FaceInfo | null): HomeHeroMode {
  if (voice?.state === "downloading") return "downloading";
  if (voice?.state === "loading") return "waking";
  if (voice?.state === "off" && (voice.remainingBytes ?? 0) > 0) return "no_model";
  if (voice?.state === "off") return "off";
  if (face?.state === "error" || (voice?.state === "error" && /mic/i.test(voice.error ?? ""))) return "no_mic";
  if (face?.state === "muted") return "off";
  return "ready";
}

function ringStateForHero(mode: HomeHeroMode, face: FaceInfo | null): RingState {
  switch (mode) {
    case "off":
      return "muted";
    case "downloading":
      return "work";
    case "waking":
      return "think";
    case "no_mic":
      return "error";
    case "no_model":
      return "idle";
    case "ready":
      return face?.state ?? "idle";
  }
}

/**
 * What the hero button asks the PC, in order (DESIGN §10.4): "Talk" starts listening; with the voice off it is
 * turned on first; "Download" only starts the download. `no_mic` opens the sound settings instead (not here).
 */
export function heroActionCalls(mode: HomeHeroMode): ("voice_enable" | "voice_listen")[] {
  switch (mode) {
    case "ready":
      return ["voice_listen"];
    case "off":
      return ["voice_enable", "voice_listen"];
    case "no_model":
      return ["voice_enable"];
    default:
      return [];
  }
}

async function runHeroAction(mode: HomeHeroMode, setVoice: (v: VoiceStatus) => void) {
  try {
    for (const cmd of heroActionCalls(mode)) {
      if (cmd === "voice_enable") setVoice(await call("voice_enable"));
      else await call("voice_listen");
    }
  } catch {
    // The status line shows what went wrong.
  }
}

/** DESIGN §10.4: Home page — the first screen of Aisana on PC. */
export default function HomeTab({
  onNavigate,
  updates,
  theme,
  initialStatus,
  initialVoice,
  initialFace,
  initialRecent,
}: HomeTabProps) {
  const [status, setStatus] = useState<AgentStatus | null>(initialStatus ?? null);
  const [voice, setVoice] = useState<VoiceStatus | null>(initialVoice ?? null);
  const [face, setFace] = useState<FaceInfo | null>(initialFace ?? null);
  const [recent, setRecent] = useState<HomeRecentItem[]>(initialRecent ?? []);

  useEffect(() => {
    if (initialStatus === undefined) call("get_status").then(setStatus, () => {});
    if (initialVoice === undefined) call("voice_status").then(setVoice, () => {});
    if (initialFace === undefined) call("face_get").then(setFace, () => {});
    let live = true;
    let off: (() => void) | undefined;
    void onFace((next) => {
      if (live) setFace(next);
    }).then((fn) => {
      if (live) off = fn;
      else fn();
    }, () => {});
    return () => {
      live = false;
      off?.();
    };
  }, [initialStatus, initialVoice, initialFace]);

  // DESIGN §10.4: the last requests of this run, from the memory of the agent.
  useEffect(() => {
    if (initialRecent !== undefined) return;
    let live = true;
    let off: (() => void) | undefined;
    const load = () =>
      void call("voice_recent").then((list) => {
        if (live) setRecent(list.map(toRecentItem));
      }, () => {});
    load();
    void listen("voice_recent_changed", load).then((fn) => {
      if (live) off = fn;
      else fn();
    }, () => {});
    return () => {
      live = false;
      off?.();
    };
  }, [initialRecent]);

  const resolvedTheme: "light" | "dark" =
    theme ?? (typeof document !== "undefined" && document.documentElement.dataset.windowTheme === "light" ? "light" : "dark");

  const mode = resolveHeroMode(voice, face);
  const ringState = ringStateForHero(mode, face);
  const downloadRatio =
    voice?.progress && voice.progress.total > 0 ? voice.progress.done / voice.progress.total : undefined;
  const progress = mode === "downloading" ? (downloadRatio ?? face?.progress) : face?.progress;
  const greetingKey = greetingKeyForHour(new Date().getHours());

  const examples = useMemo(() => {
    const pool = t("voice.home_examples")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    return pool.slice(0, 6);
  }, []);

  const hotkey = (voice?.hotkey?.length ? voice.hotkey : ["Ctrl", "Alt", "Space"]).map(
    (k) => k.charAt(0).toUpperCase() + k.slice(1),
  );

  const onHeroAction = () => {
    if (mode === "no_mic") {
      void call("open_sound_settings").catch(() => onNavigate?.("voice"));
      return;
    }
    void runHeroAction(mode, setVoice);
  };

  const firstClient = status?.clients?.[0];
  const phoneTileValue = firstClient
    ? `${firstClient.name} · ${t("home.tile.phone_online")}`
    : t("home.tile.phone_connect");

  const activeLang = locale() as Language;
  const langName = LANGUAGE_NAMES[activeLang] ?? activeLang.toUpperCase();
  const modelName =
    voice?.model === "light"
      ? t("voice.model_light")
      : voice?.model === "9b"
        ? t("voice.model_9b")
        : t("voice.model_standard");

  // T54.4: the mode "commands" says what runs instead of the AI model.
  const commandsOnly = voice?.mode === "commands" || (voice?.mode === undefined && voice?.commandsOnly === true);
  const voiceTileValue = voice?.model && commandsOnly && voice.state !== "off"
    ? t(voice.accurateStt ? "home.tile.voice_commands_accurate" : "home.tile.voice_commands_light")
    : voice?.model
    ? `${modelName} · ${langName}`
    : t(`home.state.${mode === "ready" ? "ready" : mode === "off" ? "off" : mode === "no_mic" ? "no_mic" : "no_model"}`);

  const updateTileValue = status?.version
    ? `${status.version} · ${updates?.status?.available ? t("home.tile.update") : t("home.tile.latest")}`
    : updates?.status?.available
      ? t("home.tile.update")
      : t("home.tile.latest");

  return (
    <div id="home-page" className="home-page">
      {/* 1. Greeting + Live 160 px Ring */}
      <section className="home-hero">
        <div className="home-hero-ring">
          <RingFace
            state={ringState}
            variant="mini"
            theme={resolvedTheme}
            size={160}
            progress={progress}
            level={face?.level}
          />
        </div>
        <div className="home-hero-copy">
          <h1 className="home-greeting">{t(greetingKey)}</h1>
          <div className="home-state-row">
            {mode === "ready" && (
              <>
                <span>{t("home.state.ready")}</span>
                <Keycaps keys={hotkey} />
              </>
            )}
            {mode === "off" && <span>{t("home.state.off")}</span>}
            {(mode === "no_model" || mode === "downloading") && <span>{t("home.state.no_model")}</span>}
            {mode === "waking" && <span>{t("home.state.waking")}</span>}
            {mode === "no_mic" && <span>{t("home.state.no_mic")}</span>}
          </div>
          {mode !== "waking" && mode !== "downloading" && (
            <Button variant="primary" onClick={onHeroAction}>
              {mode === "ready" && t("home.cta.talk")}
              {mode === "off" && t("home.cta.enable")}
              {mode === "no_model" && t("home.cta.download")}
              {mode === "no_mic" && t("home.cta.sound")}
            </Button>
          )}
        </div>
      </section>

      {/* 2. Try saying (6 chips, non-clickable + All commands) */}
      <section className="home-card">
        <div className="home-card-head">
          <h2 className="home-card-title">{t("home.try.title")}</h2>
          <Button variant="secondary" onClick={() => onNavigate?.("commands")}>
            {t("home.try.all")}
          </Button>
        </div>
        <div className="home-chips">
          {examples.map((ex) => (
            <span key={ex} className="home-chip">
              {ex}
            </span>
          ))}
        </div>
      </section>

      {/* 3. Recent (up to 5 items from memory) */}
      <section className="home-card">
        <div className="home-card-head">
          <h2 className="home-card-title">{t("home.recent.title")}</h2>
        </div>
        {recent.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("home.recent.empty")}
          </p>
        ) : (
          <ul className="home-recent-list">
            {recent.slice(0, 5).map((item) => (
              <li key={item.id} className="home-recent-item">
                <span className="home-recent-text">{item.heard}</span>
                <span className="home-recent-meta">
                  <span className={`home-recent-icon ${item.outcome}`} aria-hidden="true">
                    <PhIcon name={item.outcome === "ok" ? "check" : item.outcome === "fail" ? "x" : "question"} size={14} />
                  </span>
                  <span>{item.time}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Three status tiles (88 px height, clickable) */}
      <section className="home-tiles">
        <button type="button" className="home-tile" onClick={() => onNavigate?.("phone")}>
          <div className="home-tile-top">
            <span>{t("home.tile.phone")}</span>
            <PhIcon name="device-mobile" size={16} />
          </div>
          <div className="home-tile-value">{phoneTileValue}</div>
        </button>
        <button type="button" className="home-tile" onClick={() => onNavigate?.("voice")}>
          <div className="home-tile-top">
            <span>{t("home.tile.voice")}</span>
            <PhIcon name="microphone" size={16} />
          </div>
          <div className="home-tile-value">{voiceTileValue}</div>
        </button>
        <button type="button" className="home-tile" onClick={() => onNavigate?.("about")}>
          <div className="home-tile-top">
            <span>{t("home.tile.updates")}</span>
            <PhIcon name="info" size={16} />
          </div>
          <div className="home-tile-value">{updateTileValue}</div>
        </button>
      </section>
    </div>
  );
}
