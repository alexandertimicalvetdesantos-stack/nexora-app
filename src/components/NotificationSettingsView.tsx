import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Bell,
  BellRing,
  CheckCircle2,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Moon,
  PhoneCall,
  RotateCcw,
  Sparkles,
  Upload,
  UserCheck,
  UserPlus,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { uploadMediaFiles } from '../lib/api';
import {
  DEFAULT_CATEGORY_PREFS,
  NOTIFICATION_CATEGORIES,
  isWithinDndHours,
  parseSmartNotificationPrefs,
  serializeCategoryPrefs,
} from '../lib/notifications';
import {
  ALL_NOTIFICATION_TONE_OPTIONS,
  VIDEO_RINGTONE_OPTIONS,
  VOICE_RINGTONE_OPTIONS,
  playCategoryNotificationSound,
  stopCallAudio,
  triggerVibration,
} from '../lib/soundEffects';
import type { LockScreenPrivacyMode, NotificationCategoryId } from '../types';

const CATEGORY_ICON_MAP: Record<NotificationCategoryId, typeof Bell> = {
  messages: MessageCircle,
  voice_calls: PhoneCall,
  video_calls: Video,
  friend_requests: UserPlus,
  friend_accepted: UserCheck,
  comments: MessageSquare,
  likes: Heart,
  mentions: AtSign,
  story_replies: Sparkles,
  general: Bell,
};

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: `${String(h).padStart(2, '0')}:00`,
}));

