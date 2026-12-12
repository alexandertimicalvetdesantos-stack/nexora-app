import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Phone,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { getCategoryMeta } from '../lib/notifications';
import type { NotificationCategoryId } from '../types';

export interface RichBannerItem {
  id: string;
  notificationId?: string;
  category: NotificationCategoryId;
  kind: string;
  actorUid: string;
  actorName: string;
  actorPhoto?: string;
  title: string;
  body: string;
  targetId?: string;
  actionUrl?: string;
  createdAtMs: number;
}

export function RichNotificationBanner({
  banner,
  onDismiss,
  onOpen,
  onMarkRead,
  onAcceptFriend,
  onDeclineFriend,
}: {
  banner: RichBannerItem | null;
  onDismiss: () => void;
  onOpen: (banner: RichBannerItem) => void;
  onMarkRead: (notificationId?: string) => void;
  onAcceptFriend?: (actorUid: string) => Promise<void> | void;
  onDeclineFriend?: (actorUid: string) => Promise<void> | void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [busyAction, setBusyAction] = useState<'accept' | 'decline' | null>(null);

  useEffect(() => {
    setExpanded(false);
    setBusyAction(null);
  }, [banner?.id]);

  useEffect(() => {
    if (!banner || hovered || expanded) return;
    const ms =
      banner.category === 'voice_calls' || banner.category === 'video_calls'
        ? 11000
        : banner.category === 'friend_requests'
        ? 9500
        : 7500;
    const timer = window.setTimeout(onDismiss, ms);
    return () => window.clearTimeout(timer);
  }, [banner, hovered, expanded, onDismiss]);

  if (!banner) return null;

  const meta = getCategoryMeta(banner.category);
  const hasLongBody = (banner.body || '').length > 96;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="fixed top-14 sm:top-4 left-2.5 right-2.5 sm:left-auto sm:right-4 sm:w-[420px] z-[65] rounded-2xl bg-white/95 dark:bg-[#131622]/95 backdrop-blur-xl border border-purple-500/35 shadow-2xl shadow-purple-900/20 overflow-hidden transition-transform duration-150"
    >
      <div className="h-1 w-full nexora-gradient" />
      <div className="p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => {
              onOpen(banner);
              onDismiss();
            }}
            className="shrink-0 focus:outline-none"
            aria-label={`Open ${banner.actorName}`}
          >
            <Avatar src={banner.actorPhoto} name={banner.actorName} size="md" />
          </button>

          <div
            onClick={() => {
              onOpen(banner);
              onDismiss();
            }}
            className="flex-1 min-w-0 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                <Bell className="w-3 h-3" /> {meta.label}
              </span>
              <span className="text-[10px] text-zinc-400 shrink-0">Just now</span>
            </div>
            <p className="text-sm font-display font-bold text-zinc-900 dark:text-white leading-snug mt-0.5">
              {banner.title}
            </p>
            {banner.body && (
              <p
                className={`text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed break-words ${
                  expanded ? '' : 'line-clamp-3'
                }`}
              >
                {banner.body}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-1.5">
            {banner.category === 'friend_requests' && onAcceptFriend && onDeclineFriend ? (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={async () => {
                    setBusyAction('accept');
                    try {
                      await onAcceptFriend(banner.actorUid);
                      onMarkRead(banner.notificationId);
                      onDismiss();
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {busyAction === 'accept' ? 'Accepting…' : 'Accept'}
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={async () => {
                    setBusyAction('decline');
                    try {
                      await onDeclineFriend(banner.actorUid);
                      onMarkRead(banner.notificationId);
                      onDismiss();
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-60"
                >
                  Decline
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOpen(banner);
                  onDismiss();
                }}
                className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                {banner.category === 'messages' ? (
                  <MessageCircle className="w-3.5 h-3.5" />
                ) : banner.category === 'video_calls' ? (
                  <Video className="w-3.5 h-3.5" />
                ) : banner.category === 'voice_calls' ? (
                  <Phone className="w-3.5 h-3.5" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                {banner.category === 'messages' ? 'Reply / Open Chat' : 'Open'}
              </button>
            )}

            {banner.notificationId && (
              <button
                type="button"
                onClick={() => {
                  onMarkRead(banner.notificationId);
                  onDismiss();
                }}
                className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Mark Read
              </button>
            )}
          </div>

          {hasLongBody && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-purple-600 dark:text-purple-400 inline-flex items-center gap-0.5 hover:bg-purple-500/10"
            >
              {expanded ? (
                <>
                  Less <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Expand <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
