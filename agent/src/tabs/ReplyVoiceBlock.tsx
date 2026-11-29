import { useEffect, useMemo, useState } from "react";
import { getLanguage, LANGUAGE_NAMES, t, type Language } from "@decka/shared";
import { invoke } from "@tauri-apps/api/core";
import Banner from "../ui/Banner";
import Button from "../ui/Button";
import Segmented from "../ui/Segmented";
import Select from "../ui/Select";
import { Group, Row, SectionHeader } from "../ui/SettingsGroup";

/** The speed of speech in percent of the normal one, as the PC keeps it (`voice_set`). */
export const MIN_SPEECH_PERCENT = 80;
export const MAX_SPEECH_PERCENT = 130;
export const DEFAULT_SPEECH_PERCENT = 105;
const STEP = 5;
const ESPEAK_SOURCE_URL = "https://github.com/espeak-ng/espeak-ng";

export type ReplyVoiceEngine = "piper" | "windows";

export interface ReplyVoiceEntry {
  id: string;
  lang: string;
  name: string;
  sizeMb: number;
  installed: boolean;
}

export interface ReplyVoiceState {
  engine: ReplyVoiceEngine;
  /** Voices from the PC manifest via IPC (never hardcoded in the UI). */
  voices: ReplyVoiceEntry[];
  selectedByLang: Record<string, string>;
  espeakInstalled: boolean;
  downloadingId?: string | null;
  downloadPct?: number | null;
}

export interface ReplyVoiceBlockProps {
  percent: number;
  onChange: (percent: number) => void;
  /** "Answer aloud" is on: a missing neural voice of the interface language is then offered. */
  speak?: boolean;
  /** Deterministic state for unit tests and visual previews. */
  initialState?: ReplyVoiceState;
}

const EMPTY_STATE: ReplyVoiceState = {
  engine: "windows",
  voices: [],
  selectedByLang: {},
  espeakInstalled: false,
};