export function NotificationSettingsView({ onBack }: { onBack: () => void }) {
  const {
    myPrivate,
    enableWebPush,
    updateNotificationPreferences,
    triggerTestNotification,
    showToast,
  } = useNexora();

  const prefs = useMemo(() => parseSmartNotificationPrefs(myPrivate), [myPrivate]);
  const [enablingPush, setEnablingPush] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const dndActiveNow = isWithinDndHours(prefs.dndEnabled, prefs.dndStartHour, prefs.dndEndHour);
  const browserPerm =
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';

  const handleCategoryChange = (
    catId: NotificationCategoryId,
    patch: Partial<{ enabled: boolean; sound: string; vibrate: boolean; silent: boolean }>
  ) => {
    const nextCategories = {
      ...prefs.categories,
      [catId]: {
        ...prefs.categories[catId],
        ...patch,
      },
    };
    const topLevelPatch: Record<string, unknown> = {
      notifCategoryPrefsJson: serializeCategoryPrefs(nextCategories),
    };
    // Keep top-level legacy fields synchronized for full backward compatibility
    if (catId === 'messages' && patch.sound && ['chime', 'pulse', 'soft', 'arcade'].includes(patch.sound)) {
      topLevelPatch.notificationTone = patch.sound;
    }
    if (catId === 'voice_calls' && patch.sound) {
      topLevelPatch.ringtoneVoice = patch.sound;
    }
    if (catId === 'video_calls' && patch.sound) {
      topLevelPatch.ringtoneVideo = patch.sound;
    }
    void updateNotificationPreferences(topLevelPatch);
  };

  const handleUploadCustomTone = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAudio(true);
    try {
      const uploaded = await uploadMediaFiles([file]);
      const url = uploaded[0]?.url;
      if (!url) throw new Error('Audio upload did not return a URL.');
      await updateNotificationPreferences({ customRingtoneUrl: url });
      showToast('Custom notification audio uploaded! Choose "Custom Uploaded Audio" on any category.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload custom ringtone.', 'error');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleResetDefaults = () => {
    stopCallAudio();
    void updateNotificationPreferences({
      notificationSound: true,
      notificationTone: 'chime',
      ringtoneVoice: 'aurora',
      ringtoneVideo: 'cinema',
      pushVibration: true,
      pushShowPreviews: true,
      lockScreenPrivacy: 'full',
      dndEnabled: false,
      dndStartHour: 22,
      dndEndHour: 7,
      soundVolume: 0.85,
      quietMode: false,
      notifCategoryPrefsJson: serializeCategoryPrefs(DEFAULT_CATEGORY_PREFS),
    });
    showToast('Smart notification defaults restored.', 'success');
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl">Smart Notification Settings</h1>
            <p className="text-xs text-zinc-500">
              10-category ringtones, vibration, lock-screen privacy, quiet hours &amp; push alerts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => triggerTestNotification('messages')}
            className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-md shadow-purple-500/20"
          >
            <BellRing className="w-3.5 h-3.5" /> Test Rich Alert
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Browser / Device Push Status + Master Controls */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="text-sm font-semibold inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-purple-600" /> Browser &amp; Device Push Delivery
            </p>
            <p className="text-xs text-zinc-500 mt-0.5">
              {browserPerm === 'granted'
                ? myPrivate?.webPushEnabled
                  ? 'Device notification permission granted & FCM token synced.'
                  : 'Browser notifications allowed (foreground + WebSocket instant banners active).'
                : browserPerm === 'denied'
                ? 'Browser notifications are blocked in site permissions — allow them in browser settings to receive background alerts.'
                : 'Allow notifications to display rich alerts with sender photo and deep-link navigation.'}
            </p>
          </div>
          <button
            type="button"
            disabled={enablingPush}
            onClick={async () => {
              setEnablingPush(true);
              try {
                await enableWebPush();
              } finally {
                setEnablingPush(false);
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {enablingPush ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : browserPerm === 'granted' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <BellRing className="w-3.5 h-3.5" />
            )}
            {browserPerm === 'granted' ? 'Refresh Push Token' : 'Enable Push Alerts'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 cursor-pointer gap-3">
            <div>
              <p className="text-xs font-semibold">Master Notification Sound</p>
              <p className="text-[11px] text-zinc-500">Enable audio alerts across NEXORA</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.masterEnabled}
              onChange={(e) => void updateNotificationPreferences({ notificationSound: e.target.checked })}
              className="w-4 h-4 accent-purple-600 shrink-0"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 cursor-pointer gap-3">
            <div>
              <p className="text-xs font-semibold">Vibration Feedback</p>
              <p className="text-[11px] text-zinc-500">Tactile vibration on supported Android phones</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.vibrationEnabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                if (enabled) triggerVibration([80, 40, 80]);
                void updateNotificationPreferences({ pushVibration: enabled });
              }}
              className="w-4 h-4 accent-purple-600 shrink-0"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 cursor-pointer gap-3">
            <div>
              <p className="text-xs font-semibold">Large Rich Previews</p>
              <p className="text-[11px] text-zinc-500">Show sender photo, expanded text &amp; inline buttons</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.richPreviews}
              onChange={(e) => void updateNotificationPreferences({ pushShowPreviews: e.target.checked })}
              className="w-4 h-4 accent-purple-600 shrink-0"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 cursor-pointer gap-3">
            <div>
              <p className="text-xs font-semibold">Quiet / Mute All Mode</p>
              <p className="text-[11px] text-zinc-500">Silence all sounds immediately without changing presets</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.quietMode}
              onChange={(e) => {
                if (e.target.checked) stopCallAudio();
                void updateNotificationPreferences({ quietMode: e.target.checked });
              }}
              className="w-4 h-4 accent-purple-600 shrink-0"
            />
          </label>
        </div>

        {/* Master Volume + Custom Audio */}
        <div className="pt-2 space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Alert &amp; Ringtone Volume</span>
              <span className="font-mono font-bold tabular-nums">{Math.round(prefs.soundVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(prefs.soundVolume * 100)}
              onChange={(e) => void updateNotificationPreferences({ soundVolume: Number(e.target.value) / 100 })}
              className="w-full accent-purple-600"
              aria-label="Notification volume"
            />
          </div>

          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold">Custom Notification Sound / Ringtone</p>
              <p className="text-[11px] text-zinc-500 truncate">
                {myPrivate?.customRingtoneUrl
                  ? 'Custom audio file uploaded & ready in every category dropdown'
                  : 'Upload your own MP3, WAV, OGG, or M4A sound file'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                {uploadingAudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {uploadingAudio ? 'Uploading…' : 'Upload Audio'}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadCustomTone(f);
                  }}
                />
              </label>
              {myPrivate?.customRingtoneUrl && (
                <button
                  type="button"
                  onClick={() => void updateNotificationPreferences({ customRingtoneUrl: '' })}
                  className="px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-red-600"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lock-Screen Privacy & Do Not Disturb */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <Lock className="w-4 h-4 text-pink-500" /> Lock-Screen &amp; Banner Privacy
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'full',
                  title: 'Show All Content',
                  desc: 'Show sender name, photo & full message preview',
                },
                {
                  id: 'hide_content',
                  title: 'Hide Sensitive Content',
                  desc: 'Show sender name only, hide message text',
                },
                {
                  id: 'hidden',
                  title: 'Private / Minimal',
                  desc: 'Hide sender & message content on lock screen',
                },
              ] as Array<{ id: LockScreenPrivacyMode; title: string; desc: string }>
            ).map((opt) => {
              const active = prefs.lockScreenPrivacy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void updateNotificationPreferences({ lockScreenPrivacy: opt.id })}
                  className={`p-3 rounded-2xl border text-left transition-colors ${
                    active
                      ? 'border-purple-500 bg-purple-600/10'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.title}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-orange-500" />
              <div>
                <p className="text-sm font-semibold inline-flex items-center gap-2">
                  Do Not Disturb Schedule
                  {dndActiveNow && (
                    <span className="px-2 py-0.5 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px] font-bold">
                      ACTIVE NOW
                    </span>
                  )}
                </p>
                <p className="text-xs text-zinc-500">Silence notification sounds and vibration during quiet hours</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.dndEnabled}
              onChange={(e) => void updateNotificationPreferences({ dndEnabled: e.target.checked })}
              className="w-4 h-4 accent-purple-600"
              aria-label="Enable Do Not Disturb schedule"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Start Quiet Hours</label>
              <select
                value={prefs.dndStartHour}
                disabled={!prefs.dndEnabled}
                onChange={(e) => void updateNotificationPreferences({ dndStartHour: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold disabled:opacity-50"
              >
                {HOUR_OPTIONS.map((h) => (
                  <option key={h.value} value={h.value}>{h.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">End Quiet Hours</label>
              <select
                value={prefs.dndEndHour}
                disabled={!prefs.dndEnabled}
                onChange={(e) => void updateNotificationPreferences({ dndEndHour: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold disabled:opacity-50"
              >
                {HOUR_OPTIONS.map((h) => (
                  <option key={h.value} value={h.value}>{h.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* All 10 Notification Categories & Ringtones */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-display font-bold">10 Notification Categories &amp; Ringtones</h2>
          <p className="text-xs text-zinc-500">
            Configure distinct sounds, vibration, silent mode, and Android channel behavior for every alert type
          </p>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {NOTIFICATION_CATEGORIES.map((cat) => {
            const cfg = prefs.categories[cat.id];
            const Icon = CATEGORY_ICON_MAP[cat.id];
            const soundOptions =
              cat.id === 'voice_calls'
                ? [...VOICE_RINGTONE_OPTIONS, { id: 'silent', label: 'Silent (No Ringtone)' }]
                : cat.id === 'video_calls'
                ? [...VIDEO_RINGTONE_OPTIONS, { id: 'silent', label: 'Silent (No Ringtone)' }]
                : ALL_NOTIFICATION_TONE_OPTIONS;

            return (
              <div key={cat.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{cat.label}</p>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                          {cat.channelId} · {cat.importance}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">{cat.description}</p>
                    </div>
                  </div>

                  <input
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) => handleCategoryChange(cat.id, { enabled: e.target.checked })}
                    className="w-4 h-4 accent-purple-600 shrink-0 mt-1"
                    aria-label={`Enable ${cat.label}`}
                  />
                </div>

                {cfg.enabled && (
                  <div className="pl-12 flex flex-wrap items-center gap-2">
                    <select
                      value={cfg.sound}
                      onChange={(e) => {
                        const nextSound = e.target.value;
                        handleCategoryChange(cat.id, {
                          sound: nextSound,
                          silent: nextSound === 'silent',
                        });
                        if (nextSound !== 'silent') {
                          playCategoryNotificationSound(
                            cat.id,
                            nextSound,
                            prefs.soundVolume,
                            myPrivate?.customRingtoneUrl
                          );
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold min-w-[180px]"
                      aria-label={`${cat.label} sound`}
                    >
                      {soundOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        playCategoryNotificationSound(
                          cat.id,
                          cfg.silent ? 'silent' : cfg.sound,
                          prefs.soundVolume,
                          myPrivate?.customRingtoneUrl
                        );
                        if (cfg.vibrate && prefs.vibrationEnabled) {
                          triggerVibration(cat.vibrationPattern);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Preview
                    </button>

                    <button
                      type="button"
                      onClick={() => triggerTestNotification(cat.id)}
                      className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Test Banner
                    </button>

                    <label className="px-2.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.vibrate}
                        onChange={(e) => {
                          if (e.target.checked) triggerVibration(cat.vibrationPattern);
                          handleCategoryChange(cat.id, { vibrate: e.target.checked });
                        }}
                        className="w-3.5 h-3.5 accent-purple-600"
                      />
                      Vibrate
                    </label>

                    <button
                      type="button"
                      onClick={() => handleCategoryChange(cat.id, { silent: !cfg.silent })}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                        cfg.silent
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-500 border border-zinc-200/70 dark:border-zinc-800'
                      }`}
                    >
                      <VolumeX className="w-3.5 h-3.5" />
                      {cfg.silent ? 'Muted' : 'Silent Mode'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Honest Android APK vs Live Web Sync note */}
      <div className="rounded-2xl bg-purple-600/5 dark:bg-purple-500/10 border border-purple-500/20 p-4 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
        <span className="font-semibold text-purple-700 dark:text-purple-300">Cross-Device Note:</span> All 10
        category preferences, quiet hours, privacy settings, and custom sound URLs sync instantly via Firestore for the
        Web/PWA app. Android OS-level NotificationChannel definitions are also added in the Android project source
        (<code className="font-mono">/android</code>) for your next native APK build.
      </div>
    </div>
  );
}
