import { useEffect, useState } from 'react';
import {
  MapPin,
  Hash,
  Link2,
  AtSign,
  ShoppingBag,
  Sparkles,
  Clock,
  Send,
  CheckCircle2,
  GitBranch,
  Plus,
} from 'lucide-react';
import { isSafeUrl } from '../../lib/firebase';
import { KINETIC_GIF_BADGES, type StorySticker } from '../../lib/storyMedia';
import type { StoryStickerResponseDoc } from '../../types';

interface StoryStickerCardProps {
  sticker: StorySticker;
  interactive?: boolean;
  myUid?: string;
  responses?: StoryStickerResponseDoc[];
  onSubmitResponse?: (sticker: StorySticker, value: string) => void;
  onOpenMention?: (handle: string) => void;
  onTriggerAddYours?: (prompt: string) => void;
}

function formatCountdown(targetIso?: string): string {
  if (!targetIso) return '00d : 00h : 00m';
  const target = new Date(targetIso).getTime();
  if (!Number.isFinite(target)) return '00d : 00h : 00m';
  const diff = Math.max(0, target - Date.now());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  if (diff === 0) return 'STARTED NOW';
  return `${String(d).padStart(2, '0')}d : ${String(h).padStart(2, '0')}h : ${String(m).padStart(2, '0')}m : ${String(s).padStart(2, '0')}s`;
}

