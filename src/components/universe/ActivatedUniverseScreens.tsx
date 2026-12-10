import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Send,
  Loader2,
  Trash2,
  Users,
  Upload,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Sparkles,
  PhoneCall,
  Video,
  Trophy,
  Zap,
  Flame,
  Heart,
  Layers,
  Building2,
  ArrowUpRight,
  Film,
  Scissors,
  Camera,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Radio,
  BarChart3,
  FolderHeart,
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  arrayUnion,
  increment,
} from 'firebase/firestore';
import { db, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import {
  callNexoraChatGpt,
  fetchSportsScoreboard,
  streamNexoraAI,
  uploadMediaFiles,
  type SportsMatch,
} from '../../lib/api';
import { useLiveRoom } from '../../lib/liveRoom';
import { useNexora } from '../../context/NexoraContext';
import { Avatar } from '../Avatar';
import type { PostDoc } from '../../types';

interface UniverseRoomDoc {
  id: string;
  kind: string;
  title: string;
  subtitle?: string;
  topic?: string;
  mood?: string;
  mediaUrl?: string;
  hostUid: string;
  privacy: 'public' | 'friends';
  memberUids: string[];
  branches?: string[];
  stateJson?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface RoomEntryDoc {
  id: string;
  authorUid: string;
  text: string;
  branch?: string;
  kind?: string;
  mediaUrl?: string;
  metaJson?: string;
  createdAt?: unknown;
}

function getMs(ts: unknown): number {
  return (ts as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
}

function useUniverseRooms(kind: string, myUid: string, scope: 'public' | 'member' = 'public') {
  const [rooms, setRooms] = useState<UniverseRoomDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!myUid) return;
    setLoading(true);
    setError(null);
    const q =
      scope === 'public'
        ? query(collection(db, 'universeRooms'), where('privacy', '==', 'public'), limit(60))
        : query(collection(db, 'universeRooms'), where('memberUids', 'array-contains', myUid), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<UniverseRoomDoc, 'id'>) }))
          .filter((r) => r.kind === kind)
          .sort((a, b) => getMs(b.updatedAt) - getMs(a.updatedAt));
        setRooms(list);
        setLoading(false);
      },
      (err) => {
        setError(err instanceof Error ? err.message : 'Unable to load rooms.');
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'universeRooms');
      }
    );
    return unsub;
  }, [kind, myUid, scope]);

  return { rooms, loading, error };
}

function useRoomEntries(roomId: string | null) {
  const [entries, setEntries] = useState<RoomEntryDoc[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!roomId) {
      setEntries([]);
      return;
    }
    setLoading(true);
    const unsub = onSnapshot(
      query(collection(db, 'universeRooms', roomId, 'entries'), limit(120)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoomEntryDoc, 'id'>) }))
          .sort((a, b) => getMs(a.createdAt) - getMs(b.createdAt));
        setEntries(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `universeRooms/${roomId}/entries`);
      }
    );
    return unsub;
  }, [roomId]);

  return { entries, loading };
}

