import { NextRequest, NextResponse } from "next/server";
import type { webhook } from "@line/bot-sdk";
import { verifySignature, replyText } from "@/lib/line";
import { getFaqData } from "@/lib/sheet";
import { askGemini, DEFAULT_REPLY } from "@/lib/gemini";

export const runtime = "nodejs";

const GEMINI_TIMEOUT_MS = 8000;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

async function handleTextMessageEvent(event: webhook.MessageEvent): Promise<void> {
  const { replyToken, message } = event;
  if (!replyToken || message.type !== "text") return;

  const replyMessageText = await withTimeout(
    (async () => {
      const faq = await getFaqData();
      const result = await askGemini(message.text, faq);
      return result.text;
    })(),
    GEMINI_TIMEOUT_MS,
    DEFAULT_REPLY
  );

  try {
    await replyText(replyToken, replyMessageText);
  } catch (err) {
    console.error("[line-webhook] failed to reply:", err);
  }
}

export async function POST(req: NextRequest) {
  const channelSecret = process.env.LINE_CHANNEL_SECRET ?? "";
  const signature = req.headers.get("x-line-signature") ?? "";
  const rawBody = await req.text();

  if (!verifySignature(rawBody, signature, channelSecret)) {
    return new NextResponse(null, { status: 401 });
  }

  let body: webhook.CallbackRequest;
  try {
    body = JSON.parse(rawBody);
  } catch (err) {
    console.error("[line-webhook] invalid JSON body:", err);
    return NextResponse.json({}, { status: 200 });
  }

  const events = body.events ?? [];
  const textMessageEvents = events.filter(
    (event): event is webhook.MessageEvent =>
      event.type === "message" && event.message.type === "text"
  );

  await Promise.allSettled(textMessageEvents.map(handleTextMessageEvent));

  return NextResponse.json({}, { status: 200 });
}
