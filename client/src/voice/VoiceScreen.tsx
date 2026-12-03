import { X, Square } from "lucide-react";
import { t, tVoice } from "@decka/shared";
import { RingFace, type RingState } from "@decka/ui";
import { confirmVoice, type VoiceInfo } from "./api";

export interface DerivedPhoneVoice {
  ringState: RingState;
  caption: string;
  heard?: string;
  isListening: boolean;
  isConfirm: boolean;
}

/** Maps current `VoiceInfo` + local phone recording state into `RingFace` state and localized caption. */
export function ringStateFromVoice(
  voice: VoiceInfo | null,
  opts: { recording: boolean; night?: boolean },
): DerivedPhoneVoice {
  if (opts.recording || voice?.state === "listening") {
    return {
      ringState: "listen",
      caption: voice?.heard || t("ring.state.listen"),
      isListening: true,
      isConfirm: false,
    };
  }
  if (voice?.state === "loading" || voice?.state === "recognizing" || voice?.state === "thinking") {
    return {
      ringState: "think",
      caption: t("ring.state.think"),
      heard: voice.heard,
      isListening: false,
      isConfirm: false,
    };
  }
  if (voice?.state === "confirm" || voice?.confirm) {
    const confirmText = tVoice(voice?.confirm?.key, voice?.confirm?.args, voice?.confirm?.text);
    return {
      ringState: "ask",
      caption: confirmText || t("ring.state.ask"),
      heard: voice?.heard,
      isListening: false,
      isConfirm: true,
    };
  }
  if (voice?.state === "error") {
    const errText = tVoice(voice.replyKey, voice.replyArgs, voice.reply);
    return {
      ringState: "error",
      caption: errText || t("ring.state.error"),
      heard: voice.heard,
      isListening: false,
      isConfirm: false,
    };
  }
  if (voice?.state === "done") {
    const reply = tVoice(voice.replyKey, voice.replyArgs, voice.reply);
    return {
      ringState: "happy",
      caption: reply || t("ring.state.happy"),
      heard: voice.heard,
      isListening: false,
      isConfirm: false,
    };
  }
  if (opts.night) {
    return {
      ringState: "sleep",
      caption: t("ring.state.sleep"),
      isListening: false,
      isConfirm: false,
    };
  }
  return {
    ringState: "idle",
    caption: t("ring.idle_hint"),
    isListening: false,
    isConfirm: false,
  };
}

export interface VoiceScreenProps {
  voice: VoiceInfo | null;
  recording: boolean;
  level: number;
  onStop: () => void;
  onClose: () => void;
}

/**
 * Full-screen phone voice assistant screen displaying "Кольцо" with touch reactions
 * (finger tracking, ring arc shudder, and idle double-tap joy) and localized bottom captions.
 */
export default function VoiceScreen({ voice, recording, level, onStop, onClose }: VoiceScreenProps) {
  const { ringState, caption, heard, isListening, isConfirm } = ringStateFromVoice(voice, { recording });

  return (
    <div className={`voice-screen${isListening || isConfirm ? " has-actions" : ""}`} role="dialog" aria-label={t("ring.aria")}>
      <button
        type="button"
        className="voice-screen-close"
        aria-label={t("ring.phone.close")}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <X size={20} strokeWidth={2} aria-hidden="true" />
      </button>

      {heard && <div className="voice-screen-heard">{heard}</div>}

      <RingFace state={ringState} variant="phone" level={level} caption={caption} interactive />

      {(isListening || isConfirm) && (
        <div
          className="voice-screen-actions"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {isListening && (
            <button
              type="button"
              className="pill-btn secondary voice-screen-stop"
              onClick={onStop}
            >
              <Square size={14} fill="currentColor" aria-hidden="true" />
              <span>{t("ring.phone.tap_stop")}</span>
            </button>
          )}
          {isConfirm && (
            <>
              <button type="button" className="pill-btn primary" onClick={() => confirmVoice(true)}>
                {t("voice.yes")}
              </button>
              <button type="button" className="pill-btn secondary" onClick={() => confirmVoice(false)}>
                {t("voice.no")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
