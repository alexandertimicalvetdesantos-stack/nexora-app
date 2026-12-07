import { useState, useEffect } from 'react';
import {
  Music2,
  Play,
  Pause,
  Heart,
  MessageCircle,
  Pencil,
  Trash2,
  Plus,
  X,
  Send,
  Lock,
  Globe,
} from 'lucide-react';
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { db, formatRelativeTime, handleFirestoreError, OperationType } from '../lib/firebase';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';
import { MusicLibrary } from './MusicLibraryModal';
import type { MusicTrack, NoteDoc, NoteReplyDoc } from '../types';

interface ShareNoteBarProps {
  /** On Profile screen: render featured above profile header */
  variant?: 'profile' | 'home';
  /** Target UID when viewing another user's profile */
  targetUid?: string;
  onOpenProfile?: (uid: string) => void;
}

export function ShareNoteBar({ variant = 'home', targetUid, onOpenProfile }: ShareNoteBarProps) {
  const {
    user,
    myProfile,
    profilesMap,
    notes,
    onlineUids,
    getFriendUids,
    playingTrack,
    isTrackPlaying,
    playTrackPreview,
    createNotification,
    showToast,
  } = useNexora();

  const [composerOpen, setComposerOpen] = useState(false);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [notePrivacy, setNotePrivacy] = useState<'friends' | 'public'>('friends');
  const [noteMusic, setNoteMusic] = useState<MusicTrack | null>(null);
  const [saving, setSaving] = useState(false);

  const [activeNote, setActiveNote] = useState<NoteDoc | null>(null);
  const [replies, setReplies] = useState<NoteReplyDoc[]>([]);
  const [replyText, setReplyText] = useState('');

  const myUid = user?.uid || '';
  const myNote = notes.find((n) => n.authorUid === myUid) || null;
  const friendSet = new Set(myUid ? getFriendUids(myUid) : []);

  const visibleNotes = notes.filter((n) => {
    if (n.authorUid === myUid) return true;
    if (n.privacy === 'public') return true;
    return friendSet.has(n.authorUid);
  });

  useEffect(() => {
    if (!activeNote) {
      setReplies([]);
      return;
    }
    const q = query(collection(db, 'notes', activeNote.id, 'replies'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NoteReplyDoc, 'id'>) }));
        setReplies(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `notes/${activeNote.id}/replies`)
    );
    return unsub;
  }, [activeNote]);

  const openComposer = (editExisting = false) => {
    if (editExisting && myNote) {
      setNoteText(myNote.text);
      setNotePrivacy(myNote.privacy);
      setNoteMusic(myNote.musicTrack || null);
    } else {
      setNoteText('');
      setNotePrivacy('friends');
      setNoteMusic(null);
    }
    setComposerOpen(true);
  };

  const handlePublish = async () => {
    if (!myUid) return;
    const trimmed = noteText.trim().slice(0, 160);
    if (!trimmed && !noteMusic) {
      showToast('Write a note or select a song first.', 'info');
      return;
    }
    setSaving(true);
    const noteId = myUid;
    const expiresAtMs = Date.now() + 24 * 60 * 60 * 1000;
    const cleanMusic = noteMusic
      ? {
          trackId: noteMusic.trackId,
          title: noteMusic.title.slice(0, 160),
          artist: noteMusic.artist.slice(0, 160),
          artworkUrl: (noteMusic.artworkUrl || '').slice(0, 500),
          previewUrl: (noteMusic.previewUrl || '').slice(0, 500),
          region: (noteMusic.region || 'global').slice(0, 40),
        }
      : null;

    try {
      if (myNote) {
        await updateDoc(doc(db, 'notes', noteId), {
          text: trimmed,
          privacy: notePrivacy,
          musicTrack: cleanMusic,
          expiresAtMs,
          updatedAt: serverTimestamp(),
        });
        showToast('Share Note updated.', 'success');
      } else {
        await setDoc(doc(db, 'notes', noteId), {
          authorUid: myUid,
          text: trimmed,
          privacy: notePrivacy,
          musicTrack: cleanMusic,
          reactionsCount: 0,
          repliesCount: 0,
          expiresAtMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Share Note published for 24 hours.', 'success');
      }
      setComposerOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `notes/${noteId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!myUid || !myNote) return;
    try {
      await deleteDoc(doc(db, 'notes', myNote.id));
      setActiveNote(null);
      showToast('Share Note deleted.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notes/${myNote.id}`);
    }
  };

  const handleReact = async (note: NoteDoc) => {
    try {
      await updateDoc(doc(db, 'notes', note.id), {
        reactionsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (note.authorUid !== myUid) {
        await createNotification(
          note.authorUid,
          'note_reaction',
          `${myProfile?.displayName || 'A friend'} reacted to your Share Note`,
          note.text || note.musicTrack?.title || '',
          note.id
        );
      }
      showToast('Sent reaction to Share Note.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notes/${note.id}`);
    }
  };

  const handleReply = async () => {
    if (!activeNote || !myUid) return;
    const text = replyText.trim().slice(0, 300);
    if (!text) return;
    try {
      await addDoc(collection(db, 'notes', activeNote.id, 'replies'), {
        authorUid: myUid,
        text,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'notes', activeNote.id), {
        repliesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (activeNote.authorUid !== myUid) {
        await createNotification(
          activeNote.authorUid,
          'note_reply',
          `${myProfile?.displayName || 'A friend'} replied to your Share Note`,
          text,
          activeNote.id
        );
      }
      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notes/${activeNote.id}/replies`);
    }
  };

  const hoursLeft = (expiresAtMs: number) => {
    const h = Math.max(1, Math.ceil((expiresAtMs - Date.now()) / 3600000));
    return `${h}h left`;
  };

  // Profile top-of-screen Share Note banner (explicitly required above Profile Header)
  if (variant === 'profile') {
    const viewingOwn = !targetUid || targetUid === myUid;
    const displayedNote = viewingOwn
      ? myNote
      : visibleNotes.find((n) => n.authorUid === targetUid) || null;
    const author = profilesMap[viewingOwn ? myUid : targetUid || ''];

    return (
      <>
        <div className="rounded-2xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 mb-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0 flex-1">
              <Avatar
                src={author?.photoURL}
                name={author?.displayName || 'You'}
                size="md"
                showStatus
                isOnline={onlineUids.has(author?.uid || '')}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-900 dark:text-white">Share Note</span>
                  {displayedNote && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{displayedNote.privacy === 'friends' ? 'Friends only' : 'Public'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{hoursLeft(displayedNote.expiresAtMs)}</span>
                    </>
                  )}
                </div>

                {displayedNote ? (
                  <div className="mt-1.5 space-y-2.5">
                    {displayedNote.text && (
                      <p className="text-sm sm:text-base text-zinc-900 dark:text-zinc-100 leading-snug">
                        {displayedNote.text}
                      </p>
                    )}
                    {displayedNote.musicTrack && (
                      <div className="inline-flex items-center gap-2.5 pr-3 pl-1.5 py-1.5 rounded-xl bg-white dark:bg-[#0B0D14] border border-zinc-200 dark:border-zinc-800 max-w-full">
                        <button
                          onClick={() => playTrackPreview(displayedNote.musicTrack!)}
                          className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-purple-600 text-white flex items-center justify-center"
                          aria-label="Play note music preview"
                        >
                          {displayedNote.musicTrack.artworkUrl && (
                            <img
                              src={displayedNote.musicTrack.artworkUrl}
                              alt={displayedNote.musicTrack.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            {playingTrack?.trackId === displayedNote.musicTrack.trackId && isTrackPlaying ? (
                              <Pause className="w-3.5 h-3.5 fill-white" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                            )}
                          </span>
                        </button>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                            {displayedNote.musicTrack.title}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {displayedNote.musicTrack.artist}
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400 pt-0.5">
                      <button
                        onClick={() => handleReact(displayedNote)}
                        className="inline-flex items-center gap-1 hover:text-pink-500 transition-colors"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span className="tabular-nums">{displayedNote.reactionsCount}</span>
                      </button>
                      <button
                        onClick={() => setActiveNote(displayedNote)}
                        className="inline-flex items-center gap-1 hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="tabular-nums">{displayedNote.repliesCount} Replies</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {viewingOwn
                      ? 'Leave a quick 24-hour thought or attach a song preview for your friends.'
                      : 'No active Share Note right now.'}
                  </p>
                )}
              </div>
            </div>

            {viewingOwn && (
              <div className="flex items-center gap-1.5 shrink-0">
                {myNote ? (
                  <>
                    <button
                      onClick={() => openComposer(true)}
                      aria-label="Edit Share Note"
                      className="min-h-[38px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Edit</span>
                    </button>
                    <button
                      onClick={handleDelete}
                      aria-label="Delete Share Note"
                      className="min-h-[38px] min-w-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-red-500 hover:border-red-500/40 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => openComposer(false)}
                    className="min-h-[40px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 hover:opacity-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Share Note</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {composerOpen && renderComposer()}
        {musicPickerOpen && (
          <MusicLibrary
            selectedTrackId={noteMusic?.trackId}
            onSelect={(t) => setNoteMusic(t)}
            onClose={() => setMusicPickerOpen(false)}
          />
        )}
        {activeNote && renderRepliesModal()}
      </>
    );
  }

  function renderComposer() {
    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-lg text-zinc-950 dark:text-white">
              {myNote ? 'Edit Share Note' : 'New Share Note'}
            </h3>
            <button
              onClick={() => setComposerOpen(false)}
              className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value.slice(0, 160))}
            rows={3}
            placeholder="Share what's on your mind (24 hours)..."
            className="w-full p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
          />
          <div className="flex items-center justify-between mt-1.5 text-xs text-zinc-400">
            <span>Expires automatically after 24h</span>
            <span className="tabular-nums">{noteText.length}/160</span>
          </div>

          {/* Music Attachment */}
          <div className="mt-4">
            {noteMusic ? (
              <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => playTrackPreview(noteMusic)}
                  className="w-10 h-10 rounded-xl overflow-hidden bg-purple-600 text-white shrink-0 relative"
                >
                  {noteMusic.artworkUrl && (
                    <img
                      src={noteMusic.artworkUrl}
                      alt={noteMusic.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                    {playingTrack?.trackId === noteMusic.trackId && isTrackPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-white" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                    )}
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{noteMusic.title}</p>
                  <p className="text-[11px] text-zinc-500 truncate">{noteMusic.artist}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setNoteMusic(null)}
                  className="p-1.5 text-zinc-400 hover:text-red-500"
                  aria-label="Remove song"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setMusicPickerOpen(true)}
                className="w-full py-2.5 px-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-purple-500 hover:text-purple-600 dark:hover:text-purple-400 flex items-center justify-center gap-2 transition-colors"
              >
                <Music2 className="w-4 h-4" />
                <span>Add Music from Library</span>
              </button>
            )}
          </div>

          {/* Privacy selector */}
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotePrivacy('friends')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                notePrivacy === 'friends'
                  ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Lock className="w-3.5 h-3.5" /> Friends Only
            </button>
            <button
              type="button"
              onClick={() => setNotePrivacy('public')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                notePrivacy === 'public'
                  ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Globe className="w-3.5 h-3.5" /> Public
            </button>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handlePublish}
              className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Publishing...' : myNote ? 'Update Note' : 'Publish Note'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderRepliesModal() {
    if (!activeNote) return null;
    const author = profilesMap[activeNote.authorUid];
    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 shadow-2xl flex flex-col max-h-[80vh]">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <Avatar src={author?.photoURL} name={author?.displayName} size="sm" />
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">{author?.displayName}</p>
                <p className="text-[11px] text-zinc-500">Share Note · {hoursLeft(activeNote.expiresAtMs)}</p>
              </div>
            </div>
            <button onClick={() => setActiveNote(null)} className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="py-3 border-b border-zinc-100 dark:border-zinc-800">
            {activeNote.text && <p className="text-sm text-zinc-900 dark:text-zinc-100">{activeNote.text}</p>}
            {activeNote.musicTrack && (
              <button
                onClick={() => playTrackPreview(activeNote.musicTrack!)}
                className="mt-2 inline-flex items-center gap-2 text-xs text-purple-600 dark:text-purple-400 font-medium"
              >
                <Music2 className="w-3.5 h-3.5" />
                <span>
                  {activeNote.musicTrack.title} — {activeNote.musicTrack.artist}
                </span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto py-3 space-y-3">
            {replies.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-6">No replies yet. Start the conversation.</p>
            ) : (
              replies.map((r) => {
                const ra = profilesMap[r.authorUid];
                return (
                  <div key={r.id} className="flex items-start gap-2.5">
                    <Avatar src={ra?.photoURL} name={ra?.displayName} size="xs" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs">
                        <span className="font-semibold text-zinc-900 dark:text-white">{ra?.displayName || 'User'}</span>{' '}
                        <span className="text-zinc-400">{formatRelativeTime(r.createdAt)}</span>
                      </p>
                      <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-0.5">{r.text}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleReply();
            }}
            className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex gap-2"
          >
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write a reply..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <button
              type="submit"
              className="min-w-[40px] min-h-[40px] rounded-xl nexora-gradient text-white flex items-center justify-center"
              aria-label="Send reply"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Home horizontal Share Notes tray
  return (
    <>
      <div className="mb-5">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Share Notes</h3>
          <button
            onClick={() => openComposer(Boolean(myNote))}
            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
          >
            {myNote ? 'Edit your note' : 'Add note'}
          </button>
        </div>
        <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
          {/* Your Note Trigger */}
          <button
            onClick={() => openComposer(Boolean(myNote))}
            className="shrink-0 w-36 rounded-2xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3 text-left hover:border-purple-500/50 transition-colors flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between">
              <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="sm" showStatus isOnline={onlineUids.has(myUid)} />
              <span className="w-6 h-6 rounded-lg nexora-gradient text-white flex items-center justify-center">
                {myNote ? <Pencil className="w-3 h-3" /> : <Plus className="w-3.5 h-3.5" />}
              </span>
            </div>
            <div>
              <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">Your Note</p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5">
                {myNote ? myNote.text || `♪ ${myNote.musicTrack?.title}` : 'Drop a thought or song...'}
              </p>
            </div>
          </button>

          {visibleNotes
            .filter((n) => n.authorUid !== myUid)
            .map((note) => {
              const author = profilesMap[note.authorUid];
              return (
                <div
                  key={note.id}
                  onClick={() => setActiveNote(note)}
                  className="shrink-0 w-44 cursor-pointer rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col justify-between gap-2 hover:border-pink-500/40 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Avatar
                      src={author?.photoURL}
                      name={author?.displayName}
                      size="sm"
                      showStatus
                      isOnline={onlineUids.has(note.authorUid)}
                      onClick={() => onOpenProfile?.(note.authorUid)}
                    />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {author?.displayName || 'Friend'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2">
                    {note.text || (note.musicTrack ? `♪ ${note.musicTrack.title}` : '')}
                  </p>
                  {note.musicTrack && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playTrackPreview(note.musicTrack!);
                      }}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-purple-600 dark:text-purple-400 truncate"
                    >
                      {playingTrack?.trackId === note.musicTrack.trackId && isTrackPlaying ? (
                        <Pause className="w-3 h-3 shrink-0" />
                      ) : (
                        <Play className="w-3 h-3 shrink-0" />
                      )}
                      <span className="truncate">{note.musicTrack.title}</span>
                    </button>
                  )}
                </div>
              );
            })}
        </div>
      </div>

      {composerOpen && renderComposer()}
      {musicPickerOpen && (
        <MusicLibrary
          selectedTrackId={noteMusic?.trackId}
          onSelect={(t) => setNoteMusic(t)}
          onClose={() => setMusicPickerOpen(false)}
        />
      )}
      {activeNote && renderRepliesModal()}
    </>
  );
}
