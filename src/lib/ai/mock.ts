/**
 * Sorevya AI: FRONTEND MOCK.
 * Produces believable suggestions from templates so the UI can be built now.
 * Replace with POST /api/ai/* calls to the backend AI service, which strips
 * names, numbers and locations before calling the model and never sends images.
 */
import type { Member } from "../mock/data";

export type Tone = "Playful" | "Flirty" | "Witty" | "Respectful";
export const tones: Tone[] = ["Playful", "Flirty", "Witty", "Respectful"];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pick = <T,>(arr: T[], n: number, seed = Date.now()) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.abs(Math.floor(Math.sin(seed + i) * 10000)) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
};

export async function openers(m: Member, tone: Tone): Promise<string[]> {
  await wait(1300);
  const [i1, i2] = [m.interests[0]?.toLowerCase() ?? "life", m.interests[1]?.toLowerCase() ?? "weekends"];
  const p = m.prompts[0];
  const bank: Record<Tone, string[]> = {
    Playful: [
      `Okay, important question: what's the best ${i1} moment you've ever had? I'll judge accordingly 😄`,
      `I see ${i1} AND ${i2} on your profile. Are you secretly the most fun person in ${m.city}?`,
      p ? `"${p.a}" might be the best answer to "${p.q}" I've seen. Go on, tell me more.` : `Your profile made me smile. What's the story behind it?`,
      `Hi ${m.name}! Quick: ${i1} or ${i2} if you could only keep one?`,
    ],
    Flirty: [
      `Someone into ${i1} with that smile? I had to say hi 😉`,
      `I have a feeling you'd be dangerous company on a night out. Prove me right?`,
      `Hey ${m.name}, ${i2} for a first date or am I being too obvious?`,
      p ? `"${p.a}"… okay, you've got my attention.` : `You've got my attention. What are you doing this weekend?`,
    ],
    Witty: [
      `My friends say my ${i1} opinions are a red flag. Want to find out why?`,
      `I was going to open with a pun about ${i2}, but I'll save that for the second date.`,
      `Rating your profile: 10/10 for ${i1}, would chat again.`,
      p ? `"${p.q}"? Bold of you to set the bar that high with "${p.a}".` : `Your bio is suspiciously charming. Who wrote it?`,
    ],
    Respectful: [
      `Hi ${m.name}, I noticed we're both into ${i1}. What got you into it?`,
      `Your profile really stood out. I'd love to hear more about your love of ${i2}.`,
      p ? `I loved your answer to "${p.q}". What's the story there?` : `Hi! How's your week going so far?`,
      `Hello from not too far away! What does a perfect weekend in ${m.city} look like for you?`,
    ],
  };
  return pick(bank[tone], 3);
}

export async function replies(theirMessage: string, tone: Tone): Promise<string[]> {
  await wait(1100);
  const q = /\?\s*$/.test(theirMessage.trim());
  const bank: Record<Tone, string[]> = {
    Playful: [
      q ? "Ooh good question. Honest answer: yes, but I'll need a drink in hand to explain 😄" : "Haha okay, you win this round. What's next?",
      "That's either genius or chaos and I'm here for both.",
      "Right, you've earned a follow-up question: best night out you've ever had?",
    ],
    Flirty: [
      "Keep talking like that and I'll have to take you out to hear the rest 😉",
      q ? "I'll tell you… over a drink?" : "Okay, you're officially trouble. I like it.",
      "Smooth. Very smooth. Are you this charming in person?",
    ],
    Witty: [
      "I'll allow it. But I'm writing this down as evidence.",
      q ? "Asking the hard-hitting questions, I see. Short answer: absolutely." : "Ten points for creativity, minus two for that emoji.",
      "Bold claim. I'll need a live demonstration.",
    ],
    Respectful: [
      q ? "That's a great question. I'd say yes, and I'd love to hear your take too." : "I really like that. Tell me more?",
      "That sounds lovely. What do you usually get up to at the weekend?",
      "Thanks for sharing that. It's nice chatting with you.",
    ],
  };
  return pick(bank[tone], 3);
}

export async function bio(keywords: string[], tone: Tone): Promise<string> {
  await wait(1500);
  const k = keywords.length ? keywords : ["good food", "live music", "spontaneous weekends"];
  const list = k.length > 1 ? `${k.slice(0, -1).join(", ")} and ${k[k.length - 1]}` : k[0];
  const t: Record<Tone, string> = {
    Playful: `Powered by ${list}. Will absolutely challenge you to a rematch at anything. Looking for someone who says yes to last-minute plans 😄`,
    Flirty: `Into ${list}, and people who don't take life too seriously. Buy me a drink and I'll tell you my best story 😉`,
    Witty: `Professional enthusiast of ${list}. Amateur at everything else. Swipe responsibly.`,
    Respectful: `I love ${list}. I'm here to meet kind, curious people and see where good conversation leads.`,
  };
  return t[tone];
}

export type CoachResult = { score: number; verdict: "great" | "good" | "careful"; notes: string[]; improved: string };

export async function coach(message: string): Promise<CoachResult> {
  await wait(1200);
  const m = message.trim();
  const notes: string[] = [];
  let score = 85;
  const lower = m.toLowerCase();
  if (m.length < 8) {
    score -= 25;
    notes.push("Very short openers get fewer replies. Add something about them.");
  }
  if (/^(hi|hey|hello|hiya)[!. ]*$/i.test(m)) {
    score -= 20;
    notes.push("A plain 'hey' is easy to ignore. Ask a question about their profile.");
  }
  if (/(send (me )?(pics|photos|nudes)|show me|why (aren'?t|won'?t) you|answer me|u up)/.test(lower)) {
    score -= 45;
    notes.push("This could feel pushy. Let the other person set the pace, especially with photos.");
  }
  if (m.length > 12 && m === m.toUpperCase() && /[A-Z]/.test(m)) {
    score -= 15;
    notes.push("All caps can read as shouting.");
  }
  if (!/\?/.test(m)) {
    score -= 8;
    notes.push("Ending with a question makes it easy to reply.");
  }
  if ((m.match(/[😀-🙏🔥💋😍😘]/gu) ?? []).length > 3) {
    score -= 8;
    notes.push("Go easy on the emojis.");
  }
  if (!notes.length) notes.push("Warm, specific and easy to answer. Nice one!");
  score = Math.max(5, Math.min(100, score));
  const verdict = score >= 80 ? "great" : score >= 55 ? "good" : "careful";
  const improved =
    verdict === "great" ? m : "Hey! Your profile made me smile. What's the best thing you've done this month?";
  return { score, verdict, notes, improved };
}
