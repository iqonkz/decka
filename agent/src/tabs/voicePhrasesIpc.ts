import { invoke } from "@tauri-apps/api/core";

export interface UnheardPhrase {
  at: string;
  lang: string;
  heard: string;
}

export interface VoiceCommandChoice {
  path: "fast" | "ai";
  text: string;
  group: string;
}

export interface PhrasesInfo {
  on: boolean;
  files: number;
  bytes: number;
}

export function fetchUnheardPhrases(): Promise<UnheardPhrase[]> {
  return invoke<UnheardPhrase[]>("voice_unheard");
}

export function teachUnheardPhrase(args: { at: string; meant: string }): Promise<void> {
  return invoke<void>("voice_teach", args);
}

export function searchVoiceCommands(args: { query?: string }): Promise<VoiceCommandChoice[]> {
  return invoke<VoiceCommandChoice[]>("voice_commands", args);
}

export function fetchPhrasesInfo(): Promise<PhrasesInfo> {
  return invoke<PhrasesInfo>("voice_phrases_info");
}

export function openPhrasesDir(): Promise<void> {
  return invoke<void>("voice_phrases_open");
}

export function clearPhrasesJournal(): Promise<void> {
  return invoke<void>("voice_phrases_clear");
}
