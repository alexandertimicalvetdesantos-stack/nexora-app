import { useState, useMemo } from 'react';
import {
  Search,
  UserPlus,
  UserCheck,
  UserX,
  MessageSquare,
  Phone,
  Video,
  Ban,
  Check,
  X,
  Users,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { formatLastSeen, formatRelativeTime } from '../lib/firebase';
import { Avatar, VerifiedBadge } from './Avatar';

type SubTab = 'friends' | 'requests' | 'suggestions' | 'online' | 'history' | 'blocked';

interface FriendsViewProps {
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
}

export function FriendsView({ onOpenProfile, onStartChat }: FriendsViewProps) {
  const {
    user,
    profilesList,
    profilesMap,
    friendRequests,
    blocks,
    onlineUids,
    lastSeenMap,
    getFriendUids,
    getMutualFriendUids,
    getFriendshipStatus,
    sendFriendRequest,
    cancelFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    removeFriend,
    blockUser,
    unblockUser,
    startCall,
  } = useNexora();

  const myUid = user?.uid || '';
  const [tab, setTab] = useState<SubTab>('friends');
  const [search, setSearch] = useState('');

  const myFriendUids = useMemo(() => getFriendUids(myUid), [getFriendUids, myUid]);
  const myFriends = useMemo(
    () => myFriendUids.map((id) => profilesMap[id]).filter(Boolean),
    [myFriendUids, profilesMap]
  );

  const incomingRequests = useMemo(
    () => friendRequests.filter((r) => r.toUid === myUid && r.status === 'pending'),
    [friendRequests, myUid]
  );
  const outgoingRequests = useMemo(
    () => friendRequests.filter((r) => r.fromUid === myUid && r.status === 'pending'),
    [friendRequests, myUid]
  );
  const requestHistory = useMemo(
    () => friendRequests.filter((r) => r.status !== 'pending'),
    [friendRequests]
  );

  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profilesList
      .filter((p) => p.uid !== myUid && getFriendshipStatus(p.uid) === 'NONE')
      .filter(
        (p) =>
          !q ||
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q)
      )
      .sort((a, b) => getMutualFriendUids(b.uid).length - getMutualFriendUids(a.uid).length);
  }, [getFriendshipStatus, getMutualFriendUids, myUid, profilesList, search]);

  const filteredFriends = useMemo(() => {
    const q = search.trim().toLowerCase();
    return myFriends.filter(
      (p) =>
        !q ||
        p.displayName.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q)
    );
  }, [myFriends, search]);

  const searchDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return profilesList.filter(
      (p) =>
        p.uid !== myUid &&
        (p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q))
    );
  }, [myUid, profilesList, search]);

  const onlineFriends = filteredFriends.filter((p) => onlineUids.has(p.uid));
  const offlineFriends = filteredFriends.filter((p) => !onlineUids.has(p.uid));

  const tabs: Array<{ id: SubTab; label: string; count?: number }> = [
    { id: 'friends', label: 'Friends', count: myFriends.length },
    { id: 'requests', label: 'Requests', count: incomingRequests.length },
    { id: 'suggestions', label: 'Suggestions' },
    { id: 'online', label: 'Online', count: onlineFriends.length },
    { id: 'history', label: 'History' },
    { id: 'blocked', label: 'Blocked', count: blocks.length },
  ];

  const renderMutuals = (targetUid: string) => {
    const muts = getMutualFriendUids(targetUid);
    if (muts.length === 0) return 'No mutual friends yet';
    return `${muts.length} mutual friend${muts.length === 1 ? '' : 's'}`;
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-zinc-950 dark:text-white">Friends</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Mutual friendships only ·{' '}
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-pink-500 inline-block" /> Online
            </span>{' '}
            ·{' '}
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" /> Offline
            </span>
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people & friends..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              tab === t.id
                ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                : 'bg-zinc-100 dark:bg-[#131622] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <span>{t.label}</span>
            {typeof t.count === 'number' && (
              <span className="font-mono tabular-nums opacity-75">({t.count})</span>
            )}
          </button>
        ))}
      </div>

      {/* Global Live Friend Search Results (shows all 7 relationship states immediately) */}
      {search.trim().length > 0 && (
        <section className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              People Matching &ldquo;{search.trim()}&rdquo; ({searchDirectory.length})
            </h2>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs font-semibold text-purple-600 hover:underline"
            >
              Clear
            </button>
          </div>
          {searchDirectory.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">No registered NEXORA users match this search.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchDirectory.map((p) => {
                const st = getFriendshipStatus(p.uid);
                return (
                  <div key={p.uid} className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 p-3 flex flex-wrap items-center justify-between gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(p.uid)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 basis-[175px] text-left cursor-pointer touch-manipulation"
                    >
                      <Avatar src={p.photoURL} name={p.displayName} size="md" showStatus isOnline={onlineUids.has(p.uid)} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate flex items-center gap-1">
                          {p.displayName} {p.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                        </p>
                        <p className="text-xs text-zinc-500 truncate">@{p.username} · {renderMutuals(p.uid)}</p>
                      </div>
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {st === 'NONE' && (
                        <button
                          type="button"
                          onClick={() => sendFriendRequest(p.uid)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 touch-manipulation cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> Add Friend
                        </button>
                      )}
                      {st === 'REQUEST_SENT' && (
                        <button
                          type="button"
                          onClick={() => cancelFriendRequest(p.uid)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-200/60 dark:hover:bg-zinc-800 touch-manipulation cursor-pointer"
                        >
                          Cancel Request
                        </button>
                      )}
                      {st === 'REQUEST_RECEIVED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => acceptFriendRequest(p.uid)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold touch-manipulation cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectFriendRequest(p.uid)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold touch-manipulation cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {st === 'FRIENDS' && (
                        <button
                          type="button"
                          onClick={() => removeFriend(p.uid)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:border-red-500/40 hover:text-red-500 touch-manipulation cursor-pointer"
                        >
                          Unfriend
                        </button>
                      )}
                      {st === 'BLOCKED' && (
                        <button
                          type="button"
                          onClick={() => unblockUser(p.uid)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-red-600/10 text-red-600 text-xs font-semibold touch-manipulation cursor-pointer"
                        >
                          Unblock
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* All Friends */}
      {tab === 'friends' && (
        filteredFriends.length === 0 ? (
          <EmptyCard
            icon={<Users className="w-9 h-9 text-zinc-400" />}
            title="No friends yet"
            body="Only accepted mutual friend requests appear here. Open Suggestions to connect with real NEXORA members."
            actionLabel="Browse Suggestions"
            onAction={() => setTab('suggestions')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredFriends.map((p) => {
              const isOnline = onlineUids.has(p.uid);
              return (
                <div
                  key={p.uid}
                  className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(p.uid)}
                    className="flex items-center gap-3 min-w-0 flex-1 basis-[185px] text-left cursor-pointer touch-manipulation"
                  >
                    <Avatar src={p.photoURL} name={p.displayName} size="lg" showStatus isOnline={isOnline} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-950 dark:text-white truncate flex items-center gap-1">
                        {p.displayName} {p.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                      </p>
                      <p className="text-xs text-zinc-500 truncate">@{p.username} · {renderMutuals(p.uid)}</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {isOnline ? 'Active now' : formatLastSeen(lastSeenMap[p.uid])}
                      </p>
                    </div>
                  </button>
                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartChat(p.uid)}
                      title="Message"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-purple-600 hover:text-white flex items-center justify-center transition-colors touch-manipulation cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall(p.uid, 'audio')}
                      title="Audio Call"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-pink-500 hover:text-white flex items-center justify-center transition-colors touch-manipulation cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall(p.uid, 'video')}
                      title="Video Call"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-orange-500 hover:text-white flex items-center justify-center transition-colors touch-manipulation cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriend(p.uid)}
                      title="Unfriend"
                      className="min-h-[38px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-red-500/10 hover:border-red-500/40 text-zinc-600 dark:text-zinc-300 hover:text-red-500 text-xs font-semibold inline-flex items-center gap-1 transition-colors touch-manipulation cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" /> Unfriend
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Friend Requests (Incoming + Sent) */}
      {tab === 'requests' && (
        <div className="space-y-6">
          <section>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white mb-3">
              Received Requests ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 ? (
              <p className="text-xs text-zinc-500 bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center">
                No pending friend requests received.
              </p>
            ) : (
              <div className="space-y-2.5">
                {incomingRequests.map((r) => {
                  const p = profilesMap[r.fromUid];
                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(r.fromUid)}
                        className="flex items-center gap-3 min-w-0 flex-1 basis-[175px] text-left cursor-pointer touch-manipulation"
                      >
                        <Avatar src={p?.photoURL} name={p?.displayName} size="md" showStatus isOnline={onlineUids.has(r.fromUid)} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{p?.displayName || 'Member'}</p>
                          <p className="text-xs text-zinc-500 truncate">{renderMutuals(r.fromUid)} · {formatRelativeTime(r.createdAt)}</p>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => acceptFriendRequest(r.fromUid)}
                          className="min-h-[38px] px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 touch-manipulation cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectFriendRequest(r.fromUid)}
                          className="min-h-[38px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 touch-manipulation cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white mb-3">
              Sent Requests ({outgoingRequests.length})
            </h2>
            {outgoingRequests.length === 0 ? (
              <p className="text-xs text-zinc-500 bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center">
                No outgoing requests pending.
              </p>
            ) : (
              <div className="space-y-2.5">
                {outgoingRequests.map((r) => {
                  const p = profilesMap[r.toUid];
                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(r.toUid)}
                        className="flex items-center gap-3 min-w-0 flex-1 basis-[175px] text-left cursor-pointer touch-manipulation"
                      >
                        <Avatar src={p?.photoURL} name={p?.displayName} size="md" showStatus isOnline={onlineUids.has(r.toUid)} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{p?.displayName || 'Member'}</p>
                          <p className="text-xs text-zinc-500 truncate">Request sent · {formatRelativeTime(r.updatedAt)}</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelFriendRequest(r.toUid)}
                        className="min-h-[38px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0 touch-manipulation cursor-pointer"
                      >
                        Cancel Request
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* People You May Know (Real registered accounts only) */}
      {tab === 'suggestions' && (
        suggestions.length === 0 ? (
          <EmptyCard
            icon={<UserCheck className="w-9 h-9 text-zinc-400" />}
            title="No other registered users to suggest yet"
            body="Invite a friend to sign in to NEXORA with their Google account — they will appear here automatically with real mutual friend counts."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {suggestions.map((p) => (
              <div
                key={p.uid}
                className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 min-w-0"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(p.uid)}
                  className="flex items-center gap-3 min-w-0 flex-1 basis-[175px] text-left cursor-pointer touch-manipulation"
                >
                  <Avatar src={p.photoURL} name={p.displayName} size="lg" showStatus isOnline={onlineUids.has(p.uid)} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate flex items-center gap-1">
                      {p.displayName} {p.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">@{p.username}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">{renderMutuals(p.uid)}</p>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => sendFriendRequest(p.uid)}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 touch-manipulation cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add Friend
                  </button>
                  <button
                    type="button"
                    onClick={() => blockUser(p.uid, 'block')}
                    title="Block user"
                    className="min-h-[38px] min-w-[38px] rounded-xl text-zinc-400 hover:text-red-500 hover:bg-red-500/10 flex items-center justify-center touch-manipulation cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Online / Offline real WebSocket presence */}
      {tab === 'online' && (
        <div className="space-y-6">
          <div>
            <h2 className="text-sm font-semibold mb-2.5 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-pink-500" /> Online Now ({onlineFriends.length})
            </h2>
            {onlineFriends.length === 0 ? (
              <p className="text-xs text-zinc-500 p-5 rounded-2xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No friends are currently connected.
              </p>
            ) : (
              <div className="space-y-2">
                {onlineFriends.map((p) => (
                  <div key={p.uid} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-wrap items-center justify-between gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(p.uid)}
                      className="flex items-center gap-3 min-w-0 flex-1 basis-[175px] text-left cursor-pointer touch-manipulation"
                    >
                      <Avatar src={p.photoURL} name={p.displayName} size="md" showStatus isOnline />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{p.displayName}</p>
                        <p className="text-xs text-pink-500">Active now</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartChat(p.uid)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold shrink-0 touch-manipulation cursor-pointer"
                    >
                      Message
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="text-sm font-semibold mb-2.5 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> Offline ({offlineFriends.length})
            </h2>
            {offlineFriends.length === 0 ? (
              <p className="text-xs text-zinc-500 p-5 rounded-2xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No offline friends.
              </p>
            ) : (
              <div className="space-y-2">
                {offlineFriends.map((p) => (
                  <div key={p.uid} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-wrap items-center justify-between gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(p.uid)}
                      className="flex items-center gap-3 min-w-0 flex-1 basis-[175px] text-left cursor-pointer touch-manipulation"
                    >
                      <Avatar src={p.photoURL} name={p.displayName} size="md" showStatus isOnline={false} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{p.displayName}</p>
                        <p className="text-xs text-zinc-500 truncate">{formatLastSeen(lastSeenMap[p.uid])}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartChat(p.uid)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold shrink-0 touch-manipulation cursor-pointer"
                    >
                      Message
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* History */}
      {tab === 'history' && (
        requestHistory.length === 0 ? (
          <EmptyCard icon={<Clock className="w-9 h-9 text-zinc-400" />} title="No request history" body="Accepted, rejected, and cancelled friend requests are recorded here." />
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
            {requestHistory.map((r) => {
              const otherUid = r.fromUid === myUid ? r.toUid : r.fromUid;
              const p = profilesMap[otherUid];
              return (
                <div key={r.id} className="p-4 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-3">
                    <Avatar src={p?.photoURL} name={p?.displayName} size="sm" />
                    <div>
                      <p className="font-semibold">{p?.displayName || otherUid}</p>
                      <p className="text-xs text-zinc-500">
                        {r.fromUid === myUid ? 'Sent' : 'Received'} · {formatRelativeTime(r.updatedAt)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium capitalize text-zinc-600 dark:text-zinc-300">{r.status}</span>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Blocked & Restricted */}
      {tab === 'blocked' && (
        blocks.length === 0 ? (
          <EmptyCard icon={<ShieldAlert className="w-9 h-9 text-zinc-400" />} title="No blocked users" body="Blocked or restricted accounts appear here and can be unblocked at any time." />
        ) : (
          <div className="space-y-2.5">
            {blocks.map((b) => {
              const p = profilesMap[b.blockedUid];
              return (
                <div key={b.id} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar src={p?.photoURL} name={p?.displayName} size="sm" />
                    <div>
                      <p className="text-sm font-semibold">{p?.displayName || b.blockedUid}</p>
                      <p className="text-xs text-zinc-500 capitalize">{b.kind}ed</p>
                    </div>
                  </div>
                  <button
                    onClick={() => unblockUser(b.blockedUid)}
                    className="px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Unblock
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}

function EmptyCard({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-14 px-6 text-center">
      <div className="flex justify-center mb-3">{icon}</div>
      <h3 className="font-display font-bold text-lg text-zinc-900 dark:text-white">{title}</h3>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto mt-1">{body}</p>
      {actionLabel && onAction && (
        <button onClick={onAction} className="mt-5 px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
