import { useEffect, useState, useCallback } from 'react';
import {
  Home,
  Film,
  MessageCircle,
  Users,
  User as UserIcon,
  Search,
  Bell,
  Sparkles,
  Music2,
  Compass,
  Calendar,
  BarChart3,
  Gamepad2,
  Settings,
  Shield,
  Menu,
  X,
  Moon,
  Sun,
  Pause,
  Play,
  Plus,
  Loader2,
  Orbit,
  ArrowUpRight,
} from 'lucide-react';
import { NexoraProvider, useNexora } from './context/NexoraContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NexoraLogo } from './components/NexoraLogo';
import { AuthSplash } from './components/AuthSplash';
import { Avatar } from './components/Avatar';
import { CallOverlay } from './components/CallOverlay';
import { HomeFeedView } from './components/HomeFeedView';
import { ReelsView } from './components/ReelsView';
import { MessagesView } from './components/MessagesView';
import { FriendsView } from './components/FriendsView';
import { ProfileView } from './components/ProfileView';
import { GiminiView } from './components/GiminiView';
import { MusicLibrary } from './components/MusicLibraryModal';
import {
  ExploreView,
  NotificationsView,
  CommunitiesView,
  EventsView,
  CreatorStudioView,
  EntertainmentView,
  SettingsView,
  AdminDashboardView,
} from './components/SecondaryHubViews';
import { NexoraUniverseView } from './components/universe/NexoraUniverseView';
import { UNIVERSE_CATEGORIES, UNIVERSE_FEATURES, UNIVERSE_FEATURE_MAP } from './data/universeCatalog';
import { formatLastSeen } from './lib/firebase';
import type { MainTab, PostDoc, SecondaryView } from './types';

