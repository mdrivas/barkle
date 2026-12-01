"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { api } from "~/trpc/react";
import { useProfileContext } from "~/app/components/ProfileProvider";
import { Instagram } from "~/app/components/icons";
import { instrumentSerif } from "~/lib/fonts";

// "A note from Matt" feedback ask, shown on the daily results screen.
// Rules: only once a player has finished 3+ daily games (counted from their saved
// scores, with a localStorage day count as a fallback), never again once sent,
// and "Maybe later" hides it for 30 days.
const FINISHED_DAYS_KEY = "barkle_finished_days";
const SENT_KEY = "barkle_creator_note_sent_2026";
const SNOOZE_KEY = "barkle_creator_note_snooze_until";
const MIN_FINISHED_DAYS = 3;
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
const INSTAGRAM_URL = "https://www.instagram.com/mattdrivas";

function readFinishedDays(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(FINISHED_DAYS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === "string") : [];
  } catch {
    return [];
  }
}

/** Records today as a finished day and returns how many distinct days are stored. */
function recordFinishedDay(): number {
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
  const days = readFinishedDays();
  if (!days.includes(today)) {
    days.push(today);
    localStorage.setItem(FINISHED_DAYS_KEY, JSON.stringify(days.slice(-30)));
  }
  return days.length;
}

function isSentOrSnoozed(): boolean {
  if (localStorage.getItem(SENT_KEY) === "true") return true;
  return Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now();
}

type Step = "collapsed" | "writing" | "sent";

export function CreatorNoteCard() {
  const { data: session } = useSession();
  const { tempId } = useProfileContext();
  const [localDays, setLocalDays] = useState(0);
  const [dismissed, setDismissed] = useState(true);
  const [step, setStep] = useState<Step>("collapsed");
  const [message, setMessage] = useState("");

  const submit = api.feedback.submit.useMutation({
    onSuccess: () => {
      localStorage.setItem(SENT_KEY, "true");
      setStep("sent");
    },
  });

  const finishedGames = api.score.getFinishedGamesCount.useQuery(
    { tempId },
    { enabled: !!tempId || !!session?.user },
  );

  useEffect(() => {
    setLocalDays(recordFinishedDay());
    setDismissed(isSentOrSnoozed());
  }, []);

  const playedEnough =
    Math.max(finishedGames.data ?? 0, localDays) >= MIN_FINISHED_DAYS;

  // Keep showing the thank-you after sending, even though "sent" is now stored.
  if (step !== "sent" && (dismissed || !playedEnough)) return null;

  const snooze = () => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    setDismissed(true);
  };

  const send = () => {
    const text = message.trim();
    if (!text) return;
    submit.mutate({ message: text, userId: session?.user?.id, tempId });
  };

  const avatar = (
    <div
      aria-hidden="true"
      className={`${instrumentSerif.className} flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-[#1f3b5c] text-2xl text-[#f6efdf]`}
    >
      M
    </div>
  );

  const instagramLink = (
    <a
      href={INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-[44px] items-center gap-1.5 self-center text-sm text-sky-300 hover:text-sky-200"
    >
      <Instagram className="h-4 w-4" />
      Say hi on Instagram @mattdrivas
    </a>
  );

  return (
    <section
      aria-label="A note from Matt, the creator of Barkle"
      className="flex w-full flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 text-left"
    >
      {step === "sent" ? (
        <div role="status" className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold text-zinc-100">Thanks, that means a lot!</span>
            <span className="text-sm leading-snug text-zinc-400">
              I read every note. See you tomorrow for a new pack of pups.{" "}
              <span className={`${instrumentSerif.className} text-base italic text-zinc-300`}>— Matt</span>
            </span>
          </div>
        </div>
      ) : step === "writing" ? (
        <>
          <div className="flex items-center gap-3">
            {avatar}
            <div className="flex flex-col">
              <span className="text-[15px] font-semibold text-zinc-100">Hey, it&apos;s Matt</span>
              <span className="text-xs text-zinc-400">Creator of Barkle</span>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-zinc-300">
            It&apos;s been really cool seeing so many people playing Barkle! Would you have any
            feedback, or anything you&apos;d want to see in the game?
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="creator-note-message" className="text-sm font-semibold text-zinc-200">
              Your feedback
            </label>
            <textarea
              id="creator-note-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="A feature, a bug, a breed you want to see…"
              rows={4}
              maxLength={500}
              autoFocus
              className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <span className="self-end text-xs text-zinc-400">{message.length}/500</span>
          </div>
          {submit.isError && (
            <p role="alert" className="text-sm text-red-400">
              Couldn&apos;t send that. Mind trying again?
            </p>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={snooze}
              className="h-12 rounded-xl border border-zinc-700 text-sm font-semibold text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            >
              Maybe later
            </button>
            <button
              type="button"
              onClick={send}
              disabled={!message.trim() || submit.isPending}
              className="h-12 rounded-xl bg-emerald-700 text-sm font-bold text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submit.isPending ? "Sending…" : "Send to Matt"}
            </button>
          </div>
          {instagramLink}
        </>
      ) : (
        <>
          <div className="flex items-start gap-3">
            {avatar}
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-zinc-100">A note from Matt</span>
              <span className="text-sm leading-snug text-zinc-400">
                I made Barkle, and it&apos;s been really cool seeing so many of you play. Got
                feedback, or anything you&apos;d want to see?
              </span>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <button
              type="button"
              onClick={() => setStep("writing")}
              className="h-11 rounded-xl bg-zinc-100 text-sm font-semibold text-zinc-900 transition-colors hover:bg-white"
            >
              Share an idea
            </button>
            <button
              type="button"
              onClick={snooze}
              className="h-11 rounded-xl px-3 text-sm font-medium text-zinc-400 transition-colors hover:text-zinc-200"
            >
              Not now
            </button>
          </div>
          {instagramLink}
        </>
      )}
    </section>
  );
}