export function StoryStickerCard({
  sticker,
  interactive = false,
  myUid = '',
  responses = [],
  onSubmitResponse,
  onOpenMention,
  onTriggerAddYours,
}: StoryStickerCardProps) {
  const [questionDraft, setQuestionDraft] = useState('');
  const [sliderDraft, setSliderDraft] = useState(50);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (sticker.kind !== 'countdown') return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [sticker.kind]);

  const myResp = responses.find((r) => r.stickerId === sticker.id && r.uid === myUid);
  const stickerResps = responses.filter((r) => r.stickerId === sticker.id);

  if (sticker.kind === 'poll' || sticker.kind === 'choose_path') {
    const opts = sticker.options && sticker.options.length >= 2 ? sticker.options : ['Yes', 'No'];
    const total = stickerResps.length;
    const isBranch = sticker.kind === 'choose_path';
    return (
      <div
        className={`w-56 rounded-2xl p-3 shadow-xl border text-left ${
          isBranch
            ? 'bg-[#121528]/92 border-purple-400/50 text-white backdrop-blur-md'
            : 'bg-white/95 border-white text-zinc-950'
        }`}
        onClick={(e) => interactive && e.stopPropagation()}
      >
        <p className="text-[11px] font-display font-extrabold tracking-tight mb-2 flex items-center gap-1.5">
          {isBranch && <GitBranch className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
          <span>{sticker.title || (isBranch ? 'Choose next path' : 'Vote now')}</span>
        </p>
        <div className="space-y-1.5">
          {opts.map((opt, idx) => {
            const count = stickerResps.filter((r) => r.value === String(idx)).length;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            const picked = myResp?.value === String(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={!interactive}
                onClick={() => interactive && onSubmitResponse?.(sticker, String(idx))}
                className={`relative w-full overflow-hidden rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between border transition-colors ${
                  isBranch
                    ? picked
                      ? 'border-pink-400 bg-purple-600/40 text-white'
                      : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                    : picked
                      ? 'border-purple-600 bg-purple-50 text-purple-900'
                      : 'border-zinc-200 bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                }`}
              >
                {interactive && (myResp || total > 0) && (
                  <span
                    className={`absolute inset-y-0 left-0 ${
                      isBranch ? 'bg-gradient-to-r from-purple-500/45 to-pink-500/45' : 'bg-purple-500/20'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                )}
                <span className="relative z-10 truncate">{opt}</span>
                {interactive && (myResp || total > 0) && (
                  <span className="relative z-10 text-[10px] font-mono tabular-nums ml-2">{pct}%</span>
                )}
              </button>
            );
          })}
        </div>
        {interactive && total > 0 && (
          <p className={`text-[9px] mt-1.5 tabular-nums ${isBranch ? 'text-white/60' : 'text-zinc-500'}`}>
            {total} {total === 1 ? 'vote' : 'votes'}
          </p>
        )}
      </div>
    );
  }

  if (sticker.kind === 'quiz') {
    const opts = sticker.options && sticker.options.length >= 2 ? sticker.options : ['A', 'B', 'C'];
    const correctIdx = sticker.correctIndex ?? 0;
    const letters = ['A', 'B', 'C', 'D'];
    return (
      <div
        className="w-60 rounded-2xl overflow-hidden shadow-xl bg-white text-zinc-950 text-left"
        onClick={(e) => interactive && e.stopPropagation()}
      >
        <div className="px-3 py-2 bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white text-xs font-display font-bold">
          {sticker.title || 'Quick Quiz'}
        </div>
        <div className="p-2.5 space-y-1.5">
          {opts.map((opt, idx) => {
            const picked = myResp?.value === String(idx);
            const showResult = interactive && Boolean(myResp);
            const isCorrect = idx === correctIdx;
            return (
              <button
                key={idx}
                type="button"
                disabled={!interactive}
                onClick={() => interactive && onSubmitResponse?.(sticker, String(idx))}
                className={`w-full rounded-xl px-2.5 py-1.5 text-xs font-semibold flex items-center gap-2 border transition-colors ${
                  showResult && isCorrect
                    ? 'bg-emerald-500 text-white border-emerald-600'
                    : showResult && picked && !isCorrect
                      ? 'bg-rose-500 text-white border-rose-600'
                      : 'bg-zinc-100 hover:bg-zinc-200 border-zinc-200 text-zinc-900'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-black/10 text-[10px] font-bold flex items-center justify-center shrink-0">
                  {letters[idx] || idx + 1}
                </span>
                <span className="truncate flex-1 text-left">{opt}</span>
                {showResult && isCorrect && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (sticker.kind === 'question') {
    return (
      <div
        className="w-60 rounded-2xl p-3 shadow-xl bg-white text-zinc-950 text-center"
        onClick={(e) => interactive && e.stopPropagation()}
      >
        <p className="text-xs font-display font-extrabold text-zinc-900 mb-2">
          {sticker.title || 'Ask me anything'}
        </p>
        {interactive ? (
          myResp ? (
            <p className="text-[11px] font-semibold text-purple-600 bg-purple-50 rounded-xl py-2 px-3">
              Sent: “{myResp.value}”
            </p>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value.slice(0, 180))}
                placeholder="Type your reply..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-100 text-xs text-zinc-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!questionDraft.trim()) return;
                  onSubmitResponse?.(sticker, questionDraft.trim());
                  setQuestionDraft('');
                }}
                className="p-2 rounded-xl nexora-gradient text-white shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          )
        ) : (
          <div className="rounded-xl bg-zinc-100 text-zinc-400 text-[11px] py-2 px-3">
            Type something...
          </div>
        )}
      </div>
    );
  }

  if (sticker.kind === 'slider') {
    const avg =
      stickerResps.length > 0
        ? Math.round(
            stickerResps.reduce((sum, r) => sum + (Number(r.value) || 0), 0) / stickerResps.length
          )
        : sliderDraft;
    const displayVal = myResp ? Number(myResp.value) || 50 : sliderDraft;
    return (
      <div
        className="w-60 rounded-2xl p-3 shadow-xl bg-white text-zinc-950 text-center"
        onClick={(e) => interactive && e.stopPropagation()}
      >
        <p className="text-xs font-display font-extrabold mb-2">{sticker.title || 'Slide to rate'}</p>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={100}
            value={displayVal}
            disabled={!interactive}
            onChange={(e) => setSliderDraft(Number(e.target.value))}
            onMouseUp={() => interactive && onSubmitResponse?.(sticker, String(sliderDraft))}
            onTouchEnd={() => interactive && onSubmitResponse?.(sticker, String(sliderDraft))}
            className="flex-1 accent-pink-500 cursor-pointer"
          />
          <span className="text-xl leading-none">{sticker.emoji || '🔥'}</span>
        </div>
        {interactive && stickerResps.length > 0 && (
          <p className="text-[10px] text-zinc-500 mt-1 tabular-nums">
            Avg {avg}% · {stickerResps.length} {stickerResps.length === 1 ? 'vote' : 'votes'}
          </p>
        )}
      </div>
    );
  }

  if (sticker.kind === 'countdown') {
    void tick;
    return (
      <div
        className="w-60 rounded-2xl overflow-hidden shadow-xl bg-[#131624] border border-white/20 text-white text-center"
        onClick={(e) => interactive && e.stopPropagation()}
      >
        <div className="px-3 py-1.5 nexora-gradient text-[11px] font-display font-bold flex items-center justify-center gap-1">
          <Clock className="w-3.5 h-3.5" />
          <span className="truncate">{sticker.title || 'COUNTDOWN'}</span>
        </div>
        <div className="px-3 py-2.5 font-mono font-bold text-xs tracking-wider tabular-nums">
          {formatCountdown(sticker.targetIso)}
        </div>
      </div>
    );
  }

  if (sticker.kind === 'mention') {
    const handle = (sticker.handle || sticker.title || 'friend').replace(/^@/, '');
    return (
      <button
        type="button"
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onOpenMention?.(handle);
        }}
        className="px-3.5 py-1.5 rounded-xl bg-white/95 text-purple-700 font-display font-extrabold text-xs shadow-lg inline-flex items-center gap-1"
      >
        <AtSign className="w-3.5 h-3.5" />
        {handle}
      </button>
    );
  }

  if (sticker.kind === 'location') {
    return (
      <div className="px-3.5 py-1.5 rounded-xl bg-white/95 text-zinc-900 font-display font-bold text-xs shadow-lg inline-flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-pink-500" />
        <span className="uppercase tracking-wide">{sticker.title || 'Kathmandu, Nepal'}</span>
      </div>
    );
  }

  if (sticker.kind === 'hashtag') {
    const tag = (sticker.title || 'NEXORA').replace(/^#/, '');
    return (
      <div className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600/90 to-orange-500/90 text-white font-display font-extrabold text-xs shadow-lg inline-flex items-center gap-1">
        <Hash className="w-3.5 h-3.5" />
        {tag.toUpperCase()}
      </div>
    );
  }

  if (sticker.kind === 'link' || sticker.kind === 'creator_link') {
    const safe = sticker.url && isSafeUrl(sticker.url);
    const isCreator = sticker.kind === 'creator_link';
    return (
      <a
        href={interactive && safe ? sticker.url : undefined}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if (!interactive || !safe) e.preventDefault();
          e.stopPropagation();
        }}
        className={`px-3.5 py-1.5 rounded-xl font-display font-bold text-xs shadow-lg inline-flex items-center gap-1.5 ${
          isCreator ? 'bg-zinc-950/90 text-amber-300 border border-amber-400/50' : 'bg-white/95 text-sky-600'
        }`}
      >
        {isCreator ? <ShoppingBag className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
        <span className="truncate max-w-[180px]">{sticker.title || sticker.url || 'Open Link'}</span>
      </a>
    );
  }

  if (sticker.kind === 'add_yours') {
    return (
      <div
        className="w-56 rounded-2xl p-3 shadow-xl bg-black/70 backdrop-blur-md border border-white/25 text-white text-center"
        onClick={(e) => interactive && e.stopPropagation()}
      >
        <p className="text-[10px] uppercase tracking-widest text-pink-300 font-bold mb-1 flex items-center justify-center gap-1">
          <Sparkles className="w-3 h-3" /> Add Yours
        </p>
        <p className="text-xs font-display font-bold mb-2">{sticker.title || 'Share your moment'}</p>
        <button
          type="button"
          disabled={!interactive}
          onClick={() => interactive && onTriggerAddYours?.(sticker.title || 'Share your moment')}
          className="px-3 py-1.5 rounded-full nexora-gradient text-[11px] font-bold inline-flex items-center gap-1"
        >
          <Plus className="w-3 h-3" /> Add Yours
        </button>
      </div>
    );
  }

  if (sticker.kind === 'reaction') {
    const count = stickerResps.length;
    return (
      <button
        type="button"
        disabled={!interactive}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onSubmitResponse?.(sticker, sticker.emoji || '❤️');
        }}
        className={`px-4 py-2 rounded-full shadow-xl border inline-flex items-center gap-1.5 active:scale-125 transition-transform ${
          myResp
            ? 'bg-pink-500 border-pink-300 text-white'
            : 'bg-white/95 border-white text-zinc-900'
        }`}
      >
        <span className="text-2xl leading-none">{sticker.emoji || '🔥'}</span>
        {sticker.title && <span className="text-xs font-display font-bold">{sticker.title}</span>}
        {interactive && count > 0 && (
          <span className="text-[11px] font-mono font-bold tabular-nums">{count}</span>
        )}
      </button>
    );
  }

  // Kinetic GIF badge sticker
  const badge = KINETIC_GIF_BADGES.find((b) => b.id === sticker.theme) || KINETIC_GIF_BADGES[0];
  return (
    <div
      className={`px-3.5 py-1.5 rounded-2xl bg-gradient-to-r ${badge.accent} text-white font-display font-black text-xs tracking-wider shadow-xl inline-flex items-center gap-1.5 story-anim-float`}
    >
      <span className="text-base">{sticker.emoji || badge.emoji}</span>
      <span>{sticker.title || badge.label}</span>
    </div>
  );
}
