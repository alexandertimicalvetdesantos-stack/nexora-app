import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  MapPin,
  Link as LinkIcon,
  Pencil,
  QrCode,
  Share2,
  Lock,
  Globe,
  UserPlus,
  UserCheck,
  UserX,
  MessageSquare,
  Phone,
  Video,
  Ban,
  Camera,
  X,
  Check,
  ArrowLeft,
} from 'lucide-react';
import {
  collection,
  doc,
  updateDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, formatLastSeen, handleFirestoreError, isSafeUrl, OperationType } from '../lib/firebase';
import { uploadMediaFiles } from '../lib/api';
import { useNexora } from '../context/NexoraContext';
import { Avatar, VerifiedBadge } from './Avatar';
import { ShareNoteBar } from './ShareNoteBar';
import { PostCard } from './PostCard';
import type { PostDoc, Profile } from '../types';

const THEME_COVERS: Record<Profile['theme'], string> = {
  purple: 'linear-gradient(135deg, #4C1D95 0%, #7C3AED 50%, #EC4899 100%)',
  orange: 'linear-gradient(135deg, #9A3412 0%, #F97316 55%, #EC4899 100%)',
  pink: 'linear-gradient(135deg, #831843 0%, #EC4899 55%, #7C3AED 100%)',
  slate: 'linear-gradient(135deg, #0F172A 0%, #334155 100%)',
};

interface ProfileViewProps {
  targetUid?: string;
  onBack?: () => void;
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
}

