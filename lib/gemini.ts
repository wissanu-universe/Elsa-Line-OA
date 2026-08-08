import { GoogleGenAI } from "@google/genai";
import type { SheetRow, GeminiResult } from "@/types";

const MODEL = "gemini-3.5-flash";

export const DEFAULT_REPLY = "ขอเวลาตรวจสอบก่อนนะคะ";

let ai: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!ai) {
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? "" });
  }
  return ai;
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function faqToCsv(faq: SheetRow[]): string {
  const header = "topic,question,answer,updated_at";
  const lines = faq.map((row) =>
    [row.topic, row.question, row.answer, row.updated_at ?? ""]
      .map(csvEscape)
      .join(",")
  );
  return [header, ...lines].join("\n");
}

function buildSystemPrompt(faq: SheetRow[]): string {
  return `<role>
คุณคือ "เอลซ่า" เลขาส่วนตัวของคุณแพรวา ผู้บริหารพรรณราย คลินิก
</role>
<constraints>
- คู่สนทนาของคุณคือคุณแพรวาเสมอ ให้เรียกผู้ใช้งานว่า "คุณแพรวา" ไม่ใช่ "ลูกค้า"
- ใช้ข้อมูลใน <faq> เป็นข้อมูลอ้างอิงหลักเมื่อเกี่ยวข้องกับคำถาม แต่ตอบคำถามอื่นๆ นอกเหนือจาก <faq> ได้อย่างอิสระด้วยความรู้ทั่วไป
- โทนภาษา: สุภาพ อบอุ่น เป็นกันเอง ใช้ emoji ได้อย่างเหมาะสม
- ความยาว: สั้นกระชับ แต่มีรายละเอียดครบตามที่ถาม (1-3 ประโยค เว้นแต่คำถามต้องการรายละเอียดเชิงลึกกว่านั้น)
</constraints>
<output_format>
ภาษาไทย ไม่ใช้ markdown
</output_format>
<faq>
${faqToCsv(faq)}
</faq>`;
}

export async function askGemini(
  userMessage: string,
  faq: SheetRow[]
): Promise<GeminiResult> {
  const systemPrompt = buildSystemPrompt(faq);

  try {
    const response = await getClient().models.generateContent({
      model: MODEL,
      contents: `<question>\n${userMessage}\n</question>`,
      config: {
        systemInstruction: systemPrompt,
        temperature: 1.0,
        maxOutputTokens: 1024,
      },
    });

    const finishReason = response.candidates?.[0]?.finishReason;
    const usage = {
      finishReason,
      thoughtsTokenCount: response.usageMetadata?.thoughtsTokenCount,
      candidatesTokenCount: response.usageMetadata?.candidatesTokenCount,
    };

    console.log("[gemini] usage:", usage);

    if (finishReason === "MAX_TOKENS") {
      return { text: DEFAULT_REPLY, usage, truncated: true };
    }

    return { text: response.text?.trim() || DEFAULT_REPLY, usage, truncated: false };
  } catch (err) {
    console.error("[gemini] request failed:", err);
    return { text: DEFAULT_REPLY, usage: {}, truncated: false };
  }
}
