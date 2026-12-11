import { t } from "@decka/shared";
import { useState } from "react";
import { Ear, EarOff, Mic, MicOff, Music, Pause, Play, Settings, SkipBack, SkipForward, Video } from "lucide-react";
import Icon from "../Icon";
import RingFace from "../ring/RingFace";
import { formatWorkCaption, type RingState } from "../ring/ringModel";
import "./tray.css";

export interface TrayMiniAction {
  id: string;
  label: string;
  icon: string;
  active?: boolean;
}

export interface TrayMiniNextEvent {
  title: string;
  startTime: string;
  joinActionId?: string;
}

export interface TrayMiniPanelProps {
  theme?: "light" | "dark";
  track?: {
    title: string;
    artist?: string;
    art?: string;
    playing: boolean;
  } | null;
  volume?: number;
  muted?: boolean;
  micMuted?: boolean;
  favorites: TrayMiniAction[];
  nextEvent?: TrayMiniNextEvent | null;
  onMedia?: (op: "prev" | "play_pause" | "next") => void;
  onVolumeChange?: (pct: number) => void;
  onToggleMute?: () => void;
  onToggleMic?: () => void;
  onFavorite?: (actionId: string) => void;
  onJoinEvent?: (actionId: string) => void;
  onOpenSettings?: () => void;
  /** DESIGN §10.7: clicking the top ring triggers voice listening. */
  onVoiceClick?: () => void;
  /** DESIGN §10.7: clicking the reply box opens the island with the full answer. */
  onOpenIsland?: () => void;
  /** DESIGN §10.7: toggle wake-word listening or open Voice settings if wake model missing. */
  onToggleWake?: () => void;
  /** DESIGN §10.7: Yes/No confirm pills inside the 2-line reply field. */
  onConfirm?: (yes: boolean) => void;
  /** DESIGN §10.7: Turn voice on when voiceEnabled === false. */
  onEnableVoice?: () => void;
  /** DESIGN §10.7: state of voice & wake word. */
  voiceEnabled?: boolean;
  wakeEnabled?: boolean;
  /** DESIGN §10.7: heard/reply/confirm/error text shown in the 2-line reply box. */
  replyMode?: "idle" | "listen" | "think" | "reply" | "confirm" | "error" | "off";
  replyText?: string | null;
  /** T53.6: the part of the answer that is being read aloud now; the field shows it in place of the beginning. */
  replyPart?: string;
  /** T48.5 / T48.4: optional live Ring face state, progress, level, and caption. */
  faceState?: RingState;
  faceProgress?: number;
  faceLevel?: number;
  faceCaption?: string | null;
  /** What went wrong with the last button, in words. */
  error?: string;
}

/**
 * 320x420 Windows tray mini-panel (M32 T32.1b / T32.3): media player, volume + mic,
 * 6 favorite actions, upcoming calendar event, and Open settings button.
 */
