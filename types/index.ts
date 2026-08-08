export interface SheetRow {
  topic: string;
  question: string;
  answer: string;
  updated_at?: string;
}

export interface GeminiUsage {
  finishReason?: string;
  thoughtsTokenCount?: number;
  candidatesTokenCount?: number;
}

export interface GeminiResult {
  text: string;
  usage: GeminiUsage;
  truncated: boolean;
}
