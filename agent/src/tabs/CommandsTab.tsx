import { useEffect, useMemo, useState } from "react";
import { locale, t } from "@decka/shared";
import PhIcon from "../ui/PhIcon";
import SearchField from "../ui/SearchField";
import { PageHeader } from "../ui/SettingsGroup";
import { getExamplesForCategory, VOICE_HELP_CATEGORIES, VOICE_HELP_TABLES } from "./VoiceHelp";
import { searchVoiceCommands } from "./voicePhrasesIpc";

/** DESIGN §10.5: full-screen voice command directory ("Commands"). */
export default function CommandsTab({ initialPaths }: { initialPaths?: Record<string, "fast" | "ai"> }) {
  const [query, setQuery] = useState("");
  // The badge of a phrase is what the PC says about its command (`voice_commands.path`).
  const [paths, setPaths] = useState<Record<string, "fast" | "ai">>(initialPaths ?? {});

  useEffect(() => {
    if (initialPaths !== undefined) return;
    searchVoiceCommands({}).then(
      (list) => setPaths(Object.fromEntries(list.map((c) => [c.group, c.path]))),
      () => {},
    );
  }, [initialPaths]);

  const currentLang = locale();
  const table = VOICE_HELP_TABLES[currentLang] ?? VOICE_HELP_TABLES.en!;
  const q = query.trim().toLowerCase();

  const groups = useMemo(() => {
    return VOICE_HELP_CATEGORIES.map((cat) => {
      const seen = new Set<string>();
      const allExamples = cat.tools.flatMap((tool) =>
        getExamplesForCategory(table, [tool], 99)
          .filter((text) => !seen.has(text) && seen.add(text))
          .map((text) => ({ text, isInstant: paths[tool] !== "ai" })),
      );
      const filtered = q
        ? allExamples.filter((ex) => ex.text.toLowerCase().includes(q) || t(cat.titleKey).toLowerCase().includes(q))
        : allExamples;
      return { cat, examples: filtered };
    }).filter((g) => g.examples.length > 0);
  }, [table, q, paths]);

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
    </div>
  );
}