export default function TrayMiniPanel({
  theme = "dark",
  track,
  volume = 0,
  muted = false,
  micMuted = false,
  favorites,
  nextEvent,
  onMedia,
  onVolumeChange,
  onToggleMute,
  onToggleMic,
  onFavorite,
  onJoinEvent,
  onOpenSettings,
  onVoiceClick,
  onOpenIsland,
  onToggleWake,
  onConfirm,
  onEnableVoice,
  voiceEnabled = true,
  wakeEnabled = true,
  replyMode,
  replyText,
  replyPart,
  faceState,
  faceProgress,
  faceLevel,
  faceCaption,
  error,
}: TrayMiniPanelProps) {
  const pct = Math.min(100, Math.max(0, Math.round(volume)));
  const shownFavs = favorites.slice(0, 6);
  const effectiveFaceState: RingState = !voiceEnabled ? "muted" : (faceState ?? (micMuted ? "muted" : "idle"));
  const effectiveReplyMode =
    replyMode ??
    (!voiceEnabled
      ? "off"
      : effectiveFaceState === "error"
        ? "error"
        : effectiveFaceState === "ask"
          ? "confirm"
          : effectiveFaceState === "listen" || effectiveFaceState === "think"
            ? effectiveFaceState
            : effectiveFaceState === "speak" || effectiveFaceState === "happy" || replyText
              ? "reply"
              : "idle");

  const defaultText =
    effectiveFaceState === "work"
      ? formatWorkCaption(t("ring.state.work"), faceProgress)
      : t("ring.idle_hint");
  const shownReply = replyText ?? faceCaption ?? defaultText;
  // A click opens the whole answer in the field; a new answer closes it again.
  const [opened, setOpened] = useState<string | null>(null);
  const full = opened === shownReply;
  const part = full ? undefined : replyPart;

  return (
    <div className="tray-mini" data-tray-theme={theme}>
      {/* DESIGN §10.7: Top row — 44 px live RingFace + 2-line reply field */}
      <div className="tray-top-row">
        <button
          type="button"
          className="tray-ring-btn"
          aria-label={t("home.cta.talk")}
          title={t("home.cta.talk")}
          onClick={onVoiceClick}
        >
          <RingFace
            state={effectiveFaceState}
            variant="mini"
            theme={theme}
            size={44}
            progress={faceProgress}
            level={faceLevel}
          />
        </button>

        {effectiveReplyMode === "off" ? (
          <div className="tray-reply-box is-interactive">
            <span className="tray-reply-line1 is-muted">{t("tray.voice_off")}</span>
            <button type="button" className="tray-pill-btn" onClick={onEnableVoice}>
              {t("tray.voice_enable")}
            </button>
          </div>
        ) : effectiveReplyMode === "confirm" ? (
          <div className="tray-reply-box is-interactive">
            <span className="tray-reply-line1" title={shownReply}>
              {shownReply}
            </span>
            <div className="tray-confirm-pills">
              <button type="button" className="tray-pill-btn primary" onClick={() => onConfirm?.(true)}>
                {t("voice.yes")}
              </button>
              <button type="button" className="tray-pill-btn" onClick={() => onConfirm?.(false)}>
                {t("voice.no")}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={`tray-reply-box is-${effectiveReplyMode}${full ? " is-full" : ""}`}
            title={shownReply}
            onClick={() => {
              setOpened(full ? null : shownReply);
              onOpenIsland?.();
            }}
          >
            <span key={part ?? ""} className={part ? "tray-reply-clamp tray-spoken" : "tray-reply-clamp"}>{part ?? shownReply}</span>
          </button>
        )}
      </div>

      {/* Player */}
      <div className="tray-card tray-player">
        {track?.art ? (
          <img className="tray-art" src={track.art} alt="" width={40} height={40} />
        ) : (
          <div className="tray-art tray-art-empty" aria-hidden="true">
            <Music size={18} strokeWidth={1.75} />
          </div>
        )}
        <div className="tray-track-copy">
          <div className="tray-track-title">{track?.title ?? "—"}</div>
          {track?.artist && <div className="tray-track-artist">{track.artist}</div>}
        </div>
        <div className="tray-media-btns">
          <button type="button" className="tray-icon-btn" aria-label={t("preset.prev")} onClick={() => onMedia?.("prev")}>
            <SkipBack size={15} strokeWidth={1.75} />
          </button>
          <button type="button" className="tray-icon-btn primary" aria-label={t("preset.play_pause")} onClick={() => onMedia?.("play_pause")}>
            {track?.playing ? <Pause size={15} strokeWidth={1.75} /> : <Play size={15} strokeWidth={1.75} />}
          </button>
          <button type="button" className="tray-icon-btn" aria-label={t("preset.next")} onClick={() => onMedia?.("next")}>
            <SkipForward size={15} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Sound row: [Volume] [Mic On/Off] [Ear Wake] [Settings] */}
      <div className="tray-card tray-audio-row">
        <button
          type="button"
          className="tray-vol-track"
          aria-label={t("widget_name.volume")}
          onClick={() => onToggleMute?.()}
        >
          <span className="tray-vol-fill" style={{ width: `${muted ? 0 : pct}%` }} />
          <span className="tray-vol-label">{t("widget_name.volume")}</span>
          <span className="tray-vol-pct">{pct}%</span>
        </button>
        {onVolumeChange && (
          <input
            className="tray-vol-range"
            type="range"
            min={0}
            max={100}
            value={pct}
            aria-label={t("widget_name.volume")}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
          />
        )}
        <button
          type="button"
          className={`tray-mic-btn${micMuted ? " is-muted" : " is-live"}`}
          onClick={() => onToggleMic?.()}
        >
          {micMuted ? <MicOff size={15} strokeWidth={1.75} /> : <Mic size={15} strokeWidth={1.75} />}
          <span>{micMuted ? t("tray.mic_off") : t("tray.mic_on")}</span>
        </button>
        <button
          type="button"
          className={`tray-sq-btn${wakeEnabled ? " is-wake-on" : " is-wake-off"}`}
          aria-label={wakeEnabled ? t("tray.wake_on") : t("tray.wake_off")}
          title={wakeEnabled ? t("tray.wake_on") : t("tray.wake_off")}
          onClick={() => onToggleWake?.()}
        >
          {wakeEnabled ? <Ear size={16} strokeWidth={1.75} /> : <EarOff size={16} strokeWidth={1.75} />}
        </button>
        <button
          type="button"
          className="tray-sq-btn"
          aria-label={t("m32.tray_open_settings")}
          title={t("m32.tray_open_settings")}
          onClick={() => onOpenSettings?.()}
        >
          <Settings size={16} strokeWidth={1.75} />
        </button>
      </div>

      {/* 6 Favorite Actions */}
      <div className="tray-card tray-favs-card">
        <div className="tray-sec-title">{t("m32.tray_favorites")}</div>
        <div className="tray-favs-grid">
          {shownFavs.map((act) => (
            <button
              key={act.id}
              type="button"
              className={`tray-fav-btn${act.active ? " active" : ""}`}
              onClick={() => onFavorite?.(act.id)}
            >
              <Icon icon={act.icon} size={16} />
              <span className="tray-fav-label">{act.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Calendar */}
      <div className="tray-card tray-cal-card">
        {nextEvent ? (
          <>
            <div className="tray-cal-meta">
              <span className="tray-cal-time">{nextEvent.startTime}</span>
              <span className="tray-cal-title">{nextEvent.title}</span>
            </div>
            {nextEvent.joinActionId && (
              <button type="button" className="tray-join-btn" onClick={() => onJoinEvent?.(nextEvent.joinActionId!)}>
                <Video size={13} strokeWidth={1.75} />
                <span>{t("m32.cal_join")}</span>
              </button>
            )}
          </>
        ) : (
          <span className="tray-cal-empty">{t("m32.cal_empty")}</span>
        )}
      </div>

      {error && (
        <div className="tray-error" role="alert" title={error}>
          {error}
        </div>
      )}
    </div>
  );
}