/** T33.1b: reply voice engine (Piper / Windows), per-language manifest voice picker, and speech speed (0.80-1.30). */
export default function ReplyVoiceBlock({ percent, onChange, speak, initialState }: ReplyVoiceBlockProps) {
  // The slider moves at once; the PC is told when it is let go.
  const [shown, setShown] = useState(percent);
  useEffect(() => setShown(percent), [percent]);
  const saveSpeed = () => {
    if (shown !== percent) onChange(shown);
  };

  const [state, setState] = useState<ReplyVoiceState>(initialState ?? EMPTY_STATE);
  const [activeLang, setActiveLang] = useState<string>(() => {
    const mine = getLanguage();
    return initialState && !initialState.voices.some((v) => v.lang === mine) ? (initialState.voices[0]?.lang ?? mine) : mine;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialState) {
      setState(initialState);
      if (initialState.voices.length > 0 && !initialState.voices.some((v) => v.lang === activeLang)) {
        setActiveLang(initialState.voices[0]!.lang);
      }
      return;
    }
    let alive = true;
    invoke<ReplyVoiceState>("reply_voice_get").then(
      (res) => {
        if (!alive || !res) return;
        setState(res);
        if (res.voices.length > 0 && !res.voices.some((v) => v.lang === activeLang)) {
          setActiveLang(res.voices[0]!.lang);
        }
      },
      (err) => {
        if (alive) setError(String(err));
      },
    );
    return () => {
      alive = false;
    };
  }, [initialState]);

  const languages = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const v of state.voices) {
      if (!seen.has(v.lang)) {
        seen.add(v.lang);
        list.push(v.lang);
      }
    }
    return list;
  }, [state.voices]);

  const currentLang = languages.includes(activeLang) ? activeLang : (languages[0] ?? activeLang);
  const voicesForLang = useMemo(() => state.voices.filter((v) => v.lang === currentLang), [state.voices, currentLang]);
  const selectedId = state.selectedByLang[currentLang] ?? voicesForLang[0]?.id ?? "";
  const activeVoice = voicesForLang.find((v) => v.id === selectedId) ?? voicesForLang[0];

  // While a download runs, the PC is asked how far it is.
  const [fetching, setFetching] = useState<string | null>(null);
  useEffect(() => {
    if (!fetching) return;
    const timer = window.setInterval(() => {
      invoke<ReplyVoiceState>("reply_voice_get").then(
        (res) => res && setState(res),
        () => {},
      );
    }, 700);
    return () => window.clearInterval(timer);
  }, [fetching]);
  const download = (id: string) => {
    setFetching(id);
    void runIpc("reply_voice_download", { id }).finally(() => setFetching(null));
  };
  const downloading = fetching ?? state.downloadingId ?? null;

  // T33.1: with "answer aloud" on, the voice of the language of the interface is offered while none of it is there.
  const ofInterface = state.voices.filter((v) => v.lang === getLanguage());
  const offered = speak && state.engine === "piper" && !ofInterface.some((v) => v.installed) ? ofInterface[0] : undefined;

  async function runIpc<T>(cmd: string, args?: Record<string, unknown>, applyState = true): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      const res = await invoke<T>(cmd, args);
      if (applyState && res && typeof res === "object" && "engine" in res) {
        setState(res as unknown as ReplyVoiceState);
      }
      return res;
    } catch (err) {
      setError(String(err));
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="voice-reply-voice" style={{ marginTop: 28 }}>
      <SectionHeader title={t("m33.reply_voice_title")} />
      {error && <Banner kind="error">{error}</Banner>}
      {offered && (
        <Banner kind="info">
          <span>{t("m33.offer_download", { language: LANGUAGE_NAMES[getLanguage()], mb: offered.sizeMb })}</span>{" "}
          <Button variant="primary" disabled={downloading !== null} onClick={() => download(offered.id)}>
            {downloading === offered.id ? t("m33.downloading", { pct: state.downloadPct ?? 0 }) : t("m33.download")}
          </Button>
        </Banner>
      )}
      <Group>
        <Row id="section-reply-engine" title={t("m33.engine_label")} icon="speaker-high">
          <Segmented<ReplyVoiceEngine>
            aria-label={t("m33.engine_label")}
            value={state.engine}
            options={[
              { value: "piper", label: t("m33.engine_piper") },
              { value: "windows", label: t("m33.engine_windows") },
            ]}
            onChange={(engine) => {
              const prev = state.engine;
              setState((s) => ({ ...s, engine }));
              if (!initialState) {
                void runIpc<ReplyVoiceState>("reply_voice_set_engine", { engine }).then((res) => {
                  if (!res) setState((s) => ({ ...s, engine: prev }));
                });
              }
            }}
          />
        </Row>

        {state.engine === "piper" ? (
          <>
            {!state.espeakInstalled && (
              <Row id="section-reply-espeak" title={t("m33.espeak_notice")} icon="info">
                <a
                  href={ESPEAK_SOURCE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "var(--accent)", fontSize: "var(--fs-sm)", fontWeight: 500 }}
                >
                  {t("m33.espeak_source")}
                </a>
              </Row>
            )}

            {voicesForLang.length === 0 ? (
              <Row title={t("m33.voice_pick")} description={t("m33.no_voices")} />
            ) : (
              <>
                <Row id="section-reply-lang" title={t("m33.voice_lang")}>
                  <Select
                    aria-label={t("m33.voice_lang")}
                    value={currentLang}
                    options={languages.map((code) => ({
                      value: code,
                      label: LANGUAGE_NAMES[code as Language] ?? code.toUpperCase(),
                    }))}
                    onChange={(lang) => setActiveLang(lang)}
                  />
                </Row>

                <Row
                  id="section-reply-voice-pick"
                  title={t("m33.voice_pick")}
                  description={activeVoice ? t("m33.voice_size", { mb: activeVoice.sizeMb }) : undefined}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Select
                      aria-label={t("m33.voice_pick")}
                      value={activeVoice?.id ?? ""}
                      options={voicesForLang.map((v) => ({
                        value: v.id,
                        label: `${v.name} (${t("m33.voice_size", { mb: v.sizeMb })})`,
                      }))}
                      onChange={(id) => {
                        setState((s) => ({ ...s, selectedByLang: { ...s.selectedByLang, [currentLang]: id } }));
                        if (!initialState) void runIpc("reply_voice_select", { lang: currentLang, id });
                      }}
                    />

                    {activeVoice && !activeVoice.installed && (
                      <Button
                        variant="primary"
                        disabled={busy || downloading !== null}
                        onClick={() => download(activeVoice.id)}
                      >
                        {downloading === activeVoice.id
                          ? t("m33.downloading", { pct: state.downloadPct ?? 0 })
                          : t("m33.download")}
                      </Button>
                    )}

                    {activeVoice && (
                      <Button
                        disabled={busy || !activeVoice.installed}
                        onClick={() => void runIpc("reply_voice_preview", { id: activeVoice.id }, false)}
                      >
                        {t("m33.preview")}
                      </Button>
                    )}

                    {activeVoice?.installed && (
                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() => void runIpc("reply_voice_remove", { id: activeVoice.id })}
                      >
                        {t("m33.remove")}
                      </Button>
                    )}
                  </div>
                </Row>
              </>
            )}
          </>
        ) : (
          <Row title={t("m33.engine_windows")} description={t("m33.engine_windows_hint")} />
        )}

        <Row
          id="section-reply-speed"
          title={t("m33.speed_label")}
          description={
            percent !== DEFAULT_SPEECH_PERCENT ? (
              <button
                type="button"
                onClick={() => onChange(DEFAULT_SPEECH_PERCENT)}
                style={{ background: "none", border: 0, padding: 0, color: "var(--accent)", cursor: "pointer", font: "inherit", fontSize: "var(--font-xs)" }}
              >
                {t("m33.speed_reset")}
              </button>
            ) : undefined
          }
          icon="gauge"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input
              type="range"
              aria-label={t("m33.speed_label")}
              min={MIN_SPEECH_PERCENT}
              max={MAX_SPEECH_PERCENT}
              step={STEP}
              value={shown}
              onChange={(e) => setShown(Number(e.target.value))}
              onPointerUp={saveSpeed}
              onKeyUp={saveSpeed}
              onBlur={saveSpeed}
              style={{ accentColor: "var(--accent)" }}
            />
            <span style={{ fontSize: "var(--font-sm)", fontVariantNumeric: "tabular-nums", minWidth: 44, textAlign: "right", color: "var(--text-muted)" }}>
              {(shown / 100).toFixed(2)}×
            </span>
          </div>
        </Row>
      </Group>
    </div>
  );
}
