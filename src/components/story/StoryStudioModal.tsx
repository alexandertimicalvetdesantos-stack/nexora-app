import { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, isSafeUrl } from '../../lib/firebase';
import { useNexora } from '../../context/NexoraContext';
import {
  DEFAULT_STORY_META,
  DEFAULT_STORY_SETTINGS,
  STORY_BACKGROUNDS,
  makeId,
  type BottomCaptureTab,
  type LocalMediaItem,
  type StorySettingsPayload,
} from '../../lib/storyMedia';
import { StoryCameraStage, type CameraCapturePayload } from './StoryCameraStage';
import {
  StoryCreativeEditor,
  type EditorToolTab,
  type StoryEditorState,
} from './StoryCreativeEditor';
import { StoryPublishStage, StoryVaultPanel } from './StoryPublishAndVault';
import type { PostDoc, StoryDoc } from '../../types';

export interface StoryStudioModalProps {
  initialMode?: 'camera' | 'gallery' | 'vault_drafts' | 'vault_archive' | 'vault_highlights' | 'vault_privacy';
  seedAddYoursPrompt?: string;
  seedRemixStory?: StoryDoc | null;
  onClose: () => void;
  onOpenStory?: (story: StoryDoc) => void;
  onSwitchMainDestination?: (tab: BottomCaptureTab) => void;
}