/* ==================== 1. PARALLEL CHAT WORLD ==================== */
export function ParallelChatWorldScreen() {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friendUids = getFriendUids(myUid);
  const { rooms, loading } = useUniverseRooms('parallel_chat', myUid, 'member');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeRoom = rooms.find((r) => r.id === selectedId) || rooms[0] || null;
  const [activeBranch, setActiveBranch] = useState('General');
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [newBranchName, setNewBranchName] = useState('');
  const [draft, setDraft] = useState('');
  const [creating, setCreating] = useState(false);

  const { entries } = useRoomEntries(activeRoom?.id || null);
  const { memberUids: liveUids } = useLiveRoom(activeRoom ? `pchat:${activeRoom.id}` : null);

  const branches = activeRoom?.branches?.length ? activeRoom.branches : ['General', 'Plans', 'Ideas'];
  useEffect(() => {
    if (!branches.includes(activeBranch)) setActiveBranch(branches[0]);
  }, [activeRoom?.id, branches.join('|')]);

  const branchEntries = entries.filter((e) => (e.branch || 'General') === activeBranch);

  const handleCreateRoom = async () => {
    if (!newRoomTitle.trim() || !myUid || creating) return;
    setCreating(true);
    try {
      const members = Array.from(new Set([myUid, ...selectedFriends]));
      const ref = await addDoc(collection(db, 'universeRooms'), {
        kind: 'parallel_chat',
        title: newRoomTitle.trim().slice(0, 120),
        hostUid: myUid,
        privacy: 'friends',
        memberUids: members,
        branches: ['General', 'Plans', 'Ideas'],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(ref.id);
      setNewRoomTitle('');
      setSelectedFriends([]);
      showToast('Parallel Chat World room created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create room.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleAddBranch = async () => {
    const clean = newBranchName.trim().slice(0, 32);
    if (!clean || !activeRoom || branches.includes(clean) || branches.length >= 12) return;
    try {
      await updateDoc(doc(db, 'universeRooms', activeRoom.id), {
        branches: [...branches, clean],
        updatedAt: serverTimestamp(),
      });
      setActiveBranch(clean);
      setNewBranchName('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add branch.', 'error');
    }
  };

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !activeRoom || !myUid) return;
    setDraft('');
    try {
      await addDoc(collection(db, 'universeRooms', activeRoom.id, 'entries'), {
        authorUid: myUid,
        text: text.slice(0, 1500),
        branch: activeBranch,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'universeRooms', activeRoom.id), { updatedAt: serverTimestamp() });
    } catch (err) {
      setDraft(text);
      showToast(err instanceof Error ? err.message : 'Failed to send message.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Left: rooms & creator */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
        <div>
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <Layers className="w-4 h-4 text-purple-500" /> Parallel Chat Rooms
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">Split friend conversations into parallel topic branches.</p>
        </div>

        <div className="space-y-2 border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <input
            type="text"
            value={newRoomTitle}
            onChange={(e) => setNewRoomTitle(e.target.value)}
            placeholder="New room name (e.g. Weekend Trip)"
            className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          {friendUids.length > 0 && (
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {friendUids.map((fid) => {
                const fp = profilesMap[fid];
                if (!fp) return null;
                const picked = selectedFriends.includes(fid);
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() =>
                      setSelectedFriends((prev) => (picked ? prev.filter((id) => id !== fid) : [...prev, fid]))
                    }
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      picked
                        ? 'nexora-gradient text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {fp.displayName}
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            disabled={creating || !newRoomTitle.trim()}
            onClick={handleCreateRoom}
            className="w-full py-2 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Create Parallel Room
          </button>
        </div>

        {loading ? (
          <div className="py-6 flex justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-purple-500" />
          </div>
        ) : rooms.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-6">No parallel rooms yet. Create one above.</p>
        ) : (
          <div className="space-y-1.5">
            {rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left p-3 rounded-2xl border transition-colors ${
                  activeRoom?.id === r.id
                    ? 'border-purple-500 bg-purple-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                }`}
              >
                <p className="text-sm font-semibold truncate">{r.title}</p>
                <p className="text-[11px] text-zinc-500">
                  {r.memberUids.length} member{r.memberUids.length === 1 ? '' : 's'} · {(r.branches || []).length || 3} branches
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: active room with parallel topic branches */}
      <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col min-h-[480px]">
        {!activeRoom ? (
          <div className="flex-1 flex items-center justify-center text-center p-8">
            <p className="text-sm text-zinc-500 max-w-sm">
              Select or create a Parallel Chat room to organize multi-topic conversations simultaneously with mutual friends.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <h3 className="font-display font-bold text-base">{activeRoom.title}</h3>
                <p className="text-[11px] text-zinc-500">
                  {liveUids.length > 0 ? `${liveUids.length} active in room` : `${activeRoom.memberUids.length} members`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="+ Branch"
                  className="w-24 sm:w-32 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <button
                  type="button"
                  onClick={handleAddBranch}
                  disabled={!newBranchName.trim()}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2.5">
              {branches.map((b) => {
                const count = entries.filter((e) => (e.branch || 'General') === b).length;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setActiveBranch(b)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      activeBranch === b
                        ? 'nexora-gradient text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    #{b} {count > 0 ? `(${count})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 py-2 max-h-[45vh]">
              {branchEntries.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-10">
                  No messages in <span className="font-semibold">#{activeBranch}</span> yet. Start this branch!
                </p>
              ) : (
                branchEntries.map((e) => {
                  const prof = profilesMap[e.authorUid];
                  const mine = e.authorUid === myUid;
                  return (
                    <div key={e.id} className={`flex items-start gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
                      {!mine && <Avatar src={prof?.photoURL} name={prof?.displayName} size="sm" />}
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                          mine
                            ? 'nexora-gradient text-white'
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {!mine && (
                          <p className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 mb-0.5">
                            {prof?.displayName || 'Member'}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words">{e.text}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message #${activeBranch}...`}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="min-h-[42px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

/* ==================== 2. SHARED MEDIA ROOMS (ALBUMS) ==================== */
interface SharedAlbumDoc {
  id: string;
  title: string;
  description?: string;
  coverUrl?: string;
  ownerUid: string;
  memberUids: string[];
  itemsCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface AlbumItemDoc {
  id: string;
  uploaderUid: string;
  mediaUrl: string;
  mediaKind: 'photo' | 'video';
  caption?: string;
  createdAt?: unknown;
}

export function SharedMediaRoomsScreen() {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friendUids = getFriendUids(myUid);
  const [albums, setAlbums] = useState<SharedAlbumDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [items, setItems] = useState<AlbumItemDoc[]>([]);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [pickedFriends, setPickedFriends] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'sharedAlbums'), where('memberUids', 'array-contains', myUid), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SharedAlbumDoc, 'id'>) }))
          .sort((a, b) => getMs(b.updatedAt) - getMs(a.updatedAt));
        setAlbums(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'sharedAlbums');
      }
    );
    return unsub;
  }, [myUid]);

  const activeAlbum = albums.find((a) => a.id === activeId) || albums[0] || null;

  useEffect(() => {
    if (!activeAlbum) {
      setItems([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'sharedAlbums', activeAlbum.id, 'items'), limit(80)),
      (snap) => {
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AlbumItemDoc, 'id'>) }))
            .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `sharedAlbums/${activeAlbum.id}/items`)
    );
    return unsub;
  }, [activeAlbum?.id]);

  const handleCreateAlbum = async () => {
    if (!title.trim() || !myUid) return;
    try {
      const ref = await addDoc(collection(db, 'sharedAlbums'), {
        title: title.trim().slice(0, 100),
        description: desc.trim().slice(0, 300),
        ownerUid: myUid,
        memberUids: Array.from(new Set([myUid, ...pickedFriends])),
        itemsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveId(ref.id);
      setTitle('');
      setDesc('');
      setPickedFriends([]);
      showToast('Shared Media Room created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create album.', 'error');
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !activeAlbum || !myUid || uploading) return;
    setUploading(true);
    try {
      const files = Array.from(fileList).slice(0, 5);
      const uploaded = await uploadMediaFiles(files);
      for (const f of uploaded) {
        const mediaKind: 'photo' | 'video' = f.mimeType.startsWith('video/') ? 'video' : 'photo';
        await addDoc(collection(db, 'sharedAlbums', activeAlbum.id, 'items'), {
          uploaderUid: myUid,
          mediaUrl: f.url,
          mediaKind,
          caption: caption.trim().slice(0, 240),
          createdAt: serverTimestamp(),
        });
      }
      await updateDoc(doc(db, 'sharedAlbums', activeAlbum.id), {
        itemsCount: increment(uploaded.length),
        coverUrl: uploaded[0]?.url || activeAlbum.coverUrl || '',
        updatedAt: serverTimestamp(),
      });
      setCaption('');
      showToast(`Uploaded ${uploaded.length} item${uploaded.length === 1 ? '' : 's'} to ${activeAlbum.title}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3.5">
        <div>
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <FolderHeart className="w-4 h-4 text-pink-500" /> Shared Media Rooms
          </h2>
          <p className="text-xs text-zinc-500">Co-owned photo &amp; video vaults with accepted mutual friends.</p>
        </div>
        <div className="space-y-2 border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Album title (e.g. Pokhara Trip)"
            className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          {friendUids.length > 0 && (
            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
              {friendUids.map((fid) => {
                const fp = profilesMap[fid];
                if (!fp) return null;
                const picked = pickedFriends.includes(fid);
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() =>
                      setPickedFriends((p) => (picked ? p.filter((x) => x !== fid) : [...p, fid]))
                    }
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium ${
                      picked ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {fp.displayName}
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={handleCreateAlbum}
            disabled={!title.trim()}
            className="w-full py-2 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Create Shared Album
          </button>
        </div>

        {loading ? (
          <div className="py-6 flex justify-center"><Loader2 className="w-4 h-4 animate-spin text-purple-500" /></div>
        ) : albums.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-6">No shared albums yet.</p>
        ) : (
          <div className="space-y-2">
            {albums.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setActiveId(a.id)}
                className={`w-full text-left p-3 rounded-2xl border transition-colors ${
                  activeAlbum?.id === a.id
                    ? 'border-pink-500 bg-pink-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                }`}
              >
                <p className="text-sm font-semibold truncate">{a.title}</p>
                <p className="text-[11px] text-zinc-500">
                  {a.itemsCount} item{a.itemsCount === 1 ? '' : 's'} · {a.memberUids.length} member{a.memberUids.length === 1 ? '' : 's'}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 space-y-4">
        {!activeAlbum ? (
          <div className="py-20 text-center text-sm text-zinc-500">
            Create or select a Shared Media Room to upload photos and videos with friends.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-3">
              <div>
                <h3 className="font-display font-bold text-lg">{activeAlbum.title}</h3>
                {activeAlbum.description && <p className="text-xs text-zinc-500">{activeAlbum.description}</p>}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Optional caption..."
                  className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs w-36 sm:w-48"
                />
                <label className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  Upload
                  <input
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => handleUploadFiles(e.target.files)}
                  />
                </label>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="py-16 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
                No photos or videos in this room yet. Click Upload to add the first memory!
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {items.map((it) => {
                  const up = profilesMap[it.uploaderUid];
                  return (
                    <div
                      key={it.id}
                      className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex flex-col"
                    >
                      {it.mediaKind === 'video' ? (
                        <video
                          src={it.mediaUrl}
                          controls
                          preload="metadata"
                          className="w-full aspect-square object-cover bg-black"
                        />
                      ) : (
                        <img
                          src={it.mediaUrl}
                          alt={it.caption || 'Shared photo'}
                          loading="lazy"
                          decoding="async"
                          className="w-full aspect-square object-cover"
                        />
                      )}
                      <div className="p-2 flex items-center justify-between gap-1 text-[11px]">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{up?.displayName || 'Member'}</p>
                          {it.caption && <p className="text-zinc-500 truncate">{it.caption}</p>}
                        </div>
                        {it.uploaderUid === myUid && (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteDoc(doc(db, 'sharedAlbums', activeAlbum.id, 'items', it.id));
                              await updateDoc(doc(db, 'sharedAlbums', activeAlbum.id), {
                                itemsCount: increment(-1),
                                updatedAt: serverTimestamp(),
                              });
                            }}
                            aria-label="Delete item"
                            className="p-1 text-zinc-400 hover:text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ==================== 3. FRIENDVERSE VIRTUAL ROOMS ==================== */
export function FriendVerseRoomsScreen({ onStartChat }: { onStartChat: (uid: string) => void }) {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friendUids = getFriendUids(myUid);
  const { rooms, loading } = useUniverseRooms('friendverse', myUid, 'member');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeRoom = rooms.find((r) => r.id === selectedId) || rooms[0] || null;
  const [roomName, setRoomName] = useState('');
  const [vibe, setVibe] = useState('Chill Hangout');
  const [stickyText, setStickyText] = useState('');
  const [chatText, setChatText] = useState('');

  const { entries } = useRoomEntries(activeRoom?.id || null);
  const { memberUids: liveUids } = useLiveRoom(activeRoom ? `fverse:${activeRoom.id}` : null);

  const stickies = entries.filter((e) => e.kind === 'sticky');
  const chats = entries.filter((e) => e.kind !== 'sticky');

  const createRoom = async () => {
    if (!roomName.trim() || !myUid) return;
    try {
      const ref = await addDoc(collection(db, 'universeRooms'), {
        kind: 'friendverse',
        title: roomName.trim().slice(0, 120),
        mood: vibe,
        hostUid: myUid,
        privacy: 'friends',
        memberUids: Array.from(new Set([myUid, ...friendUids])).slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(ref.id);
      setRoomName('');
      showToast('FriendVerse room opened for your mutual friends!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open room.', 'error');
    }
  };

  const postEntry = async (kind: 'chat' | 'sticky', text: string) => {
    if (!text.trim() || !activeRoom || !myUid) return;
    try {
      await addDoc(collection(db, 'universeRooms', activeRoom.id, 'entries'), {
        authorUid: myUid,
        text: text.trim().slice(0, 600),
        kind,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'universeRooms', activeRoom.id), { updatedAt: serverTimestamp() });
      if (kind === 'sticky') setStickyText('');
      else setChatText('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to post.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={roomName}
          onChange={(e) => setRoomName(e.target.value)}
          placeholder="Open a mutual-friends room (e.g. Friday Study Lounge)"
          className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <select
          value={vibe}
          onChange={(e) => setVibe(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
        >
          <option>Chill Hangout</option>
          <option>Study &amp; Focus</option>
          <option>Music &amp; Tea</option>
          <option>Matchday Hype</option>
          <option>Late Night Talk</option>
        </select>
        <button
          type="button"
          onClick={createRoom}
          disabled={!roomName.trim()}
          className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" /> Open Room
        </button>
      </div>

      {rooms.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border ${
                activeRoom?.id === r.id
                  ? 'border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-300'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131622]'
              }`}
            >
              {r.title} · {r.mood || 'Hangout'}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : !activeRoom ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No active FriendVerse rooms yet. Open one above to invite all accepted mutual friends.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Shared Sticky Note Whiteboard */}
          <div className="rounded-3xl bg-gradient-to-br from-purple-950/90 via-[#1b1530] to-pink-950/90 text-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base">{activeRoom.title} — Board</h3>
                <p className="text-xs text-white/70">
                  {activeRoom.mood} · {liveUids.length} online right now
                </p>
              </div>
              <div className="flex -space-x-2">
                {liveUids.slice(0, 5).map((uid) => (
                  <button key={uid} type="button" onClick={() => uid !== myUid && onStartChat(uid)} title={profilesMap[uid]?.displayName}>
                    <Avatar src={profilesMap[uid]?.photoURL} name={profilesMap[uid]?.displayName} size="sm" />
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 min-h-[180px] max-h-[280px] overflow-y-auto">
              {stickies.length === 0 ? (
                <p className="col-span-2 text-xs text-white/60 self-center text-center">
                  Pin a shared note, idea, or playlist suggestion to the room board.
                </p>
              ) : (
                stickies.map((s) => (
                  <div key={s.id} className="rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 p-3 text-xs space-y-1">
                    <p className="font-medium leading-snug">{s.text}</p>
                    <p className="text-[10px] text-white/60">— {profilesMap[s.authorUid]?.displayName || 'Friend'}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                postEntry('sticky', stickyText);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={stickyText}
                onChange={(e) => setStickyText(e.target.value)}
                placeholder="Pin a note to the board..."
                className="flex-1 px-3 py-2 rounded-xl bg-white/15 placeholder:text-white/50 text-xs text-white focus:outline-none"
              />
              <button type="submit" disabled={!stickyText.trim()} className="px-3.5 py-2 rounded-xl bg-white text-purple-950 text-xs font-bold disabled:opacity-40">
                Pin
              </button>
            </form>
          </div>

          {/* Live Room Chat */}
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col min-h-[340px]">
            <h3 className="font-display font-bold text-sm mb-3">Live Room Chat</h3>
            <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[260px]">
              {chats.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">Say hello to your friends in this room!</p>
              ) : (
                chats.map((c) => (
                  <div key={c.id} className="flex items-start gap-2">
                    <Avatar src={profilesMap[c.authorUid]?.photoURL} name={profilesMap[c.authorUid]?.displayName} size="sm" />
                    <div className="text-xs bg-zinc-100 dark:bg-zinc-900 rounded-2xl px-3 py-2 flex-1">
                      <span className="font-semibold text-purple-600 dark:text-purple-400">
                        {profilesMap[c.authorUid]?.displayName || 'Friend'}:{' '}
                      </span>
                      <span>{c.text}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                postEntry('chat', chatText);
              }}
              className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Chat with the room..."
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <button type="submit" disabled={!chatText.trim()} className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 4. WATCH TOGETHER & WATCH PARTY ==================== */
export function WatchTogetherScreen() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const { rooms, loading } = useUniverseRooms('watch_party', myUid, 'public');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeRoom = rooms.find((r) => r.id === selectedId) || rooms[0] || null;
  const [title, setTitle] = useState('');
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [chatText, setChatText] = useState('');
  const [bursts, setBursts] = useState<Array<{ id: number; emoji: string }>>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ignoreLocalEventRef = useRef(false);

  const { entries } = useRoomEntries(activeRoom?.id || null);

  const addBurst = (emoji: string) => {
    const id = Date.now() + Math.random();
    setBursts((prev) => [...prev.slice(-10), { id, emoji }]);
    window.setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== id)), 1800);
  };

  const { memberUids, connected, sendSync } = useLiveRoom(
    activeRoom ? `watch:${activeRoom.id}` : null,
    (evt) => {
      const p = evt.payload;
      if (p.action === 'reaction' && typeof p.emoji === 'string') {
        addBurst(p.emoji);
        return;
      }
      const v = videoRef.current;
      if (!v) return;
      ignoreLocalEventRef.current = true;
      if (typeof p.time === 'number' && Math.abs(v.currentTime - p.time) > 0.8) {
        v.currentTime = p.time;
      }
      if (p.action === 'play') {
        v.play().catch(() => {});
        setIsPlaying(true);
      } else if (p.action === 'pause') {
        v.pause();
        setIsPlaying(false);
      }
      window.setTimeout(() => {
        ignoreLocalEventRef.current = false;
      }, 250);
    }
  );

  const handleUploadVideo = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const files = await uploadMediaFiles([file]);
      if (files[0]?.url) {
        setMediaUrlInput(files[0].url);
        showToast('Video uploaded and ready for Watch Party!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Video upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateParty = async () => {
    if (!title.trim() || !myUid) return;
    const cleanUrl = mediaUrlInput.trim();
    if (cleanUrl && !isSafeUrl(cleanUrl)) {
      showToast('Please provide a valid uploaded video path or https:// URL.', 'error');
      return;
    }
    try {
      const ref = await addDoc(collection(db, 'universeRooms'), {
        kind: 'watch_party',
        title: title.trim().slice(0, 120),
        mediaUrl: cleanUrl,
        hostUid: myUid,
        privacy: 'public',
        memberUids: [myUid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(ref.id);
      setTitle('');
      setMediaUrlInput('');
      showToast('Watch Party room created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create Watch Party.', 'error');
    }
  };

  const sendReaction = (emoji: string) => {
    addBurst(emoji);
    sendSync({ action: 'reaction', emoji });
  };

  const handleSendChat = async () => {
    if (!chatText.trim() || !activeRoom || !myUid) return;
    const txt = chatText.trim();
    setChatText('');
    try {
      await addDoc(collection(db, 'universeRooms', activeRoom.id, 'entries'), {
        authorUid: myUid,
        text: txt.slice(0, 600),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      setChatText(txt);
      showToast(err instanceof Error ? err.message : 'Failed to send.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
        Real-time WebSocket playback sync works with your uploaded MP4/WebM clips or direct video links. Third-party copyrighted TV sports broadcasts require separate broadcast licensing.
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Party title (e.g. Highlights Night)"
            className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <input
            type="text"
            value={mediaUrlInput}
            onChange={(e) => setMediaUrlInput(e.target.value)}
            placeholder="Direct MP4/WebM URL or upload →"
            className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <div className="flex gap-2">
            <label className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Clip
              <input type="file" accept="video/mp4,video/webm" className="hidden" onChange={(e) => handleUploadVideo(e.target.files?.[0])} />
            </label>
            <button
              type="button"
              onClick={handleCreateParty}
              disabled={!title.trim()}
              className="flex-1 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
            >
              Start Party
            </button>
          </div>
        </div>
        {rooms.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
            {rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                  activeRoom?.id === r.id ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {r.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : !activeRoom ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No Watch Parties running yet. Upload a video clip above to launch a synchronized screening room.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-3xl bg-zinc-950 text-white overflow-hidden border border-zinc-800 relative">
            {activeRoom.mediaUrl && isSafeUrl(activeRoom.mediaUrl) ? (
              <video
                ref={videoRef}
                src={activeRoom.mediaUrl}
                controls
                onPlay={() => {
                  setIsPlaying(true);
                  if (!ignoreLocalEventRef.current) {
                    sendSync({ action: 'play', time: videoRef.current?.currentTime || 0 });
                  }
                }}
                onPause={() => {
                  setIsPlaying(false);
                  if (!ignoreLocalEventRef.current) {
                    sendSync({ action: 'pause', time: videoRef.current?.currentTime || 0 });
                  }
                }}
                onSeeked={() => {
                  if (!ignoreLocalEventRef.current) {
                    sendSync({ action: isPlaying ? 'play' : 'pause', time: videoRef.current?.currentTime || 0 });
                  }
                }}
                className="w-full aspect-video bg-black"
              />
            ) : (
              <div className="w-full aspect-video flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-purple-950 via-zinc-950 to-orange-950">
                <Film className="w-10 h-10 text-orange-400 mb-2" />
                <p className="font-display font-bold">{activeRoom.title}</p>
                <p className="text-xs text-white/60 mt-1">No video attached yet — chat and react together in real time!</p>
              </div>
            )}

            {/* Floating reaction bursts */}
            <div className="pointer-events-none absolute bottom-16 right-4 flex flex-col-reverse gap-1">
              {bursts.map((b) => (
                <span key={b.id} className="text-2xl animate-bounce">
                  {b.emoji}
                </span>
              ))}
            </div>

            <div className="p-3.5 flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90">
              <div className="flex items-center gap-2 text-xs">
                <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span className="font-semibold">{memberUids.length || 1} watching</span>
                {videoRef.current && (
                  <button
                    type="button"
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      if (v.paused) v.play().catch(() => {});
                      else v.pause();
                    }}
                    className="ml-2 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    Sync {isPlaying ? 'Pause' : 'Play'}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {['🔥', '⚽', '🎉', '😂', '👏', '❤️'].map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => sendReaction(em)}
                    className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-sm transition-transform active:scale-125"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col min-h-[320px]">
            <h3 className="font-display font-bold text-sm mb-2">Party Chat</h3>
            <div className="flex-1 overflow-y-auto space-y-2 max-h-[280px]">
              {entries.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">Drop a reaction or chat message!</p>
              ) : (
                entries.map((e) => (
                  <div key={e.id} className="text-xs bg-zinc-100 dark:bg-zinc-900 rounded-xl px-3 py-2">
                    <span className="font-semibold text-purple-600 dark:text-purple-400">
                      {profilesMap[e.authorUid]?.displayName || 'Member'}:{' '}
                    </span>
                    {e.text}
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Say something..."
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
              />
              <button type="submit" disabled={!chatText.trim()} className="px-3 py-2 rounded-xl nexora-gradient text-white disabled:opacity-50">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 5. EMOTION ROOMS (WITH WEB AUDIO AMBIENT) ==================== */
const MOODS = [
  { id: 'calm', label: 'Calm', gradient: 'from-indigo-600 to-purple-600', freq: 174, prompt: 'Take a breath and share one peaceful thought.' },
  { id: 'motivated', label: 'Motivated', gradient: 'from-orange-500 to-pink-600', freq: 285, prompt: 'What goal are you pushing forward today?' },
  { id: 'grateful', label: 'Grateful', gradient: 'from-amber-500 to-rose-500', freq: 396, prompt: 'Name one person or moment you appreciate.' },
  { id: 'creative', label: 'Creative', gradient: 'from-fuchsia-600 to-purple-600', freq: 417, prompt: 'Share a spark, sketch idea, or lyric.' },
  { id: 'focus', label: 'Deep Focus', gradient: 'from-slate-700 to-indigo-700', freq: 136.1, prompt: 'Drop your focus target for the next 30 mins.' },
  { id: 'reflective', label: 'Reflective', gradient: 'from-violet-700 to-pink-600', freq: 220, prompt: 'How is your heart feeling today?' },
];

export function EmotionRoomsScreen() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [moodId, setMoodId] = useState('calm');
  const activeMood = MOODS.find((m) => m.id === moodId) || MOODS[0];
  const roomId = `emotion_${moodId}`;
  const [checkIn, setCheckIn] = useState('');
  const [soundOn, setSoundOn] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  const { entries } = useRoomEntries(roomId);
  const { memberUids } = useLiveRoom(`emotion:${moodId}`);

  useEffect(() => {
    return () => {
      try {
        oscRef.current?.stop();
        audioCtxRef.current?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  const toggleSound = () => {
    if (soundOn) {
      try {
        oscRef.current?.stop();
        audioCtxRef.current?.close();
      } catch {
        // ignore
      }
      oscRef.current = null;
      audioCtxRef.current = null;
      setSoundOn(false);
    } else {
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = activeMood.freq;
        gain.gain.value = 0.03;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        audioCtxRef.current = ctx;
        oscRef.current = osc;
        setSoundOn(true);
      } catch {
        showToast('Web Audio is not available in this browser.', 'error');
      }
    }
  };

  useEffect(() => {
    if (oscRef.current && audioCtxRef.current) {
      oscRef.current.frequency.setTargetAtTime(activeMood.freq, audioCtxRef.current.currentTime, 0.2);
    }
  }, [activeMood.freq]);

  const handleCheckIn = async () => {
    if (!checkIn.trim() || !myUid) return;
    const text = checkIn.trim();
    setCheckIn('');
    try {
      await setDoc(
        doc(db, 'universeRooms', roomId),
        {
          kind: 'emotion',
          title: `${activeMood.label} Room`,
          mood: activeMood.id,
          hostUid: myUid,
          privacy: 'public',
          memberUids: arrayUnion(myUid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(async () => {
        // If doc already exists with a different hostUid, proceed straight to entry creation
      });
      await addDoc(collection(db, 'universeRooms', roomId, 'entries'), {
        authorUid: myUid,
        text: text.slice(0, 500),
        kind: activeMood.id,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      setCheckIn(text);
      showToast(err instanceof Error ? err.message : 'Unable to post check-in.', 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {MOODS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMoodId(m.id)}
            className={`p-3 rounded-2xl text-left transition-all border ${
              moodId === m.id
                ? `bg-gradient-to-br ${m.gradient} text-white border-transparent shadow-lg`
                : 'bg-white dark:bg-[#131622] border-zinc-200 dark:border-zinc-800 hover:border-purple-400'
            }`}
          >
            <p className="font-display font-bold text-xs">{m.label}</p>
            <p className={`text-[10px] mt-0.5 ${moodId === m.id ? 'text-white/80' : 'text-zinc-500'}`}>
              {m.freq} Hz tone
            </p>
          </button>
        ))}
      </div>

      <div className={`rounded-3xl bg-gradient-to-br ${activeMood.gradient} text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="font-display font-extrabold text-xl">{activeMood.label} Space</h2>
          <p className="text-xs text-white/80 mt-0.5">
            {activeMood.prompt} · {memberUids.length || 1} present
          </p>
        </div>
        <button
          type="button"
          onClick={toggleSound}
          className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          {soundOn ? 'Ambient On' : 'Play Ambient Tone'}
        </button>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCheckIn();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            placeholder={`Share a gentle ${activeMood.label.toLowerCase()} check-in...`}
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button
            type="submit"
            disabled={!checkIn.trim()}
            className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
          >
            Check In
          </button>
        </form>

        <div className="space-y-2.5 max-h-[45vh] overflow-y-auto">
          {entries.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8">No check-ins in {activeMood.label} yet. Leave the first warm note.</p>
          ) : (
            [...entries].reverse().map((e) => (
              <div key={e.id} className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-3.5 flex items-start gap-3">
                <Avatar src={profilesMap[e.authorUid]?.photoURL} name={profilesMap[e.authorUid]?.displayName} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">
                    {profilesMap[e.authorUid]?.displayName || 'Member'}{' '}
                    <span className="font-normal text-zinc-400">· {formatRelativeTime(e.createdAt)}</span>
                  </p>
                  <p className="text-sm text-zinc-800 dark:text-zinc-200 mt-1">{e.text}</p>
                </div>
                <Heart className="w-4 h-4 text-rose-400 shrink-0 mt-1" />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== 6. NEXORA METACITY (INTERACTIVE DISTRICT HUB) ==================== */
const DISTRICTS = [
  { id: 'plaza', name: 'Central Plaza', subtitle: 'City-wide announcements & meetups', target: 'explore-hub', gradient: 'from-purple-600 to-pink-500' },
  { id: 'sports', name: 'Sports District', subtitle: 'Live scores, arenas & predictions', target: 'live-score-center', gradient: 'from-orange-500 to-rose-600' },
  { id: 'creator', name: 'Creator Tower', subtitle: 'AI studio, reels & portfolios', target: 'ai-creator-studio', gradient: 'from-fuchsia-600 to-amber-500' },
  { id: 'academy', name: 'Academy Campus', subtitle: 'Micro-courses, quizzes & missions', target: 'future-academy', gradient: 'from-indigo-600 to-purple-600' },
  { id: 'music', name: 'Music Lounge', subtitle: 'Global licensed 30s track previews', target: 'music-room', gradient: 'from-pink-600 to-purple-700' },
  { id: 'lab', name: '2040 Observatory', subtitle: 'Parallel Life & Time Capsules', target: 'parallel-life', gradient: 'from-violet-700 to-orange-500' },
];

export function NexoraMetaCityScreen({ onOpenFeature }: { onOpenFeature: (id: string) => void }) {
  const { user, profilesMap, onlineUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [activeDistrict, setActiveDistrict] = useState(DISTRICTS[0]);
  const [postText, setPostText] = useState('');
  const roomId = `metacity_${activeDistrict.id}`;
  const { entries } = useRoomEntries(roomId);
  const { memberUids } = useLiveRoom(`city:${activeDistrict.id}`);

  const handlePost = async () => {
    if (!postText.trim() || !myUid) return;
    const text = postText.trim();
    setPostText('');
    try {
      await addDoc(collection(db, 'universeRooms', roomId, 'entries'), {
        authorUid: myUid,
        text: text.slice(0, 400),
        kind: activeDistrict.id,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      setPostText(text);
      showToast(err instanceof Error ? err.message : 'Unable to post to bulletin.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-gradient-to-br from-[#1E103C] via-[#4C1D95] to-[#BE185D] text-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-widest text-white/70">NEXORA MetaCity · Live Hub</p>
          <h2 className="font-display font-extrabold text-2xl mt-1">Explore 6 Persistent City Districts</h2>
          <p className="text-xs text-white/80 mt-1">
            {onlineUids.size} citizen{onlineUids.size === 1 ? '' : 's'} online across NEXORA · Real-time district bulletins &amp; feature portals.
          </p>
        </div>
        <Building2 className="w-10 h-10 text-white/80" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {DISTRICTS.map((d) => {
          const active = activeDistrict.id === d.id;
          return (
            <div
              key={d.id}
              className={`rounded-2xl p-4 border transition-all cursor-pointer ${
                active
                  ? `bg-gradient-to-br ${d.gradient} text-white border-transparent shadow-xl -translate-y-0.5`
                  : 'bg-white dark:bg-[#131622] border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50'
              }`}
              onClick={() => setActiveDistrict(d)}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-base">{d.name}</h3>
                  <p className={`text-xs mt-0.5 ${active ? 'text-white/80' : 'text-zinc-500'}`}>{d.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFeature(d.target);
                  }}
                  className={`p-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                    active ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                  title={`Enter ${d.name}`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base">{activeDistrict.name} Bulletin Board</h3>
            <p className="text-xs text-zinc-500">{memberUids.length || 1} active in this district right now</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenFeature(activeDistrict.target)}
            className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Enter District Portal <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handlePost();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            placeholder={`Post a live shoutout in ${activeDistrict.name}...`}
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button type="submit" disabled={!postText.trim()} className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50">
            Post
          </button>
        </form>

        <div className="space-y-2 max-h-[36vh] overflow-y-auto">
          {entries.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-6">No bulletins posted in {activeDistrict.name} yet.</p>
          ) : (
            [...entries].reverse().map((e) => (
              <div key={e.id} className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-3 flex items-start gap-2.5 text-sm">
                <Avatar src={profilesMap[e.authorUid]?.photoURL} name={profilesMap[e.authorUid]?.displayName} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">
                    {profilesMap[e.authorUid]?.displayName || 'Citizen'}{' '}
                    <span className="font-normal text-zinc-400">· {formatRelativeTime(e.createdAt)}</span>
                  </p>
                  <p className="text-xs sm:text-sm mt-0.5">{e.text}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== 7. VIRTUAL SPORTS ARENA ==================== */
export function VirtualSportsArenaScreen() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [league, setLeague] = useState('eng.1');
  const [matches, setMatches] = useState<SportsMatch[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [chant, setChant] = useState('');
  const [cheers, setCheers] = useState<Array<{ id: number; label: string }>>([]);

  const loadMatches = async (lg: string) => {
    setLoading(true);
    setErrMsg(null);
    try {
      const sport = lg === 'nba' ? 'basketball' : lg === 'cricket' ? 'cricket' : 'football';
      const data = await fetchSportsScoreboard(sport, lg);
      setMatches(data.matches || []);
      if (data.matches?.[0]) setSelectedMatchId((prev) => prev || data.matches[0].id);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to load scoreboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches(league);
  }, [league]);

  const activeMatch = matches.find((m) => m.id === selectedMatchId) || matches[0] || null;
  const roomId = activeMatch ? `stadium_${activeMatch.id}` : 'stadium_lobby';
  const { entries } = useRoomEntries(roomId);

  const pushCheer = (label: string) => {
    const id = Date.now() + Math.random();
    setCheers((p) => [...p.slice(-8), { id, label }]);
    window.setTimeout(() => setCheers((p) => p.filter((c) => c.id !== id)), 2000);
  };

  const { memberUids, sendSync } = useLiveRoom(roomId, (evt) => {
    if (typeof evt.payload.label === 'string') pushCheer(evt.payload.label);
  });

  const handleChant = async () => {
    if (!chant.trim() || !myUid) return;
    const text = chant.trim();
    setChant('');
    try {
      await addDoc(collection(db, 'universeRooms', roomId, 'entries'), {
        authorUid: myUid,
        text: text.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      setChant(text);
      showToast(err instanceof Error ? err.message : 'Failed to send chant.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            ['eng.1', 'Premier League'],
            ['esp.1', 'La Liga'],
            ['uefa.champions', 'UCL'],
            ['nba', 'NBA'],
            ['cricket', 'Cricket'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setSelectedMatchId(null);
                setLeague(k);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                league === k ? 'nexora-gradient text-white' : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => loadMatches(league)}
          className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Official Feed
        </button>
      </div>

      {errMsg ? (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-xs text-red-600 dark:text-red-300 flex items-center justify-between">
          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {errMsg}</span>
          <button type="button" onClick={() => loadMatches(league)} className="font-bold underline">Retry</button>
        </div>
      ) : loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : !activeMatch ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No live or scheduled fixtures available from ESPN for this league right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            {/* Stadium Scoreboard */}
            <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-purple-950 to-orange-950 text-white p-6 relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-white/70 mb-4">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Radio className="w-3.5 h-3.5 text-orange-400" />
                  {activeMatch.statusDetail}
                </span>
                <span>{memberUids.length || 1} fans in stadium</span>
              </div>
              <div className="grid grid-cols-3 items-center text-center gap-3">
                <div className="space-y-1.5">
                  {activeMatch.home.logo && (
                    <img src={activeMatch.home.logo} alt="" loading="lazy" className="w-12 h-12 mx-auto object-contain" />
                  )}
                  <p className="font-display font-bold text-sm sm:text-base">{activeMatch.home.name}</p>
                  {activeMatch.home.record && <p className="text-[11px] text-white/60">{activeMatch.home.record}</p>}
                </div>
                <div>
                  <p className="font-display font-extrabold text-3xl sm:text-4xl tabular-nums">
                    {activeMatch.status === 'pre'
                      ? 'VS'
                      : `${activeMatch.home.scoreText || '0'} – ${activeMatch.away.scoreText || '0'}`}
                  </p>
                  {activeMatch.venue && <p className="text-[10px] text-white/50 mt-1 truncate">{activeMatch.venue}</p>}
                </div>
                <div className="space-y-1.5">
                  {activeMatch.away.logo && (
                    <img src={activeMatch.away.logo} alt="" loading="lazy" className="w-12 h-12 mx-auto object-contain" />
                  )}
                  <p className="font-display font-bold text-sm sm:text-base">{activeMatch.away.name}</p>
                  {activeMatch.away.record && <p className="text-[11px] text-white/60">{activeMatch.away.record}</p>}
                </div>
              </div>

              {cheers.length > 0 && (
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {cheers.map((c) => (
                    <span key={c.id} className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold animate-pulse">
                      {c.label}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap justify-center gap-2">
                {['GOAL! ⚽', 'DEFENSE! 🛡️', 'WHAT A PLAY! 🔥', 'CLAP 👏', 'GG! 🏆'].map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      pushCheer(lbl);
                      sendSync({ label: lbl });
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition-transform active:scale-110"
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Match switcher */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {matches.slice(0, 10).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMatchId(m.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border ${
                    activeMatch.id === m.id
                      ? 'border-orange-500 bg-orange-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131622]'
                  }`}
                >
                  {m.shortName}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col min-h-[340px]">
            <h3 className="font-display font-bold text-sm mb-2 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-500" /> Live Fan Stand
            </h3>
            <div className="flex-1 overflow-y-auto space-y-2 max-h-[260px]">
              {entries.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">Start the crowd chant for {activeMatch.shortName}!</p>
              ) : (
                entries.map((e) => (
                  <div key={e.id} className="text-xs bg-zinc-100 dark:bg-zinc-900 rounded-xl px-3 py-2">
                    <span className="font-semibold text-orange-600 dark:text-orange-400">
                      {profilesMap[e.authorUid]?.displayName || 'Fan'}:{' '}
                    </span>
                    {e.text}
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleChant();
              }}
              className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex gap-2"
            >
              <input
                type="text"
                value={chant}
                onChange={(e) => setChant(e.target.value)}
                placeholder="Cheer with fans..."
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
              />
              <button type="submit" disabled={!chant.trim()} className="px-3 py-2 rounded-xl nexora-gradient text-white disabled:opacity-50">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 8. MULTIPLAYER QUIZ BATTLE ==================== */
interface QuizQuestion {
  q: string;
  options: string[];
  answerIndex: number;
}

interface QuizRoomState {
  topic: string;
  questions: QuizQuestion[];
  currentIndex: number;
  scores: Record<string, number>;
  answeredBy: Record<string, Record<string, number>>; // qIdx -> { uid: optionIdx }
}

export function MultiplayerQuizBattleScreen() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const { rooms, loading } = useUniverseRooms('quiz_battle', myUid, 'public');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [topic, setTopic] = useState('World Football & Science');
  const [generating, setGenerating] = useState(false);

  const activeRoom = rooms.find((r) => r.id === selectedId) || rooms[0] || null;
  const { memberUids } = useLiveRoom(activeRoom ? `quiz:${activeRoom.id}` : null);

  const state: QuizRoomState | null = useMemo(() => {
    if (!activeRoom?.stateJson) return null;
    try {
      return JSON.parse(activeRoom.stateJson) as QuizRoomState;
    } catch {
      return null;
    }
  }, [activeRoom?.stateJson]);

  const handleCreateBattle = async () => {
    if (!topic.trim() || !myUid || generating) return;
    setGenerating(true);
    try {
      const res = await callNexoraChatGpt({
        mode: 'chat',
        prompt: `Generate exactly 5 challenging multiple-choice trivia questions about "${topic.trim()}". Return STRICT valid JSON only (no markdown backticks) in this exact format: [{"q":"Question?","options":["A","B","C","D"],"answerIndex":0}]`,
      });
      const jsonStart = res.text.indexOf('[');
      const jsonEnd = res.text.lastIndexOf(']');
      if (jsonStart === -1 || jsonEnd === -1) throw new Error('AI returned an invalid quiz format. Please retry.');
      const parsed = JSON.parse(res.text.slice(jsonStart, jsonEnd + 1)) as QuizQuestion[];
      const valid = parsed
        .filter((x) => x?.q && Array.isArray(x.options) && x.options.length === 4 && typeof x.answerIndex === 'number')
        .slice(0, 5);
      if (valid.length === 0) throw new Error('No valid questions generated. Please retry.');

      const initState: QuizRoomState = {
        topic: topic.trim(),
        questions: valid,
        currentIndex: 0,
        scores: { [myUid]: 0 },
        answeredBy: {},
      };
      const ref = await addDoc(collection(db, 'universeRooms'), {
        kind: 'quiz_battle',
        title: `${topic.trim().slice(0, 80)} Battle`,
        topic: topic.trim().slice(0, 100),
        hostUid: myUid,
        privacy: 'public',
        memberUids: [myUid],
        stateJson: JSON.stringify(initState),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(ref.id);
      showToast('Live Multiplayer Quiz Battle created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate quiz.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleAnswer = async (optIdx: number) => {
    if (!activeRoom || !state || !myUid) return;
    const qKey = String(state.currentIndex);
    if (state.answeredBy[qKey]?.[myUid] !== undefined) return;
    const currentQ = state.questions[state.currentIndex];
    const isCorrect = optIdx === currentQ.answerIndex;
    const nextState: QuizRoomState = {
      ...state,
      scores: {
        ...state.scores,
        [myUid]: (state.scores[myUid] || 0) + (isCorrect ? 10 : 0),
      },
      answeredBy: {
        ...state.answeredBy,
        [qKey]: {
          ...(state.answeredBy[qKey] || {}),
          [myUid]: optIdx,
        },
      },
    };
    try {
      await updateDoc(doc(db, 'universeRooms', activeRoom.id), {
        memberUids: arrayUnion(myUid),
        stateJson: JSON.stringify(nextState),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit answer.', 'error');
    }
  };

  const handleNextQuestion = async () => {
    if (!activeRoom || !state) return;
    const nextIdx = Math.min(state.questions.length, state.currentIndex + 1);
    await updateDoc(doc(db, 'universeRooms', activeRoom.id), {
      stateJson: JSON.stringify({ ...state, currentIndex: nextIdx }),
      updatedAt: serverTimestamp(),
    });
  };

  const leaderboard = state
    ? Object.entries(state.scores)
        .map(([uid, pts]) => ({ uid, pts }))
        .sort((a, b) => b.pts - a.pts)
    : [];

  return (
    <div className="max-w-4xl mx-auto w-full space-y-4">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Trivia topic (e.g. Nepal Geography, Premier League, Space)"
          className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <button
          type="button"
          disabled={generating || !topic.trim()}
          onClick={handleCreateBattle}
          className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          Generate Live Battle
        </button>
      </div>

      {rooms.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                activeRoom?.id === r.id ? 'nexora-gradient text-white' : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {r.title}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : !activeRoom || !state ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No live quiz battles yet. Generate one above to compete head-to-head with friends in real time!
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            {state.currentIndex >= state.questions.length ? (
              <div className="py-8 text-center space-y-2">
                <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
                <h3 className="font-display font-extrabold text-xl">Battle Complete!</h3>
                <p className="text-xs text-zinc-500">
                  Winner: {profilesMap[leaderboard[0]?.uid]?.displayName || 'Champion'} ({leaderboard[0]?.pts || 0} pts)
                </p>
              </div>
            ) : (
              (() => {
                const q = state.questions[state.currentIndex];
                const myPick = state.answeredBy[String(state.currentIndex)]?.[myUid];
                return (
                  <>
                    <div className="flex items-center justify-between text-xs text-zinc-500">
                      <span className="font-semibold text-purple-600 dark:text-purple-400">
                        Question {state.currentIndex + 1} / {state.questions.length}
                      </span>
                      <span>{memberUids.length || 1} active in lobby</span>
                    </div>
                    <h3 className="font-display font-bold text-lg">{q.q}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, idx) => {
                        const revealed = myPick !== undefined;
                        const isCorrect = idx === q.answerIndex;
                        const isPicked = idx === myPick;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={revealed}
                            onClick={() => handleAnswer(idx)}
                            className={`p-3.5 rounded-2xl text-left text-sm font-medium border transition-colors ${
                              revealed
                                ? isCorrect
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : isPicked
                                  ? 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300'
                                  : 'border-zinc-200 dark:border-zinc-800 opacity-60'
                                : 'border-zinc-200 dark:border-zinc-800 hover:border-purple-500 hover:bg-purple-500/5'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {myPick !== undefined && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleNextQuestion}
                          className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold"
                        >
                          {state.currentIndex + 1 >= state.questions.length ? 'Finish Battle' : 'Next Question →'}
                        </button>
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" /> Live Scoreboard
            </h3>
            <div className="space-y-2">
              {leaderboard.map((row, idx) => (
                <div key={row.uid} className="flex items-center justify-between text-xs p-2 rounded-xl bg-zinc-50 dark:bg-zinc-900">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-zinc-400">#{idx + 1}</span>
                    <Avatar src={profilesMap[row.uid]?.photoURL} name={profilesMap[row.uid]?.displayName} size="sm" />
                    <span className="font-semibold truncate">{profilesMap[row.uid]?.displayName || 'Player'}</span>
                  </div>
                  <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{row.pts} pts</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 9. HOLOCHAT 3D (PROTOTYPE SPATIAL STAGE + WEBRTC) ==================== */
export function HoloChat3DScreen({ onStartChat }: { onStartChat: (uid: string) => void }) {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friends = getFriendUids(myUid).map((id) => profilesMap[id]).filter(Boolean);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({
    [myUid]: { x: 50, y: 55 },
  });
  const [msg, setMsg] = useState('');
  const roomId = 'holochat_global_stage';
  const { entries } = useRoomEntries(roomId);

  const { memberUids, sendSync } = useLiveRoom(roomId, (evt) => {
    const x = Number(evt.payload.x);
    const y = Number(evt.payload.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      setPositions((prev) => ({ ...prev, [evt.fromUid]: { x, y } }));
    }
  });

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(10, Math.min(90, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(15, Math.min(85, ((e.clientY - rect.top) / rect.height) * 100));
    setPositions((prev) => ({ ...prev, [myUid]: { x, y } }));
    sendSync({ x, y });
  };

  const handleSend = async () => {
    if (!msg.trim() || !myUid) return;
    const text = msg.trim();
    setMsg('');
    try {
      await addDoc(collection(db, 'universeRooms', roomId, 'entries'), {
        authorUid: myUid,
        text: text.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      setMsg(text);
      showToast(err instanceof Error ? err.message : 'Failed to send.', 'error');
    }
  };

  const displayedUids = Array.from(new Set([myUid, ...memberUids]));

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="rounded-2xl bg-purple-500/10 border border-purple-500/30 px-4 py-2.5 text-xs text-purple-800 dark:text-purple-200">
        <strong>Interactive Browser Prototype:</strong> Move your avatar across the 3D-perspective spatial stage (synced in real time over WebSocket). True volumetric AR holograms require WebXR/ARCore depth-camera hardware; launch a live WebRTC audio/video call with any friend below.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          onClick={handleStageClick}
          className="lg:col-span-2 h-[340px] rounded-3xl bg-gradient-to-b from-[#0F0B29] via-[#261456] to-[#111827] border border-purple-500/40 relative overflow-hidden cursor-crosshair select-none"
        >
          {/* Perspective grid floor */}
          <div
            className="absolute inset-x-0 bottom-0 h-2/3 opacity-35"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(168,85,247,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(236,72,153,0.45) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
              transform: 'perspective(380px) rotateX(55deg)',
              transformOrigin: 'bottom center',
            }}
          />
          <p className="absolute top-3 left-4 text-[11px] font-mono text-purple-200/80">
            Click anywhere on the deck to reposition · {displayedUids.length} online
          </p>

          {displayedUids.map((uid, idx) => {
            const pos = positions[uid] || { x: 25 + ((idx * 19) % 55), y: 40 + ((idx * 17) % 35) };
            const prof = profilesMap[uid];
            const scale = 0.78 + (pos.y / 100) * 0.42;
            return (
              <div
                key={uid}
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300 flex flex-col items-center"
                style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: `translate(-50%, -50%) scale(${scale})` }}
              >
                <div className="p-1 rounded-full bg-gradient-to-tr from-purple-500 via-pink-500 to-orange-400 shadow-lg shadow-purple-500/50">
                  <Avatar src={prof?.photoURL} name={prof?.displayName} size="md" />
                </div>
                <span className="mt-1 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-semibold whitespace-nowrap">
                  {uid === myUid ? 'You' : prof?.displayName || 'Member'}
                </span>
              </div>
            );
          })}
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col h-[340px]">
          <h3 className="font-display font-bold text-sm mb-2">Spatial Stage Chat</h3>
          <div className="flex-1 overflow-y-auto space-y-2">
            {entries.slice(-30).map((e) => (
              <div key={e.id} className="text-xs bg-zinc-100 dark:bg-zinc-900 rounded-xl px-3 py-2">
                <span className="font-semibold text-purple-600 dark:text-purple-400">
                  {profilesMap[e.authorUid]?.displayName || 'Member'}:{' '}
                </span>
                {e.text}
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 flex gap-2"
          >
            <input
              type="text"
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder="Broadcast message..."
              className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
            />
            <button type="submit" disabled={!msg.trim()} className="px-3 py-2 rounded-xl nexora-gradient text-white disabled:opacity-50">
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>

      {friends.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
          <h3 className="font-display font-bold text-sm">Launch Real WebRTC Call with a Mutual Friend</h3>
          <div className="flex flex-wrap gap-2">
            {friends.slice(0, 10).map((fp) => (
              <button
                key={fp.uid}
                type="button"
                onClick={() => onStartChat(fp.uid)}
                className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15 text-xs font-semibold inline-flex items-center gap-2"
              >
                <Avatar src={fp.photoURL} name={fp.displayName} size="sm" />
                <span>{fp.displayName}</span>
                <PhoneCall className="w-3 h-3 text-purple-500" />
                <Video className="w-3 h-3 text-pink-500" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 10. REALITY REELS & LIVING REELS ==================== */
const LIVING_FILTERS = [
  { id: 'none', label: 'Original', css: '' },
  { id: 'cinema', label: 'Cinema Depth', css: 'contrast(1.18) saturate(1.22)' },
  { id: 'neon', label: 'Neon 2040', css: 'hue-rotate(25deg) saturate(1.6) contrast(1.12)' },
  { id: 'warm', label: 'Golden Hour', css: 'sepia(0.28) saturate(1.35) brightness(1.04)' },
  { id: 'mono', label: 'Noir Frame', css: 'grayscale(1) contrast(1.25)' },
];

export function RealityReelsScreen() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [reels, setReels] = useState<PostDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [filterId, setFilterId] = useState('cinema');
  const [pollQuestion, setPollQuestion] = useState('');
  const [optA, setOptA] = useState('Fire');
  const [optB, setOptB] = useState('Next Level');

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'posts'), where('isDraft', '==', false), where('privacy', 'in', ['public', 'friends']), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }))
          .filter((p) => (p.kind === 'reel' || p.kind === 'video' || p.kind === 'photo') && p.mediaUrls.length > 0)
          .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
        setReels(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, [myUid]);

  const activePost = reels[activeIdx] || null;
  const pollRoomId = activePost ? `reelpoll_${activePost.id}` : null;
  const { entries: pollEntries } = useRoomEntries(pollRoomId);

  const activeFilter = LIVING_FILTERS.find((f) => f.id === filterId) || LIVING_FILTERS[0];

  const handleVote = async (choice: string) => {
    if (!pollRoomId || !myUid) return;
    try {
      await addDoc(collection(db, 'universeRooms', pollRoomId, 'entries'), {
        authorUid: myUid,
        text: choice,
        kind: 'vote',
        createdAt: serverTimestamp(),
      });
      showToast(`Voted "${choice}"!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Vote failed.', 'error');
    }
  };

  const voteCounts = useMemo(() => {
    const map = new Map<string, number>();
    const seen = new Set<string>();
    for (const e of [...pollEntries].reverse()) {
      if (e.kind !== 'vote' || seen.has(e.authorUid)) continue;
      seen.add(e.authorUid);
      map.set(e.text, (map.get(e.text) || 0) + 1);
    }
    return map;
  }, [pollEntries]);

  return (
    <div className="max-w-4xl mx-auto w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {LIVING_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterId(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                filterId === f.id ? 'nexora-gradient text-white' : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {reels.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setActiveIdx((i) => (i - 1 + reels.length) % reels.length)}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-semibold"
            >
              Prev
            </button>
            <span className="font-mono text-zinc-500">{activeIdx + 1}/{reels.length}</span>
            <button
              type="button"
              onClick={() => setActiveIdx((i) => (i + 1) % reels.length)}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-semibold"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : !activePost ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No published reels or media posts yet. Upload a reel or photo to experience Living Reels &amp; live interactive polls!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-3xl overflow-hidden bg-black border border-zinc-800 relative aspect-[9/12] flex items-center justify-center">
            {activePost.kind === 'photo' ? (
              <img
                src={activePost.mediaUrls[0]}
                alt={activePost.caption || 'Reel'}
                style={{ filter: activeFilter.css }}
                className="w-full h-full object-cover transition-all duration-300"
              />
            ) : (
              <video
                src={activePost.mediaUrls[0]}
                controls
                loop
                playsInline
                style={{ filter: activeFilter.css }}
                className="w-full h-full object-cover transition-all duration-300"
              />
            )}
            <div className="absolute bottom-3 inset-x-3 rounded-2xl bg-black/55 backdrop-blur-md p-3 text-white">
              <p className="text-xs font-bold">{profilesMap[activePost.authorUid]?.displayName || 'Creator'}</p>
              {activePost.caption && <p className="text-xs text-white/85 line-clamp-2 mt-0.5">{activePost.caption}</p>}
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <div>
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-purple-500" /> Interactive Viewer Poll
              </h3>
              <p className="text-xs text-zinc-500">Votes save live in Firestore per reel.</p>
            </div>
            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Rate this reel vibe..."
              className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input value={optA} onChange={(e) => setOptA(e.target.value)} className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs" />
              <input value={optB} onChange={(e) => setOptB(e.target.value)} className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs" />
            </div>
            <div className="space-y-2 pt-2">
              {[optA.trim() || 'Option A', optB.trim() || 'Option B'].map((choice) => {
                const count = voteCounts.get(choice) || 0;
                const total = Array.from(voteCounts.values()).reduce((a, b) => a + b, 0) || 1;
                const pct = Math.round((count / total) * 100);
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => handleVote(choice)}
                    className="w-full text-left p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 hover:border-purple-500 relative overflow-hidden"
                  >
                    <div className="absolute inset-y-0 left-0 bg-purple-500/15 transition-all" style={{ width: `${pct}%` }} />
                    <div className="relative flex items-center justify-between text-xs font-semibold">
                      <span>{choice}</span>
                      <span className="font-mono">{count} vote{count === 1 ? '' : 's'} ({pct}%)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 11. AI VIDEO EDITOR & MULTI-CREATOR ==================== */
export function AiVideoEditorScreen() {
  const { user, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [filter, setFilter] = useState('none');
  const [thumbDataUrl, setThumbDataUrl] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const activeFilter = LIVING_FILTERS.find((f) => f.id === filter) || LIVING_FILTERS[0];

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setVideoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setThumbDataUrl('');
  };

  const handleCaptureThumbnail = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(720, v.videoWidth);
    canvas.height = Math.round((canvas.width / v.videoWidth) * v.videoHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.filter = activeFilter.css || 'none';
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    setThumbDataUrl(canvas.toDataURL('image/jpeg', 0.85));
    showToast('Thumbnail frame captured!', 'success');
  };

  const handleAiAssist = async (mode: 'caption' | 'hashtags' | 'subtitles') => {
    if (aiBusy) return;
    setAiBusy(true);
    try {
      const seed = caption.trim() || videoFile?.name || 'Short-form NEXORA reel';
      await streamNexoraAI({
        mode,
        prompt: `${seed} (Clip window: ${trimStart.toFixed(1)}s–${trimEnd.toFixed(1)}s, filter: ${activeFilter.label})`,
        onToken: (_d, full) => setCaption(full),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI assist failed.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const handlePublish = async (asDraft: boolean) => {
    if (!videoFile || !myUid || publishing) return;
    setPublishing(true);
    try {
      const filesToUpload: File[] = [videoFile];
      if (thumbDataUrl) {
        const blob = await (await fetch(thumbDataUrl)).blob();
        filesToUpload.push(new File([blob], 'reel_thumb.jpg', { type: 'image/jpeg' }));
      }
      const uploaded = await uploadMediaFiles(filesToUpload);
      const videoUrl = uploaded[0]?.url;
      const coverUrl = uploaded[1]?.url || '';
      if (!videoUrl) throw new Error('Video upload failed.');

      await addDoc(collection(db, 'posts'), {
        authorUid: myUid,
        kind: 'reel',
        caption: caption.trim().slice(0, 2200),
        mediaUrls: [videoUrl],
        coverUrl,
        filter: activeFilter.id,
        privacy: 'public',
        isDraft: asDraft,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(asDraft ? 'Saved to NEXORA Drafts!' : 'Published Reel to NEXORA!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <Scissors className="w-4 h-4 text-orange-500" /> Video Preview &amp; Trim
          </h2>
          <label className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Select Video
            <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => handleFileChange(e.target.files?.[0])} />
          </label>
        </div>

        {previewUrl ? (
          <>
            <video
              ref={videoRef}
              src={previewUrl}
              controls
              style={{ filter: activeFilter.css }}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration || 0;
                setDuration(dur);
                setTrimStart(0);
                setTrimEnd(dur);
              }}
              onTimeUpdate={(e) => {
                if (trimEnd > 0 && e.currentTarget.currentTime >= trimEnd) {
                  e.currentTarget.currentTime = trimStart;
                }
              }}
              className="w-full rounded-2xl bg-black aspect-video object-contain"
            />
            {duration > 0 && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-zinc-500 font-mono">In: {trimStart.toFixed(1)}s</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, trimEnd - 0.5)}
                    step={0.1}
                    value={trimStart}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTrimStart(val);
                      if (videoRef.current) videoRef.current.currentTime = val;
                    }}
                    className="w-full accent-purple-600"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500 font-mono">Out: {trimEnd.toFixed(1)}s</span>
                  <input
                    type="range"
                    min={Math.min(duration, trimStart + 0.5)}
                    max={duration}
                    step={0.1}
                    value={trimEnd}
                    onChange={(e) => setTrimEnd(Number(e.target.value))}
                    className="w-full accent-orange-500"
                  />
                </label>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {LIVING_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    filter === f.id ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCaptureThumbnail}
              className="w-full py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900"
            >
              <Camera className="w-3.5 h-3.5" /> Capture Current Frame as Thumbnail
            </button>
          </>
        ) : (
          <div className="aspect-video rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 flex flex-col items-center justify-center text-center p-6 text-xs text-zinc-500">
            <Film className="w-8 h-8 mb-2 text-zinc-400" />
            Choose an MP4 or WebM clip (up to 25MB) to trim, apply filters, grab a thumbnail, and publish as a Reel.
          </div>
        )}
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h3 className="font-display font-bold text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-500" /> AI Caption, Hashtags &amp; Publish
          </h3>
          <p className="text-xs text-zinc-500">Note: browser preview applies live filters &amp; trim loop; server-side FFmpeg re-encoding is optional for future cloud transcoding.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['caption', 'hashtags', 'subtitles'] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={aiBusy}
              onClick={() => handleAiAssist(m)}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15 text-xs font-semibold capitalize inline-flex items-center gap-1 disabled:opacity-50"
            >
              {aiBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-purple-500" />}
              AI {m}
            </button>
          ))}
        </div>

        <textarea
          rows={5}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Write or stream your reel caption, hashtags, or chapters..."
          className="w-full px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
        />

        {thumbDataUrl && (
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <img src={thumbDataUrl} alt="Captured thumbnail" className="w-20 h-12 rounded-lg object-cover" />
            <div className="text-xs">
              <p className="font-semibold flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> Thumbnail Ready
              </p>
              <p className="text-zinc-500 text-[11px]">Will upload automatically with your reel.</p>
            </div>
          </div>
        )}

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            disabled={!videoFile || publishing}
            onClick={() => handlePublish(true)}
            className="flex-1 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold disabled:opacity-50"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={!videoFile || publishing}
            onClick={() => handlePublish(false)}
            className="flex-1 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
            Publish Reel
          </button>
        </div>
      </div>
    </div>
  );
}
