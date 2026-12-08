import { useMemo, useState } from "react";
import { locale, t } from "@decka/shared";
import PhIcon from "../ui/PhIcon";
import SearchField from "../ui/SearchField";
import { Group, PageHeader, Row, SectionHeader } from "../ui/SettingsGroup";
import { getExamplesForCategory, VOICE_HELP_CATEGORIES, VOICE_HELP_TABLES } from "./VoiceHelp";

export interface CorrectionEntry {
  id: string;
  heard: string;
  target: string;
}

const INSTANT_TOOLS = new Set([
  "edit_keys",
  "browser",
  "window",
  "show_desktop",
  "switch_app",
  "open_app",
  "close_app",
  "brightness",
  "screen_record",
  "screenshot",
  "system_theme",
  "timer",
  "system",
  "open_system",
  "open_site",
  "media",
  "volume",
  "lyrics_window",
  "mic",
  "info",
  "desktop",
  "audio_device",
  "app_volume",
  "alarm",
  "stopwatch",
  "convert",
]);

/** DESIGN §10.5: full-screen voice command directory ("Commands") + My phrases. */
export default function CommandsTab({ initialCorrections = [] }: { initialCorrections?: CorrectionEntry[] }) {
  const [query, setQuery] = useState("");
  const [corrections, setCorrections] = useState<CorrectionEntry[]>(initialCorrections);

  const currentLang = locale();
  const table = VOICE_HELP_TABLES[currentLang] ?? VOICE_HELP_TABLES.en!;
  const q = query.trim().toLowerCase();

  const groups = useMemo(() => {
    return VOICE_HELP_CATEGORIES.map((cat) => {
      const allExamples = getExamplesForCategory(table, cat.tools, 99).map((text) => {
        const matchedTool = cat.tools.find((tool) =>
          table.intents.some((intent) => intent.tool === tool),
        );
        const isInstant = matchedTool ? INSTANT_TOOLS.has(matchedTool) : true;
        return { text, isInstant };
      });
      const filtered = q
        ? allExamples.filter((ex) => ex.text.toLowerCase().includes(q) || t(cat.titleKey).toLowerCase().includes(q))
        : allExamples;
      return { cat, examples: filtered };
    }).filter((g) => g.examples.length > 0);
  }, [table, q]);

  return (
    <div className="commands-page">
      <PageHeader title={t("sidebar.item.commands")} subtitle={t("voice.what_i_can_do")} />

      <div style={{ maxWidth: 340, marginBottom: 18 }}>
        <SearchField value={query} onChange={setQuery} placeholder={t("commands.search")} />
      </div>

      <div className="voice-help-grid">
        {groups.map(({ cat, examples }) => (
          <div key={cat.id} className="card voice-help-card">
            <h4>{t(cat.titleKey)}</h4>
            <ul className="voice-examples-list">
              {examples.map((ex) => (
                <li key={ex.text} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span className="phrase-chip">{ex.text}</span>
                  <span
                    className="muted"
                    title={ex.isInstant ? t("commands.instant_hint") : t("commands.ai_hint")}
                    aria-label={ex.isInstant ? t("commands.instant_hint") : t("commands.ai_hint")}
                    style={{ display: "inline-flex", flexShrink: 0 }}
                  >
                    <PhIcon name={ex.isInstant ? "lightning" : "sparkle"} size={14} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <SectionHeader title={t("commands.my_phrases")} />
      <Group>
        {corrections.length === 0 ? (
          <Row title={t("commands.my_phrases_empty")} />
        ) : (
          corrections.map((c) => (
            <Row key={c.id} title={`${c.heard} → ${c.target}`}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCorrections((prev) => prev.filter((x) => x.id !== c.id))}
                aria-label={t("item.clear")}
              >
                <PhIcon name="trash" size={14} />
              </button>
            </Row>
          ))
        )}
      </Group>
    </div>
  );
}