function parseUniverseHash(): { inUniverse: boolean; featureId: string | null } {
  const hash = window.location.hash || '';
  if (hash === '#/universe' || hash === '#/universe/') {
    return { inUniverse: true, featureId: null };
  }
  const match = hash.match(/^#\/universe\/([a-z0-9-]+)\/?$/i);
  if (match && UNIVERSE_FEATURE_MAP[match[1]]) {
    return { inUniverse: true, featureId: match[1] };
  }
  return { inUniverse: false, featureId: null };
}

function NexoraShell() {
  const {
    user,
    authReady,
    isAdmin,
    myProfile,
    profilesMap,
    friendRequests,
    unreadNotifications,
    onlineUids,
    lastSeenMap,
    getFriendUids,
    openDirectConversation,
    darkMode,
    toggleDarkMode,
    playingTrack,
    isTrackPlaying,
    playTrackPreview,
    stopTrackPreview,
    toast,
  } = useNexora();

  const initialRoute = parseUniverseHash();
  const [mainTab, setMainTab] = useState<MainTab>('home');
  const [secondary, setSecondary] = useState<SecondaryView>(initialRoute.inUniverse ? 'universe' : null);
  const [universeFeatureId, setUniverseFeatureId] = useState<string | null>(initialRoute.featureId);
  const [viewingUid, setViewingUid] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [pendingSharePost, setPendingSharePost] = useState<PostDoc | null>(null);
  const [triggerPostComposer, setTriggerPostComposer] = useState(false);

  // Sync browser & Android hardware/gesture Back navigation with Universe routes
  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseUniverseHash();
      if (parsed.inUniverse) {
        setSecondary('universe');
        setUniverseFeatureId(parsed.featureId);
      } else {
        setUniverseFeatureId(null);
        setSecondary((prev) => (prev === 'universe' ? null : prev));
      }
    };
    window.addEventListener('popstate', syncFromHash);
    window.addEventListener('hashchange', syncFromHash);
    return () => {
      window.removeEventListener('popstate', syncFromHash);
      window.removeEventListener('hashchange', syncFromHash);
    };
  }, []);

  const openUniverse = useCallback((featureId: string | null = null) => {
    const targetHash = featureId ? `#/universe/${featureId}` : '#/universe';
    if (window.location.hash !== targetHash) {
      window.history.pushState({ universe: true, featureId }, '', targetHash);
    }
    setSecondary('universe');
    setUniverseFeatureId(featureId);
    setDrawerOpen(false);
  }, []);

  const selectUniverseFeature = useCallback((featureId: string | null) => {
    if (featureId) {
      const targetHash = `#/universe/${featureId}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ universe: true, featureId }, '', targetHash);
      }
      setUniverseFeatureId(featureId);
    } else {
      if (window.location.hash.startsWith('#/universe/')) {
        window.history.pushState({ universe: true, featureId: null }, '', '#/universe');
      }
      setUniverseFeatureId(null);
    }
  }, []);

  const exitUniverse = useCallback(() => {
    if (window.location.hash.startsWith('#/universe')) {
      window.history.pushState({}, '', `${window.location.pathname}${window.location.search}`);
    }
    setUniverseFeatureId(null);
    setSecondary(null);
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white dark:bg-[#0B0D14] gap-4">
        <NexoraLogo size="lg" />
        <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
      </div>
    );
  }

  if (!user) {
    return <AuthSplash />;
  }

  const myUid = user.uid;
  const pendingReqCount = friendRequests.filter((r) => r.toUid === myUid && r.status === 'pending').length;
  const myFriends = getFriendUids(myUid)
    .map((id) => profilesMap[id])
    .filter(Boolean);

  const clearUniverseHash = () => {
    if (window.location.hash.startsWith('#/universe')) {
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
    }
    setUniverseFeatureId(null);
  };

  const navigateMain = (tab: MainTab) => {
    clearUniverseHash();
    setSecondary(null);
    setViewingUid(null);
    setMainTab(tab);
    setDrawerOpen(false);
  };

  const navigateSecondary = (view: SecondaryView) => {
    if (view === 'universe') {
      openUniverse(null);
      return;
    }
    clearUniverseHash();
    setSecondary(view);
    setDrawerOpen(false);
  };

  const handleOpenProfile = (uid: string) => {
    clearUniverseHash();
    if (uid === myUid) {
      navigateMain('profile');
    } else {
      setViewingUid(uid);
      setSecondary('view_profile');
      setDrawerOpen(false);
    }
  };

  const handleStartChat = async (targetUid: string) => {
    const cid = await openDirectConversation(targetUid);
    setActiveConvId(cid);
    navigateMain('message');
  };

  const handleOpenConversation = (cid: string) => {
    setActiveConvId(cid);
    navigateMain('message');
  };

  const handleSharePostToMessage = (post: PostDoc) => {
    setPendingSharePost(post);
    navigateMain('message');
  };

  const primaryTabs: Array<{ id: MainTab; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'reels', label: 'Reels', icon: Film },
    { id: 'message', label: 'Message', icon: MessageCircle },
    { id: 'friends', label: 'Friends', icon: Users, badge: pendingReqCount },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const menuItems: Array<{ id: SecondaryView; label: string; icon: typeof Compass; badge?: number }> = [
    { id: 'universe', label: 'NEXORA Universe', icon: Orbit },
    { id: 'explore', label: 'Explore & Search', icon: Search },
    { id: 'gimini', label: 'Google Gemini', icon: Sparkles },
    { id: 'music', label: 'Music Library', icon: Music2 },
    { id: 'communities', label: 'Communities', icon: Compass },
    { id: 'events', label: 'Live & Events', icon: Calendar },
    { id: 'creator_studio', label: 'Creator Studio', icon: BarChart3 },
    { id: 'entertainment', label: 'Entertainment', icon: Gamepad2 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ id: 'admin' as SecondaryView, label: 'Admin Dashboard', icon: Shield }] : []),
  ];

  const showRightRail = !secondary && mainTab === 'home';

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#0B0D14] text-zinc-950 dark:text-zinc-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 sticky top-0 h-screen bg-white dark:bg-[#0F121D] border-r border-zinc-200 dark:border-zinc-800/90 px-4 py-5 justify-between overflow-y-auto no-scrollbar">
        <div className="space-y-6">
          <div className="px-2 flex items-center justify-between">
            <button onClick={() => navigateMain('home')} className="text-left">
              <NexoraLogo size="md" />
            </button>
            <button
              onClick={toggleDarkMode}
              aria-label="Toggle Light/Dark mode"
              className="w-8 h-8 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <button
            onClick={() => {
              navigateMain('home');
              setTriggerPostComposer(true);
            }}
            className="w-full py-2.5 px-4 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center justify-center gap-2 shadow-md shadow-purple-600/15 hover:opacity-95 transition-opacity"
          >
            <Plus className="w-4 h-4" /> Create Post
          </button>

          <nav className="space-y-1">
            {primaryTabs.map((t) => {
              const Icon = t.icon;
              const active = !secondary && mainTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => navigateMain(t.id)}
                  className={`w-full px-3 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-purple-600/10 text-purple-700 dark:text-purple-300'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-[18px] h-[18px]" />
                    <span>{t.label}</span>
                  </span>
                  {t.badge ? (
                    <span className="font-mono text-[11px] tabular-nums text-pink-500 font-bold">{t.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-0.5">
            {menuItems.map((m) => {
              const Icon = m.icon;
              const active = secondary === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => navigateSecondary(m.id)}
                  className={`w-full px-3 py-2 rounded-xl text-[13px] font-medium flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </span>
                  {m.badge ? (
                    <span className="font-mono text-[11px] tabular-nums text-pink-500 font-bold">{m.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom signed-in user row */}
        <button
          onClick={() => navigateMain('profile')}
          className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2.5 text-left px-1 hover:opacity-90"
        >
          <Avatar
            src={myProfile?.photoURL}
            name={myProfile?.displayName || user.displayName || 'You'}
            size="sm"
            showStatus
            isOnline={onlineUids.has(myUid)}
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold truncate">{myProfile?.displayName || user.displayName}</p>
            <p className="text-[11px] text-zinc-500 truncate">@{myProfile?.username || 'member'}</p>
          </div>
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-white/90 dark:bg-[#0F121D]/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <button onClick={() => navigateMain('home')} aria-label="NEXORA Home">
            <NexoraLogo size="sm" />
          </button>
          <div className="flex items-center gap-1">
            <button
              onClick={() => navigateSecondary('explore')}
              aria-label="Search"
              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              onClick={() => navigateSecondary('notifications')}
              aria-label="Notifications"
              className="relative min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-pink-500" />
              )}
            </button>
            <button
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8 flex gap-8 justify-center">
          <div className="flex-1 min-w-0">
            {secondary === 'explore' ? (
              <ExploreView
                onOpenProfile={handleOpenProfile}
                onOpenMusic={() => navigateSecondary('music')}
                onSharePostToMessage={handleSharePostToMessage}
                onOpenUniverse={() => openUniverse(null)}
              />
            ) : secondary === 'notifications' ? (
              <NotificationsView onOpenProfile={handleOpenProfile} />
            ) : secondary === 'gimini' ? (
              <GiminiView />
            ) : secondary === 'music' ? (
              <div className="max-w-3xl mx-auto rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 min-h-[75vh]">
                <MusicLibrary embedded />
              </div>
            ) : secondary === 'communities' ? (
              <CommunitiesView />
            ) : secondary === 'events' ? (
              <EventsView />
            ) : secondary === 'creator_studio' ? (
              <CreatorStudioView />
            ) : secondary === 'entertainment' ? (
              <EntertainmentView
                onOpenMusic={() => navigateSecondary('music')}
                onOpenGimini={() => navigateSecondary('gimini')}
              />
            ) : secondary === 'settings' ? (
              <SettingsView />
            ) : secondary === 'admin' ? (
              <AdminDashboardView />
            ) : secondary === 'view_profile' && viewingUid ? (
              <ProfileView
                targetUid={viewingUid}
                onBack={() => setSecondary(null)}
                onOpenProfile={handleOpenProfile}
                onStartChat={handleStartChat}
                onSharePostToMessage={handleSharePostToMessage}
              />
            ) : mainTab === 'home' ? (
              <HomeFeedView
                onOpenProfile={handleOpenProfile}
                onSharePostToMessage={handleSharePostToMessage}
                onOpenUniverse={() => openUniverse(null)}
                onOpenReels={() => navigateMain('reels')}
                externalOpenComposer={triggerPostComposer}
                onComposerHandled={() => setTriggerPostComposer(false)}
              />
            ) : mainTab === 'reels' ? (
              <ReelsView onOpenProfile={handleOpenProfile} />
            ) : mainTab === 'message' ? (
              <MessagesView
                initialConversationId={activeConvId}
                pendingSharePost={pendingSharePost}
                onClearPendingShare={() => setPendingSharePost(null)}
                onOpenProfile={handleOpenProfile}
              />
            ) : mainTab === 'friends' ? (
              <FriendsView onOpenProfile={handleOpenProfile} onStartChat={handleStartChat} />
            ) : (
              <ProfileView
                onOpenProfile={handleOpenProfile}
                onStartChat={handleStartChat}
                onSharePostToMessage={handleSharePostToMessage}
              />
            )}
          </div>

          {/* Desktop Right Rail (on Home only) */}
          {showRightRail && (
            <aside className="hidden xl:block w-72 shrink-0 space-y-5">
              {/* Real Friends Presence List */}
              <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
                    Friends ({myFriends.length})
                  </h3>
                  <button
                    onClick={() => navigateMain('friends')}
                    className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                  >
                    See all
                  </button>
                </div>
                {myFriends.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4 text-center">
                    No friends added yet. Open Friends to connect with real members.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto">
                    {myFriends.slice(0, 12).map((fp) => {
                      const online = onlineUids.has(fp.uid);
                      return (
                        <button
                          key={fp.uid}
                          onClick={() => handleStartChat(fp.uid)}
                          className="w-full flex items-center gap-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900 p-1.5 rounded-xl transition-colors"
                        >
                          <Avatar src={fp.photoURL} name={fp.displayName} size="sm" showStatus isOnline={online} />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">{fp.displayName}</p>
                            <p className={`text-[10px] truncate ${online ? 'text-pink-500' : 'text-zinc-400'}`}>
                              {online ? 'Active now' : formatLastSeen(lastSeenMap[fp.uid])}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick NEXORA UNIVERSE hub card */}
              <button
                onClick={() => openUniverse(null)}
                className="group w-full text-left rounded-3xl bg-gradient-to-br from-[#2E1065] via-[#6D28D9] to-[#EC4899] text-white p-4 shadow-md shadow-purple-600/15 hover:opacity-95 transition-opacity"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="flex items-center gap-2">
                    <Orbit className="w-4 h-4" />
                    <span className="text-xs font-display font-bold">NEXORA UNIVERSE</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
                <p className="text-xs text-white/85 leading-relaxed">
                  {UNIVERSE_CATEGORIES.length} worlds &amp; {UNIVERSE_FEATURES.length} modules — Live Sports, Score Prediction, AI Twin, Friendship Galaxy &amp; more.
                </p>
              </button>

              {/* Quick Google Gemini card */}
              <button
                onClick={() => navigateSecondary('gimini')}
                className="w-full text-left rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 hover:border-blue-500/50 transition-colors"
              >
                <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span className="text-xs font-display font-bold">Google Gemini</span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Ask &ldquo;Who is the founder of NEXORA?&rdquo;, generate captions, translate messages, or chat with Google Gemini.
                </p>
              </button>

              <p className="text-[11px] text-zinc-400 px-2">
                NEXORA · Connect. Create. Share. Discover. · © {new Date().getFullYear()}
              </p>
            </aside>
          )}
        </main>
      </div>

      {/* Global Mini Music Preview Player */}
      {playingTrack && (
        <div className="fixed bottom-[68px] lg:bottom-4 right-4 z-30 flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-zinc-950 text-white shadow-2xl border border-white/10 max-w-xs">
          {playingTrack.artworkUrl && (
            <img
              src={playingTrack.artworkUrl}
              alt={playingTrack.title}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold truncate">{playingTrack.title}</p>
            <p className="text-[10px] text-zinc-400 truncate">{playingTrack.artist}</p>
          </div>
          <button
            onClick={() => playTrackPreview(playingTrack)}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
            aria-label={isTrackPlaying ? 'Pause' : 'Play'}
          >
            {isTrackPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={stopTrackPreview}
            className="p-1 text-zinc-400 hover:text-white"
            aria-label="Close music player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar — Exact primary tabs only */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F121D]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px] items-center">
          {primaryTabs.map((t) => {
            const Icon = t.icon;
            const active = !secondary && mainTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => navigateMain(t.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-purple-600 dark:text-purple-400' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">{t.label}</span>
                {t.badge ? (
                  <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-pink-500" />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Slide-Over Menu Drawer for Secondary Modules */}
      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full bg-white dark:bg-[#0F121D] border-l border-zinc-200 dark:border-zinc-800 p-5 flex flex-col overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <NexoraLogo size="sm" />
              <div className="flex items-center gap-1">
                <button
                  onClick={toggleDarkMode}
                  className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label="Toggle theme"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-1">
              {menuItems.map((m) => {
                const Icon = m.icon;
                const active = secondary === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => navigateSecondary(m.id)}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center justify-between ${
                      active
                        ? 'bg-purple-600/10 text-purple-600 dark:text-purple-400'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{m.label}</span>
                    </span>
                    {m.badge ? (
                      <span className="font-mono text-xs tabular-nums text-pink-500 font-bold">{m.badge}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen NEXORA UNIVERSE Feature Hub */}
      {secondary === 'universe' && (
        <NexoraUniverseView
          activeFeatureId={universeFeatureId}
          onSelectFeature={selectUniverseFeature}
          onExitUniverse={exitUniverse}
          onOpenProfile={handleOpenProfile}
          onStartChat={handleStartChat}
          onOpenConversation={handleOpenConversation}
          onSharePostToMessage={handleSharePostToMessage}
          onOpenSettings={() => navigateSecondary('settings')}
        />
      )}

      {/* Real WebRTC Audio / Video Call Overlay */}
      <CallOverlay />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl border ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white border-red-500'
              : toast.tone === 'success'
              ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 border-zinc-800'
              : 'bg-white dark:bg-[#191D2D] text-zinc-900 dark:text-white border-zinc-200 dark:border-zinc-700'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NexoraProvider>
        <NexoraShell />
      </NexoraProvider>
    </ErrorBoundary>
  );
}