export function StoryStudioModal({
  initialMode = 'gallery',
  seedAddYoursPrompt,
  seedRemixStory,
  onClose,
  onOpenStory,
  onSwitchMainDestination,
}: StoryStudioModalProps) {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';

  const [stage, setStage] = useState<'capture' | 'editor' | 'publish' | 'vault'>(() => {
    if (seedAddYoursPrompt || seedRemixStory) return 'editor';
    if (initialMode.startsWith('vault_')) return 'vault';
    return 'capture';
  });
  const [captureStartScreen, setCaptureStartScreen] = useState<'camera' | 'gallery'>(
    initialMode === 'camera' ? 'camera' : 'gallery'
  );
  const [vaultTab, setVaultTab] = useState<'drafts' | 'archive' | 'highlights' | 'privacy'>(() => {
    if (initialMode === 'vault_archive') return 'archive';
    if (initialMode === 'vault_highlights') return 'highlights';
    if (initialMode === 'vault_privacy') return 'privacy';
    return 'drafts';
  });
  const [initialTool, setInitialTool] = useState<EditorToolTab>(null);

  const [settings, setSettings] = useState<StorySettingsPayload>(DEFAULT_STORY_SETTINGS);
  const [cloudGallery, setCloudGallery] = useState<LocalMediaItem[]>([]);

  const [editorState, setEditorState] = useState<StoryEditorState>(() => {
    if (seedRemixStory) {
      const origAuthor = profilesMap[seedRemixStory.authorUid]?.displayName || 'friend';
      return {
        kind: seedRemixStory.kind,
        mediaUrl: seedRemixStory.mediaUrl || '',
        extraItems: [],
        bgCss: seedRemixStory.bgStyle || STORY_BACKGROUNDS[0].css,
        caption: `Remix of ${origAuthor}'s Story`,
        location: seedRemixStory.location || '',
        musicTrack: seedRemixStory.musicTrack || null,
        meta: {
          ...DEFAULT_STORY_META,
          remixOfStoryId: seedRemixStory.id,
          remixOfAuthorName: origAuthor,
          textLayers: [
            {
              id: makeId('txt'),
              text: `Remix · @${profilesMap[seedRemixStory.authorUid]?.username || 'friend'}`,
              x: 50,
              y: 22,
              scale: 0.9,
              rotate: 0,
              styleId: 'modern',
              color: '#FFFFFF',
              bgColor: 'rgba(124,58,237,0.75)',
              align: 'center',
              animation: 'pop',
            },
          ],
        },
      };
    }
    if (seedAddYoursPrompt) {
      return {
        kind: 'text',
        mediaUrl: '',
        extraItems: [],
        bgCss: STORY_BACKGROUNDS[0].css,
        caption: seedAddYoursPrompt,
        location: '',
        musicTrack: null,
        meta: {
          ...DEFAULT_STORY_META,
          addYoursPrompt: seedAddYoursPrompt,
          stickers: [
            {
              id: makeId('stk'),
              kind: 'add_yours',
              x: 50,
              y: 66,
              scale: 1,
              title: seedAddYoursPrompt,
            },
          ],
        },
      };
    }
    return {
      kind: 'text',
      mediaUrl: '',
      extraItems: [],
      bgCss: STORY_BACKGROUNDS[0].css,
      caption: '',
      location: '',
      musicTrack: null,
      meta: { ...DEFAULT_STORY_META },
    };
  });

  // Load owner-only Story Privacy Settings from Firestore userVault
  useEffect(() => {
    if (!myUid) return;
    getDoc(doc(db, 'userVault', myUid, 'items', 'story_settings_default'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as { payloadJson?: string };
          if (data.payloadJson) {
            const parsed = JSON.parse(data.payloadJson) as Partial<StorySettingsPayload>;
            setSettings({ ...DEFAULT_STORY_SETTINGS, ...parsed });
          }
        }
      })
      .catch(() => {});
  }, [myUid]);

  // Populate "My NEXORA Media" album from user's own uploaded posts
  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'posts'), where('authorUid', '==', myUid), limit(30)),
      (snap) => {
        const items: LocalMediaItem[] = [];
        snap.docs.forEach((d) => {
          const p = d.data() as PostDoc;
          const ms = (p.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || Date.now();
          (p.mediaUrls || []).forEach((url, idx) => {
            if (!isSafeUrl(url)) return;
            const isVid = p.kind === 'video' || p.kind === 'reel' || /\.(mp4|webm|mov)(\?|$)/i.test(url);
            items.push({
              id: `cloud_${d.id}_${idx}`,
              name: p.caption?.slice(0, 36) || `NEXORA ${isVid ? 'Video' : 'Photo'}`,
              kind: isVid ? 'video' : 'photo',
              url,
              mimeType: isVid ? 'video/mp4' : 'image/jpeg',
              sizeBytes: 0,
              album: 'Cloud',
              createdAtMs: ms,
            });
          });
        });
        setCloudGallery(items);
      },
      () => {}
    );
    return unsub;
  }, [myUid]);

  const handleUpdateSettings = useCallback(
    async (patch: Partial<StorySettingsPayload>) => {
      if (!myUid) return;
      const next = { ...settings, ...patch };
      setSettings(next);
      try {
        const ref = doc(db, 'userVault', myUid, 'items', 'story_settings_default');
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await setDoc(
            ref,
            {
              uid: myUid,
              kind: 'story_settings',
              title: 'Story Studio Privacy Settings',
              payloadJson: JSON.stringify(next),
              createdAt: snap.data().createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: false }
          );
        } else {
          await setDoc(ref, {
            uid: myUid,
            kind: 'story_settings',
            title: 'Story Studio Privacy Settings',
            payloadJson: JSON.stringify(next),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Story settings saved.', 'success');
      } catch {
        // local state kept
      }
    },
    [myUid, settings, showToast]
  );

  const handleProceedFromCapture = (payload: CameraCapturePayload) => {
    setEditorState({
      kind: payload.kind,
      mediaUrl: payload.primaryUrl || '',
      mediaFile: payload.primaryFile,
      extraItems: payload.extraItems || [],
      bgCss: STORY_BACKGROUNDS[0].css,
      caption: '',
      location: '',
      musicTrack: null,
      meta: {
        ...DEFAULT_STORY_META,
        captureMode: payload.captureMode,
        filterId: payload.filterId,
        effectId: payload.effectId,
        boomerangLoop: Boolean(payload.boomerangLoop),
        videoEdits: {
          ...DEFAULT_STORY_META.videoEdits!,
          speed: payload.videoSpeed || 1,
        },
      },
    });
    setInitialTool(payload.openTool || null);
    setStage('editor');
  };

  const handleSaveDraft = async (draft: StoryEditorState) => {
    if (!myUid) return;
    try {
      const serializable: StoryEditorState = {
        ...draft,
        mediaFile: undefined,
        mediaUrl: draft.mediaUrl.startsWith('blob:') ? '' : draft.mediaUrl,
        extraItems: draft.extraItems.filter((i) => !i.url.startsWith('blob:')).map((i) => ({ ...i, file: undefined })),
      };
      const payloadJson = JSON.stringify(serializable).slice(0, 23500);
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'story_draft',
        title: (draft.caption || draft.meta.textLayers[0]?.text || `Story Draft (${draft.kind})`).slice(0, 140),
        payloadJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(
        draft.mediaUrl.startsWith('blob:')
          ? 'Draft layout saved (re-attach local media file when resuming).'
          : 'Story draft saved to Vault!',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save draft.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07080F] flex flex-col overflow-hidden">
      {stage === 'capture' && (
        <StoryCameraStage
          initialScreen={captureStartScreen}
          cloudGallery={cloudGallery}
          settings={settings}
          onUpdateSettings={(p) => void handleUpdateSettings(p)}
          onClose={onClose}
          onProceedToEditor={handleProceedFromCapture}
          onOpenVault={(t) => {
            setVaultTab(t);
            setStage('vault');
          }}
          onSwitchMainDestination={(tab) => {
            onClose();
            onSwitchMainDestination?.(tab);
          }}
        />
      )}

      {stage === 'editor' && (
        <StoryCreativeEditor
          initialState={editorState}
          initialTool={initialTool}
          onBack={() => {
            setCaptureStartScreen('camera');
            setStage('capture');
          }}
          onSaveDraft={handleSaveDraft}
          onProceedToPublish={(next) => {
            setEditorState(next);
            setStage('publish');
          }}
        />
      )}

      {stage === 'publish' && (
        <StoryPublishStage
          editorState={editorState}
          settings={settings}
          onBack={() => setStage('editor')}
          onPublished={onClose}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {stage === 'vault' && (
        <StoryVaultPanel
          initialTab={vaultTab}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onLoadDraft={(draft) => {
            setEditorState(draft);
            setStage('editor');
          }}
          onOpenStory={(st) => {
            onClose();
            onOpenStory?.(st);
          }}
          onClose={() => {
            setCaptureStartScreen('gallery');
            setStage('capture');
          }}
        />
      )}
    </div>
  );
}
