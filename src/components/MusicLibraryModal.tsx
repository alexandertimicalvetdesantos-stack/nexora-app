import { useEffect, useState, useCallback } from 'react';
import { Search, Play, Pause, Heart, Music2, X, Check, Clock, Loader2 } from 'lucide-react';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { searchMusicCatalogue } from '../lib/api';
import { useNexora } from '../context/NexoraContext';
import type { MusicFavoriteDoc, MusicTrack } from '../types';

const REGIONS = [
  { id: 'trending', label: 'Trending' },
  { id: 'new', label: 'New Releases' },
  { id: 'nepali', label: 'Nepali' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'english', label: 'English' },
  { id: 'international', label: 'International' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'recent', label: 'Recently Played' },
];

interface MusicLibraryProps {
  onSelect?: (track: MusicTrack) => void;
  onClose?: () => void;
  selectedTrackId?: string;
  embedded?: boolean;
}

export function MusicLibrary({ onSelect, onClose, selectedTrackId, embedded = false }: MusicLibraryProps) {
  const { user, playingTrack, isTrackPlaying, playTrackPreview, showToast } = useNexora();
  const [region, setRegion] = useState('trending');
  const [searchText, setSearchText] = useState('');
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState('');
  const [savedItems, setSavedItems] = useState<MusicFavoriteDoc[]>([]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'musicFavorites'), where('uid', '==', user.uid), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setSavedItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MusicFavoriteDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'musicFavorites')
    );
    return unsub;
  }, [user]);

  const runSearch = useCallback(
    async (term: string, reg: string) => {
      if (reg === 'favorites' || reg === 'recent') return;
      setLoading(true);
      setError(null);
      try {
        const res = await searchMusicCatalogue(term, reg);
        setTracks(res.tracks);
        setSourceLabel(res.source || '');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load licensed music previews.');
        setTracks([]);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (region !== 'favorites' && region !== 'recent') {
      runSearch(searchText, region);
    }
  }, [region]); // eslint-disable-line react-hooks/exhaustive-deps

  const favoriteIds = new Set(savedItems.filter((s) => s.kind === 'favorite').map((s) => s.trackId));

  const toggleFavorite = async (track: MusicTrack) => {
    if (!user) return;
    const favId = `${user.uid}__fav_${track.trackId}`.slice(0, 150);
    try {
      if (favoriteIds.has(track.trackId)) {
        await deleteDoc(doc(db, 'musicFavorites', favId));
        showToast('Removed from favorites.', 'info');
      } else {
        await setDoc(doc(db, 'musicFavorites', favId), {
          uid: user.uid,
          trackId: track.trackId,
          title: track.title.slice(0, 160),
          artist: track.artist.slice(0, 160),
          artworkUrl: (track.artworkUrl || '').slice(0, 500),
          previewUrl: (track.previewUrl || '').slice(0, 500),
          region: (track.region || region).slice(0, 40),
          kind: 'favorite',
          updatedAt: serverTimestamp(),
        });
        showToast('Saved to favorite songs.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `musicFavorites/${favId}`);
    }
  };

  const displayedTracks: MusicTrack[] =
    region === 'favorites'
      ? savedItems
          .filter((s) => s.kind === 'favorite')
          .map((s) => ({
            trackId: s.trackId,
            title: s.title,
            artist: s.artist,
            artworkUrl: s.artworkUrl,
            previewUrl: s.previewUrl,
            region: s.region,
          }))
      : region === 'recent'
      ? savedItems
          .filter((s) => s.kind === 'recent')
          .map((s) => ({
            trackId: s.trackId,
            title: s.title,
            artist: s.artist,
            artworkUrl: s.artworkUrl,
            previewUrl: s.previewUrl,
            region: s.region,
          }))
      : tracks;

  const content = (
    <div className={`flex flex-col ${embedded ? 'h-full' : 'max-h-[85vh]'}`}>
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h2 className="font-display font-bold text-lg sm:text-xl text-zinc-950 dark:text-white">
            Centralized Music Library
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Authorized 30-second previews · Shared across Share Note, Stories, Reels & Posts
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            aria-label="Close music library"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-400"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const targetRegion = region === 'favorites' || region === 'recent' ? 'trending' : region;
          if (targetRegion !== region) setRegion(targetRegion);
          runSearch(searchText, targetRegion);
        }}
        className="mt-4 flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search songs, artists, Nepali, Hindi, English..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold whitespace-nowrap shrink-0 hover:opacity-95"
        >
          Search
        </button>
      </form>

      {/* Regional & Collection Tabs */}
      <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {REGIONS.map((r) => (
          <button
            key={r.id}
            onClick={() => setRegion(r.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              region === r.id
                ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Track List */}
      <div className="mt-4 flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-zinc-500 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
            <span className="text-sm">Searching authorized music catalogue...</span>
          </div>
        ) : error ? (
          <div className="py-14 text-center px-4">
            <p className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</p>
            <button
              onClick={() => runSearch(searchText, region)}
              className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Retry Search
            </button>
          </div>
        ) : displayedTracks.length === 0 ? (
          <div className="py-16 text-center text-zinc-500 dark:text-zinc-400 px-4">
            {region === 'recent' ? (
              <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
            ) : (
              <Music2 className="w-8 h-8 mx-auto mb-2 opacity-50" />
            )}
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {region === 'favorites'
                ? 'No favorite songs saved yet'
                : region === 'recent'
                ? 'No recently played songs yet'
                : 'No licensed previews found'}
            </p>
            <p className="text-xs mt-1">
              {region === 'favorites' || region === 'recent'
                ? 'Search and play any song to save it here.'
                : 'Try searching for another artist or song title.'}
            </p>
          </div>
        ) : (
          displayedTracks.map((track) => {
            const active = playingTrack?.trackId === track.trackId && isTrackPlaying;
            const isFav = favoriteIds.has(track.trackId);
            const isPicked = selectedTrackId === track.trackId;
            return (
              <div
                key={`${region}-${track.trackId}`}
                className="py-3 flex items-center gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 px-2 rounded-xl transition-colors"
              >
                <button
                  type="button"
                  onClick={() => playTrackPreview(track)}
                  className="relative w-12 h-12 rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0 group"
                  aria-label={active ? `Pause ${track.title}` : `Preview ${track.title}`}
                >
                  {track.artworkUrl ? (
                    <img
                      src={track.artworkUrl}
                      alt={track.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full nexora-gradient flex items-center justify-center text-white">
                      <Music2 className="w-5 h-5" />
                    </div>
                  )}
                  <span className="absolute inset-0 bg-black/40 flex items-center justify-center text-white opacity-90 group-hover:opacity-100">
                    {active ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate">{track.title}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {track.artist}
                    {track.genre ? ` · ${track.genre}` : ''}
                    {track.region ? ` · ${track.region}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFavorite(track)}
                  aria-label="Favorite song"
                  className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                    isFav
                      ? 'text-pink-500 bg-pink-500/10'
                      : 'text-zinc-400 hover:text-pink-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFav ? 'fill-pink-500' : ''}`} />
                </button>

                {onSelect && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect({
                        trackId: track.trackId,
                        title: track.title,
                        artist: track.artist,
                        artworkUrl: track.artworkUrl || '',
                        previewUrl: track.previewUrl || '',
                        region: track.region || region,
                      });
                      onClose?.();
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                      isPicked
                        ? 'bg-purple-600 text-white'
                        : 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90'
                    }`}
                  >
                    {isPicked && <Check className="w-3.5 h-3.5" />}
                    <span>{isPicked ? 'Selected' : 'Use'}</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {sourceLabel && region !== 'favorites' && region !== 'recent' && (
        <p className="pt-3 mt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-400 text-right">
          Licensed 30s previews via {sourceLabel}
        </p>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl">
        {content}
      </div>
    </div>
  );
}