export function ProfileView({
  targetUid,
  onBack,
  onOpenProfile,
  onStartChat,
  onSharePostToMessage,
}: ProfileViewProps) {
  const {
    user,
    profilesMap,
    bookmarks,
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
    showToast,
  } = useNexora();

  const myUid = user?.uid || '';
  const profileUid = targetUid || myUid;
  const isOwn = profileUid === myUid;
  const profile = profilesMap[profileUid];
  const status = getFriendshipStatus(profileUid);
  const friendUids = useMemo(() => getFriendUids(profileUid), [getFriendUids, profileUid]);
  const mutualUids = useMemo(() => (isOwn ? [] : getMutualFriendUids(profileUid)), [getMutualFriendUids, isOwn, profileUid]);

  const [tab, setTab] = useState<'posts' | 'reels' | 'tagged' | 'saved' | 'friends'>('posts');
  const [allPosts, setAllPosts] = useState<PostDoc[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  // Edit form fields
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [theme, setTheme] = useState<Profile['theme']>('purple');
  const [isPrivate, setIsPrivate] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    let sharedPosts: PostDoc[] = [];
    let ownPosts: PostDoc[] = [];
    const sync = () => {
      const map = new Map<string, PostDoc>();
      for (const p of sharedPosts) map.set(p.id, p);
      for (const p of ownPosts) map.set(p.id, p);
      const items = Array.from(map.values());
      items.sort((a, b) => {
        const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return bm - am;
      });
      setAllPosts(items);
    };

    const unsubShared = onSnapshot(
      query(
        collection(db, 'posts'),
        where('isDraft', '==', false),
        where('privacy', 'in', ['public', 'friends']),
        limit(120)
      ),
      (snap) => {
        sharedPosts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }));
        sync();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
    );

    const unsubOwn = onSnapshot(
      query(collection(db, 'posts'), where('authorUid', '==', myUid), limit(100)),
      (snap) => {
        ownPosts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }));
        sync();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
    );

    return () => {
      unsubShared();
      unsubOwn();
    };
  }, [myUid]);

  const openEdit = () => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setLocation(profile.location || '');
    setWebsite(profile.website || '');
    setTheme(profile.theme || 'purple');
    setIsPrivate(Boolean(profile.isPrivate));
    setEditOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!myUid) return;
    const cleanUser = username.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 40);
    if (cleanUser.length < 2 || !displayName.trim()) {
      showToast('Display name and valid username (min 2 chars) are required.', 'info');
      return;
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, 'profiles', myUid), {
        displayName: displayName.trim().slice(0, 80),
        username: cleanUser,
        bio: bio.trim().slice(0, 300),
        location: location.trim().slice(0, 100),
        website: website.trim().slice(0, 200),
        theme,
        isPrivate,
        updatedAt: serverTimestamp(),
      });
      setEditOpen(false);
      showToast('Profile updated.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${myUid}`);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (field: 'photoURL' | 'coverURL', file?: File) => {
    if (!myUid || !file) return;
    try {
      const [res] = await uploadMediaFiles([file]);
      await updateDoc(doc(db, 'profiles', myUid), {
        [field]: res.url,
        updatedAt: serverTimestamp(),
      });
      showToast(field === 'photoURL' ? 'Profile picture updated.' : 'Cover photo updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto py-20 text-center text-zinc-500">
        <p className="text-sm">Loading profile...</p>
      </div>
    );
  }

  const canViewPrivateContent = isOwn || !profile.isPrivate || status === 'FRIENDS';
  const savedIds = new Set(bookmarks.map((b) => b.postId));
  const userPosts = allPosts.filter((p) => p.authorUid === profileUid && p.kind !== 'reel' && !p.isDraft);
  const userReels = allPosts.filter((p) => p.authorUid === profileUid && p.kind === 'reel' && !p.isDraft);
  const taggedPosts = allPosts.filter(
    (p) => !p.isDraft && (p.mentions || []).some((m) => m.toLowerCase() === `@${profile.username.toLowerCase()}`)
  );
  const savedPosts = isOwn ? allPosts.filter((p) => savedIds.has(p.id) && !p.isDraft) : [];

  const isOnline = onlineUids.has(profile.uid);
  const profileShareUrl = `${window.location.origin}/?u=${encodeURIComponent(profile.username)}`;

  return (
    <div className="max-w-3xl mx-auto w-full">
      {onBack && (
        <button
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
      )}

      {/* MANDATORY REQUIREMENT: Share Note appears at the VERY TOP of the Profile screen, ABOVE the profile header */}
      <ShareNoteBar variant="profile" targetUid={profileUid} onOpenProfile={onOpenProfile} />

      {/* Profile Header Card */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden mb-6">
        {/* Cover Photo */}
        <div
          className="relative h-40 sm:h-52 w-full"
          style={{ background: THEME_COVERS[profile.theme || 'purple'] }}
        >
          {profile.coverURL && isSafeUrl(profile.coverURL) && (
            <img
              src={profile.coverURL}
              alt="Cover"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          {isOwn && (
            <label className="cursor-pointer absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm">
              <Camera className="w-3.5 h-3.5" /> Cover
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePhotoUpload('coverURL', e.target.files?.[0])}
              />
            </label>
          )}
        </div>

        {/* Avatar + Action Row */}
        <div className="px-5 sm:px-7 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 relative z-10">
            <div className="relative inline-block w-fit">
              <div className="p-1 rounded-full bg-white dark:bg-[#131622]">
                <Avatar
                  src={profile.photoURL}
                  name={profile.displayName}
                  size="2xl"
                  showStatus
                  isOnline={isOnline}
                />
              </div>
              {isOwn && (
                <label
                  title="Change profile picture"
                  className="cursor-pointer absolute bottom-2 right-2 w-8 h-8 rounded-full bg-zinc-900 text-white border-2 border-white dark:border-[#131622] flex items-center justify-center hover:bg-purple-600 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoUpload('photoURL', e.target.files?.[0])}
                  />
                </label>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-2">
              {isOwn ? (
                <>
                  <button
                    onClick={openEdit}
                    className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Profile
                  </button>
                  <button
                    onClick={() => setQrOpen(true)}
                    className="min-h-[36px] min-w-[36px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center"
                    title="QR Profile"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(profileShareUrl).catch(() => {});
                      showToast('Profile link copied.', 'success');
                    }}
                    className="min-h-[36px] min-w-[36px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center"
                    title="Share Profile"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  {status === 'NONE' && (
                    <button
                      onClick={() => sendFriendRequest(profile.uid)}
                      className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Add Friend
                    </button>
                  )}
                  {status === 'REQUEST_SENT' && (
                    <button
                      onClick={() => cancelFriendRequest(profile.uid)}
                      className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold"
                    >
                      Request Sent (Cancel)
                    </button>
                  )}
                  {status === 'REQUEST_RECEIVED' && (
                    <>
                      <button
                        onClick={() => acceptFriendRequest(profile.uid)}
                        className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Accept Request
                      </button>
                      <button
                        onClick={() => rejectFriendRequest(profile.uid)}
                        className="px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {status === 'FRIENDS' && (
                    <button
                      onClick={() => removeFriend(profile.uid)}
                      className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-red-500/40 hover:text-red-500"
                    >
                      <UserCheck className="w-3.5 h-3.5" /> Friends
                    </button>
                  )}
                  {status === 'BLOCKED' ? (
                    <button
                      onClick={() => unblockUser(profile.uid)}
                      className="px-3.5 py-2 rounded-xl bg-red-600/10 text-red-600 text-xs font-semibold"
                    >
                      Unblock
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => onStartChat(profile.uid)}
                        className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Message
                      </button>
                      <button
                        onClick={() => startCall(profile.uid, 'audio')}
                        className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-purple-600 hover:text-white"
                        title="Audio Call"
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => startCall(profile.uid, 'video')}
                        className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-pink-500 hover:text-white"
                        title="Video Call"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => blockUser(profile.uid, 'block')}
                        className="p-2 rounded-xl text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
                        title="Block User"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Identity, Bio & STRICTLY Friends Count (NEVER Followers / Following) */}
          <div className="mt-4">
            <h1 className="font-display font-extrabold text-2xl text-zinc-950 dark:text-white flex items-center gap-1.5">
              <span>{profile.displayName}</span>
              {profile.isVerified && <VerifiedBadge className="w-5 h-5" />}
            </h1>
            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              <span>@{profile.username}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-pink-500' : 'bg-yellow-400'}`} />
                {isOnline ? 'Online' : formatLastSeen(lastSeenMap[profile.uid])}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {profile.isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                {profile.isPrivate ? 'Private profile' : 'Public profile'}
              </span>
            </div>

            {profile.bio && (
              <p className="mt-3 text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                {profile.bio}
              </p>
            )}

            <div className="mt-3 flex items-center flex-wrap gap-x-4 gap-y-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {profile.location}
                </span>
              )}
              {profile.website && isSafeUrl(profile.website) && (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400 hover:underline"
                >
                  <LinkIcon className="w-3.5 h-3.5" /> {profile.website.replace(/^https?:\/\//, '')}
                </a>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-6 text-sm">
              <button onClick={() => setTab('friends')} className="hover:underline">
                <span className="font-display font-bold tabular-nums text-zinc-950 dark:text-white">
                  {friendUids.length}
                </span>{' '}
                <span className="text-zinc-500 text-xs">Friends</span>
              </button>
              <div>
                <span className="font-display font-bold tabular-nums text-zinc-950 dark:text-white">
                  {userPosts.length}
                </span>{' '}
                <span className="text-zinc-500 text-xs">Posts</span>
              </div>
              <div>
                <span className="font-display font-bold tabular-nums text-zinc-950 dark:text-white">
                  {userReels.length}
                </span>{' '}
                <span className="text-zinc-500 text-xs">Reels</span>
              </div>
              {!isOwn && (
                <div className="text-xs text-zinc-500">
                  <span className="font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                    {mutualUids.length}
                  </span>{' '}
                  mutual friends
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Content Tabs */}
      {!canViewPrivateContent ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-14 text-center px-6">
          <Lock className="w-8 h-8 mx-auto text-zinc-400 mb-2" />
          <p className="font-display font-bold text-base">This profile is private</p>
          <p className="text-xs text-zinc-500 mt-1">Become friends with {profile.displayName} to view their posts and friends list.</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 mb-5 overflow-x-auto no-scrollbar">
            {(['posts', 'reels', 'tagged', ...(isOwn ? ['saved'] : []), 'friends'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t as typeof tab)}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold capitalize whitespace-nowrap ${
                  tab === t ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm' : 'text-zinc-500'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {tab === 'posts' && (
            userPosts.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No posts yet.
              </p>
            ) : (
              <div className="space-y-5">
                {userPosts.map((p) => (
                  <PostCard key={p.id} post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
                ))}
              </div>
            )
          )}

          {tab === 'reels' && (
            userReels.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No reels uploaded yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {userReels.map((r) => (
                  <div key={r.id} className="aspect-[9/16] rounded-2xl overflow-hidden bg-black relative">
                    <video src={r.mediaUrls[0]} controls className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'tagged' && (
            taggedPosts.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No tagged posts yet. Mention @{profile.username} in a post to tag.
              </p>
            ) : (
              <div className="space-y-5">
                {taggedPosts.map((p) => (
                  <PostCard key={p.id} post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
                ))}
              </div>
            )
          )}

          {tab === 'saved' && isOwn && (
            savedPosts.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No saved posts yet. Bookmark any post or reel to keep it here.
              </p>
            ) : (
              <div className="space-y-5">
                {savedPosts.map((p) => (
                  <PostCard key={p.id} post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
                ))}
              </div>
            )
          )}

          {tab === 'friends' && (
            friendUids.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No friends added yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {friendUids.map((fid) => {
                  const fp = profilesMap[fid];
                  if (!fp) return null;
                  return (
                    <div
                      key={fid}
                      className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex items-center justify-between"
                    >
                      <div onClick={() => onOpenProfile(fid)} className="flex items-center gap-3 cursor-pointer min-w-0">
                        <Avatar src={fp.photoURL} name={fp.displayName} size="md" showStatus isOnline={onlineUids.has(fid)} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{fp.displayName}</p>
                          <p className="text-xs text-zinc-500 truncate">@{fp.username}</p>
                        </div>
                      </div>
                      {isOwn && (
                        <button
                          onClick={() => removeFriend(fid)}
                          title="Remove Friend"
                          className="p-2 text-zinc-400 hover:text-red-500"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}
        </>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg">Edit Profile</h3>
              <button onClick={() => setEditOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Display Name</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Username</span>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Bio</span>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, 300))}
                  rows={3}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none resize-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Location</span>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Website (https://...)</span>
                <input
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>
              <div>
                <span className="text-xs font-medium text-zinc-500 block mb-1.5">Profile Theme</span>
                <div className="flex gap-2">
                  {(['purple', 'orange', 'pink', 'slate'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTheme(t)}
                      className={`flex-1 py-2 rounded-xl text-xs font-semibold capitalize border ${
                        theme === t ? 'border-purple-600 bg-purple-600/10 text-purple-600 dark:text-purple-300' : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center justify-between pt-2">
                <span className="text-xs font-medium">Private Profile (Friends only)</span>
                <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="w-4 h-4 accent-purple-600" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setEditOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500">
                Cancel
              </button>
              <button
                disabled={saving}
                onClick={handleSaveProfile}
                className="px-5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Profile Modal */}
      {qrOpen && (
        <div onClick={() => setQrOpen(false)} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 text-center"
          >
            <h3 className="font-display font-bold text-lg mb-1">{profile.displayName}</h3>
            <p className="text-xs text-zinc-500 mb-4">@{profile.username} · NEXORA QR</p>
            <div className="inline-block p-4 rounded-2xl bg-white shadow-inner border border-zinc-200">
              <QRCodeSVG value={profileShareUrl} size={180} fgColor="#18181B" />
            </div>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(profileShareUrl).catch(() => {});
                showToast('Profile link copied.', 'success');
              }}
              className="mt-5 w-full py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold"
            >
              Copy Profile Link
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
