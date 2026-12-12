import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Shield,
  ShieldCheck,
  KeyRound,
  Smartphone,
  Laptop,
  Tablet,
  Download,
  Upload,
  Cloud,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Loader2,
  Trash2,
  Flag,
  Lock,
  LogOut,
  RotateCcw,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  formatFirestoreError,
  formatRelativeTime,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { generateTwoFactorSetup, verifyTwoFactorCode } from '../lib/api';
import {
  computeSecurityScore,
  DEFAULT_FEED_PREFERENCES,
  getOrCreateLocalDeviceId,
  safeParseVaultJson,
  validateBackupSnapshot,
  type AccountBackupSnapshot,
  type ChatFolderPayload,
  type DeviceSessionPayload,
  type FeedPreferencesPayload,
  type LifeMilestonePayload,
  type SavedCollectionPayload,
  type TwoFactorVaultConfig,
} from '../lib/security';
import { useNexora } from '../context/NexoraContext';
import type { Profile, ReportDoc } from '../types';

type CenterTab = 'overview' | '2fa' | 'devices' | 'backup' | 'reports';

export function SecurityPrivacyCenter() {
  const {
    user,
    emailVerified,
    myProfile,
    myPrivate,
    saveMyProfilePatch,
    updatePrivateAccount,
    updatePresenceVisibility,
    blocks,
    profilesMap,
    unblockUser,
    showToast,
    setTwoFactorVerifiedThisSession,
  } = useNexora();

  const uid = user?.uid || '';
  const localDeviceId = useMemo(() => getOrCreateLocalDeviceId(), []);

  const [tab, setTab] = useState<CenterTab>('overview');
  const [devices, setDevices] = useState<Array<{ id: string; data: DeviceSessionPayload }>>([]);
  const [twoFactorConfig, setTwoFactorConfig] = useState<TwoFactorVaultConfig | null>(null);
  const [cloudBackupItem, setCloudBackupItem] = useState<{ id: string; title: string; updatedAtMs: number; snapshot: AccountBackupSnapshot } | null>(null);
  const [myReports, setMyReports] = useState<ReportDoc[]>([]);

  // 2FA Setup wizard state
  const [setupData, setSetupData] = useState<{
    secret: string;
    otpAuthUri: string;
    recoveryCodes: string[];
    recoveryHashes: string[];
  } | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [disableCodeInput, setDisableCodeInput] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  // Privacy saving state
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  // Backup state
  const [backupBusy, setBackupBusy] = useState<'cloud' | 'download' | 'restore' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Listen to userVault security items (devices, 2FA config, cloud backup)
  useEffect(() => {
    if (!uid) return;
    const unsubVault = onSnapshot(
      query(collection(db, 'userVault', uid, 'items'), limit(120)),
      (snap) => {
        const nextDevices: Array<{ id: string; data: DeviceSessionPayload }> = [];
        let next2fa: TwoFactorVaultConfig | null = null;
        let nextBackup: { id: string; title: string; updatedAtMs: number; snapshot: AccountBackupSnapshot } | null = null;

        snap.docs.forEach((d) => {
          const docData = d.data() as {
            kind?: string;
            title?: string;
            payloadJson?: string;
            updatedAt?: { toMillis?: () => number };
          };
          if (docData.kind === 'security_device') {
            const parsed = safeParseVaultJson<DeviceSessionPayload | null>(docData.payloadJson, null);
            if (parsed && !parsed.revoked) {
              nextDevices.push({ id: d.id, data: parsed });
            }
          } else if (docData.kind === 'two_factor' && d.id === 'two_factor_config') {
            next2fa = safeParseVaultJson<TwoFactorVaultConfig | null>(docData.payloadJson, null);
          } else if (docData.kind === 'account_backup' && d.id === 'account_backup_latest') {
            const parsedSnap = safeParseVaultJson<AccountBackupSnapshot | null>(docData.payloadJson, null);
            if (parsedSnap) {
              nextBackup = {
                id: d.id,
                title: docData.title || 'NEXORA Cloud Backup',
                updatedAtMs: docData.updatedAt?.toMillis?.() || parsedSnap.exportedAtMs || 0,
                snapshot: parsedSnap,
              };
            }
          }
        });

        nextDevices.sort((a, b) => (b.data.lastActiveMs || 0) - (a.data.lastActiveMs || 0));
        setDevices(nextDevices);
        setTwoFactorConfig(next2fa);
        setCloudBackupItem(nextBackup);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `userVault/${uid}/items`)
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'reports'), where('reporterUid', '==', uid), limit(40)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportDoc, 'id'>) }));
        items.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return bm - am;
        });
        setMyReports(items);
      },
      () => {}
    );

    return () => {
      unsubVault();
      unsubReports();
    };
  }, [uid]);

  const twoFactorEnabled = Boolean(myPrivate?.twoFactorEnabled && twoFactorConfig?.enabled);

  const securityPosture = useMemo(
    () =>
      computeSecurityScore({
        emailVerified,
        twoFactorEnabled,
        hasPrivacyConfigured: Boolean(
          myProfile?.visibility || myProfile?.friendsListPrivacy || myProfile?.isPrivate !== undefined
        ),
        hideActivityOrRestrictedMessages: Boolean(
          myProfile?.hideActivityStatus ||
            myProfile?.messagePrivacy === 'friends' ||
            myPrivate?.friendRequestPermission === 'friends_of_friends'
        ),
        hasRecentBackup: Boolean(myPrivate?.lastBackupAtMs || cloudBackupItem),
      }),
    [
      cloudBackupItem,
      emailVerified,
      myPrivate?.friendRequestPermission,
      myPrivate?.lastBackupAtMs,
      myProfile?.friendsListPrivacy,
      myProfile?.hideActivityStatus,
      myProfile?.isPrivate,
      myProfile?.messagePrivacy,
      myProfile?.visibility,
      twoFactorEnabled,
    ]
  );

  const updateProfilePrivacyField = async (patch: Partial<Profile>) => {
    setSavingPrivacy(true);
    try {
      await saveMyProfilePatch(patch);
      showToast('Privacy setting updated.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const updatePrivateUserField = async (patch: Record<string, unknown>) => {
    if (!uid) return;
    setSavingPrivacy(true);
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      showToast('Security preference saved.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setSavingPrivacy(false);
    }
  };

  // 2FA Handlers
  const handleStart2faSetup = async () => {
    if (!uid) return;
    setSetupBusy(true);
    try {
      const res = await generateTwoFactorSetup(user?.email || myProfile?.username || uid);
      setSetupData({
        secret: res.secret,
        otpAuthUri: res.otpAuthUri,
        recoveryCodes: res.recoveryCodes,
        recoveryHashes: res.recoveryHashes,
      });
      setVerifyCodeInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start 2FA setup.', 'error');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleConfirm2faEnable = async () => {
    if (!uid || !setupData || !verifyCodeInput.trim()) return;
    setSetupBusy(true);
    try {
      await verifyTwoFactorCode({
        secret: setupData.secret,
        code: verifyCodeInput.trim(),
      });
      const vaultConfig: TwoFactorVaultConfig = {
        enabled: true,
        secret: setupData.secret,
        otpAuthUri: setupData.otpAuthUri,
        recoveryHashes: setupData.recoveryHashes,
        trustedDeviceIds: [localDeviceId],
        enabledAtMs: Date.now(),
        lastVerifiedAtMs: Date.now(),
      };
      await setDoc(doc(db, 'userVault', uid, 'items', 'two_factor_config'), {
        uid,
        kind: 'two_factor',
        title: 'Two-Factor Authentication',
        payloadJson: JSON.stringify(vaultConfig),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid), {
        twoFactorEnabled: true,
        updatedAt: serverTimestamp(),
      });
      setTwoFactorVerifiedThisSession(true);
      setSetupData(null);
      setVerifyCodeInput('');
      showToast('Two-Factor Authentication is now active!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid 2FA code.', 'error');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleDisable2fa = async () => {
    if (!uid || !twoFactorConfig) return;
    if (!disableCodeInput.trim()) {
      showToast('Enter your current 6-digit authenticator code or recovery code to disable 2FA.', 'info');
      return;
    }
    setSetupBusy(true);
    try {
      await verifyTwoFactorCode({
        secret: twoFactorConfig.secret,
        code: disableCodeInput.trim(),
        recoveryHashes: twoFactorConfig.recoveryHashes,
      });
      await updateDoc(doc(db, 'userVault', uid, 'items', 'two_factor_config'), {
        title: 'Two-Factor Authentication (Disabled)',
        payloadJson: JSON.stringify({ ...twoFactorConfig, enabled: false }),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid), {
        twoFactorEnabled: false,
        updatedAt: serverTimestamp(),
      });
      setDisableCodeInput('');
      showToast('Two-Factor Authentication disabled.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleRevokeDevice = async (docId: string, deviceLabel: string) => {
    if (!uid) return;
    try {
      await updateDoc(doc(db, 'userVault', uid, 'items', docId), {
        title: `${deviceLabel} (Signed Out)`,
        payloadJson: JSON.stringify({
          ...(devices.find((d) => d.id === docId)?.data || {}),
          revoked: true,
          lastActiveMs: Date.now(),
        }),
        updatedAt: serverTimestamp(),
      });
      showToast(`Signed out ${deviceLabel}.`, 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleRevokeAllOtherDevices = async () => {
    if (!uid) return;
    const others = devices.filter((d) => d.data.deviceId !== localDeviceId);
    if (others.length === 0) {
      showToast('No other active devices found.', 'info');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const item of others) {
        batch.delete(doc(db, 'userVault', uid, 'items', item.id));
      }
      await batch.commit();
      showToast(`Signed out ${others.length} other device${others.length > 1 ? 's' : ''}.`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const buildBackupSnapshot = async (): Promise<AccountBackupSnapshot> => {
    const vaultSnap = await getDocs(query(collection(db, 'userVault', uid, 'items'), limit(200)));
    let feedPrefs: FeedPreferencesPayload = DEFAULT_FEED_PREFERENCES;
    const chatFolders: AccountBackupSnapshot['chatFolders'] = [];
    const savedCollections: AccountBackupSnapshot['savedCollections'] = [];
    const lifeMilestones: AccountBackupSnapshot['lifeMilestones'] = [];

    vaultSnap.docs.forEach((d) => {
      const row = d.data() as { kind?: string; payloadJson?: string };
      if (row.kind === 'feed_prefs') {
        feedPrefs = safeParseVaultJson(row.payloadJson, DEFAULT_FEED_PREFERENCES);
      } else if (row.kind === 'chat_folder') {
        const parsed = safeParseVaultJson<ChatFolderPayload | null>(row.payloadJson, null);
        if (parsed) chatFolders.push({ id: d.id, data: parsed });
      } else if (row.kind === 'saved_collection') {
        const parsed = safeParseVaultJson<SavedCollectionPayload | null>(row.payloadJson, null);
        if (parsed) savedCollections.push({ id: d.id, data: parsed });
      } else if (row.kind === 'life_milestone') {
        const parsed = safeParseVaultJson<LifeMilestonePayload | null>(row.payloadJson, null);
        if (parsed) lifeMilestones.push({ id: d.id, data: parsed });
      }
    });

    return {
      schemaVersion: 1,
      app: 'NEXORA',
      exportedAtMs: Date.now(),
      uid,
      profileSettings: {
        displayName: myProfile?.displayName,
        bio: myProfile?.bio,
        location: myProfile?.location,
        website: myProfile?.website,
        theme: myProfile?.theme,
        layoutStyle: myProfile?.layoutStyle,
        visibility: myProfile?.visibility,
        friendsListPrivacy: myProfile?.friendsListPrivacy,
        activityVisibility: myProfile?.activityVisibility,
        messagePrivacy: myProfile?.messagePrivacy,
        hideActivityStatus: myProfile?.hideActivityStatus,
      },
      privatePreferences: {
        language: myPrivate?.language,
        quietMode: myPrivate?.quietMode,
        focusMode: myPrivate?.focusMode,
        reducedMotion: myPrivate?.reducedMotion,
        highContrast: myPrivate?.highContrast,
        fontSize: myPrivate?.fontSize,
        friendRequestPermission: myPrivate?.friendRequestPermission,
        messagePrivacy: myPrivate?.messagePrivacy,
        defaultChatTheme: myPrivate?.defaultChatTheme,
        defaultAccentColor: myPrivate?.defaultAccentColor,
      },
      feedPrefs,
      chatFolders,
      savedCollections,
      lifeMilestones,
    };
  };

  const handleSaveCloudBackup = async () => {
    if (!uid) return;
    setBackupBusy('cloud');
    try {
      const snapshot = await buildBackupSnapshot();
      const serialized = JSON.stringify(snapshot);
      if (serialized.length > 46000) {
        throw new Error('Snapshot exceeds cloud vault document limit; please download JSON backup instead.');
      }
      await setDoc(doc(db, 'userVault', uid, 'items', 'account_backup_latest'), {
        uid,
        kind: 'account_backup',
        title: `Cloud Backup (${new Date(snapshot.exportedAtMs).toLocaleDateString()})`,
        payloadJson: serialized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid), {
        lastBackupAtMs: snapshot.exportedAtMs,
        updatedAt: serverTimestamp(),
      });
      showToast('Cloud backup snapshot saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save cloud backup.', 'error');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleDownloadJsonBackup = async () => {
    if (!uid) return;
    setBackupBusy('download');
    try {
      const snapshot = await buildBackupSnapshot();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexora-backup-${myProfile?.username || uid.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      await updateDoc(doc(db, 'users', uid), {
        lastBackupAtMs: snapshot.exportedAtMs,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      showToast('Recovery JSON downloaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setBackupBusy(null);
    }
  };

  const applyBackupSnapshot = async (snapshot: AccountBackupSnapshot) => {
    if (!uid) return;
    setBackupBusy('restore');
    try {
      const pPatch: Partial<Profile> = {};
      if (snapshot.profileSettings.displayName) pPatch.displayName = snapshot.profileSettings.displayName;
      if (snapshot.profileSettings.bio !== undefined) pPatch.bio = snapshot.profileSettings.bio;
      if (snapshot.profileSettings.location !== undefined) pPatch.location = snapshot.profileSettings.location;
      if (snapshot.profileSettings.website !== undefined) pPatch.website = snapshot.profileSettings.website;
      if (snapshot.profileSettings.theme) pPatch.theme = snapshot.profileSettings.theme as Profile['theme'];
      if (snapshot.profileSettings.layoutStyle) {
        pPatch.layoutStyle = snapshot.profileSettings.layoutStyle as Profile['layoutStyle'];
      }
      if (snapshot.profileSettings.visibility) {
        pPatch.visibility = snapshot.profileSettings.visibility as Profile['visibility'];
      }
      if (snapshot.profileSettings.friendsListPrivacy) {
        pPatch.friendsListPrivacy = snapshot.profileSettings.friendsListPrivacy as Profile['friendsListPrivacy'];
      }
      if (snapshot.profileSettings.activityVisibility) {
        pPatch.activityVisibility = snapshot.profileSettings.activityVisibility as Profile['activityVisibility'];
      }
      if (snapshot.profileSettings.messagePrivacy) {
        pPatch.messagePrivacy = snapshot.profileSettings.messagePrivacy as Profile['messagePrivacy'];
      }
      if (typeof snapshot.profileSettings.hideActivityStatus === 'boolean') {
        pPatch.hideActivityStatus = snapshot.profileSettings.hideActivityStatus;
      }
      if (Object.keys(pPatch).length > 0) {
        await saveMyProfilePatch(pPatch);
      }

      const privPatch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(snapshot.privatePreferences)) {
        if (v !== undefined) privPatch[k] = v;
      }
      if (Object.keys(privPatch).length > 0) {
        await updateDoc(doc(db, 'users', uid), {
          ...privPatch,
          updatedAt: serverTimestamp(),
        });
      }

      if (snapshot.feedPrefs) {
        await setDoc(doc(db, 'userVault', uid, 'items', 'feed_prefs_default'), {
          uid,
          kind: 'feed_prefs',
          title: 'Smart Feed Preferences',
          payloadJson: JSON.stringify(snapshot.feedPrefs),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const cf of snapshot.chatFolders) {
        await setDoc(doc(db, 'userVault', uid, 'items', cf.id), {
          uid,
          kind: 'chat_folder',
          title: (cf.data.name || 'Folder').slice(0, 160),
          payloadJson: JSON.stringify(cf.data),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const sc of snapshot.savedCollections) {
        await setDoc(doc(db, 'userVault', uid, 'items', sc.id), {
          uid,
          kind: 'saved_collection',
          title: (sc.data.name || 'Collection').slice(0, 160),
          payloadJson: JSON.stringify(sc.data),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const lm of snapshot.lifeMilestones) {
        await setDoc(doc(db, 'userVault', uid, 'items', lm.id), {
          uid,
          kind: 'life_milestone',
          title: (lm.data.title || 'Milestone').slice(0, 160),
          payloadJson: JSON.stringify(lm.data),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      showToast('Account settings, folders, and milestones restored!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRestoreFromFile = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = validateBackupSnapshot(JSON.parse(text));
      await applyBackupSnapshot(parsed);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup JSON file.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const tabs: Array<{ id: CenterTab; label: string; icon: typeof Shield }> = [
    { id: 'overview', label: 'Security & Privacy', icon: Shield },
    { id: '2fa', label: 'Two-Factor (2FA)', icon: KeyRound },
    { id: 'devices', label: `Devices (${devices.length})`, icon: Smartphone },
    { id: 'backup', label: 'Backup & Recovery', icon: Cloud },
    { id: 'reports', label: `My Reports (${myReports.length})`, icon: Flag },
  ];

  return (
    <section className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-base sm:text-lg flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-pink-400" />
            Security &amp; Privacy Center
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Manage 2FA protection, active devices, privacy boundaries, reports, and account recovery.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-purple-600/10 to-pink-500/10 border border-purple-500/20 text-right">
          <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">Security Score</p>
          <p className="text-base font-display font-bold text-purple-700 dark:text-pink-300 tabular-nums">
            {securityPosture.score}/100 · {securityPosture.level}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-100 dark:border-zinc-800 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                active
                  ? 'nexora-gradient text-white shadow-sm'
                  : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Security Posture & Privacy Controls */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Score progress bar + actionable checklist */}
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Account Hardening Progress</span>
              <span className="tabular-nums text-purple-600 dark:text-pink-400">{securityPosture.score}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full nexora-gradient rounded-full transition-all duration-300"
                style={{ width: `${securityPosture.score}%` }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {securityPosture.checks.map((c) => (
                <div key={c.id} className="flex items-center gap-2 text-xs">
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span className={c.passed ? 'text-zinc-700 dark:text-zinc-200' : 'text-zinc-500 dark:text-zinc-400'}>
                    {c.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Live Privacy Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <label className="font-semibold text-zinc-700 dark:text-zinc-200 block">Profile Visibility</label>
              <select
                value={myProfile?.visibility || (myProfile?.isPrivate ? 'friends' : 'public')}
                disabled={savingPrivacy}
                onChange={(e) => {
                  const val = e.target.value as 'public' | 'friends' | 'private';
                  void updateProfilePrivacyField({ visibility: val, isPrivate: val !== 'public' });
                }}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 text-xs"
              >
                <option value="public">Public (Everyone)</option>
                <option value="friends">Friends Only</option>
                <option value="private">Private (Only Me)</option>
              </select>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <label className="font-semibold text-zinc-700 dark:text-zinc-200 block">Friends List Privacy</label>
              <select
                value={myProfile?.friendsListPrivacy || 'public'}
                disabled={savingPrivacy}
                onChange={(e) =>
                  void updateProfilePrivacyField({
                    friendsListPrivacy: e.target.value as 'public' | 'friends' | 'private',
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 text-xs"
              >
                <option value="public">Everyone</option>
                <option value="friends">Friends Only</option>
                <option value="private">Only Me</option>
              </select>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <label className="font-semibold text-zinc-700 dark:text-zinc-200 block">Direct Messages</label>
              <select
                value={myProfile?.messagePrivacy || 'everyone'}
                disabled={savingPrivacy}
                onChange={(e) => {
                  const val = e.target.value as 'everyone' | 'friends';
                  void updateProfilePrivacyField({ messagePrivacy: val });
                  void updatePrivateUserField({ messagePrivacy: val });
                }}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 text-xs"
              >
                <option value="everyone">Everyone on NEXORA</option>
                <option value="friends">Friends Only</option>
              </select>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <label className="font-semibold text-zinc-700 dark:text-zinc-200 block">Who Can Send Friend Requests</label>
              <select
                value={myPrivate?.friendRequestPermission || 'everyone'}
                disabled={savingPrivacy}
                onChange={(e) =>
                  void updatePrivateUserField({
                    friendRequestPermission: e.target.value as 'everyone' | 'friends_of_friends',
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 text-xs"
              >
                <option value="everyone">Everyone</option>
                <option value="friends_of_friends">Friends of Friends</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(myProfile?.isPrivate)}
                onChange={(e) => void updatePrivateAccount(e.target.checked)}
                className="rounded border-zinc-300 text-purple-600 focus:ring-purple-500"
              />
              Quick Private Account Mode
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(myProfile?.hideActivityStatus)}
                onChange={(e) => void updatePresenceVisibility(e.target.checked)}
                className="rounded border-zinc-300 text-purple-600 focus:ring-purple-500"
              />
              Hide Online / Active Status
            </label>
          </div>

          {/* Blocked & Restricted Users */}
          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
            <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
              Blocked &amp; Restricted Accounts ({blocks.length})
            </h3>
            {blocks.length === 0 ? (
              <p className="text-xs text-zinc-500">You have not blocked or restricted any accounts.</p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {blocks.map((b) => {
                  const target = profilesMap[b.blockedUid];
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                    >
                      <span className="truncate font-medium">
                        {target?.displayName || b.blockedUid.slice(0, 10)}{' '}
                        <span className="text-zinc-400">({b.kind})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void unblockUser(b.blockedUid)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 font-semibold"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Two-Factor Authentication */}
      {tab === '2fa' && (
        <div className="space-y-4">
          {twoFactorEnabled && twoFactorConfig ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> Two-Factor Authentication is Enabled
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">
                    Remaining single-use backup recovery codes:{' '}
                    <strong>{twoFactorConfig.recoveryHashes?.length || 0}</strong> · Trusted devices:{' '}
                    <strong>{twoFactorConfig.trustedDeviceIds?.length || 0}</strong>
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  Disable Two-Factor Authentication
                </p>
                <p className="text-[11px] text-zinc-500">
                  Verify with a 6-digit authenticator code or backup recovery code before turning 2FA off.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={disableCodeInput}
                    onChange={(e) => setDisableCodeInput(e.target.value)}
                    placeholder="Enter 6-digit code or backup code"
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={setupBusy}
                    onClick={handleDisable2fa}
                    className="min-h-[38px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    {setupBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Disable 2FA
                  </button>
                </div>
              </div>
            </div>
          ) : setupData ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-col items-center gap-3 text-center">
                  <p className="text-xs font-bold">1. Scan QR Code in Authenticator App</p>
                  <div className="p-3 rounded-2xl bg-white shadow-sm">
                    <QRCodeSVG value={setupData.otpAuthUri} size={160} level="M" />
                  </div>
                  <div className="w-full space-y-1">
                    <p className="text-[11px] text-zinc-500">Or enter manual setup key:</p>
                    <div className="flex items-center justify-center gap-1.5">
                      <code className="px-2.5 py-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 text-[11px] font-mono break-all">
                        {setupData.secret}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(setupData.secret).catch(() => {});
                          setCopiedSecret(true);
                          window.setTimeout(() => setCopiedSecret(false), 1800);
                        }}
                        className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800"
                        aria-label="Copy secret"
                      >
                        {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold">2. Save Your 8 Backup Recovery Codes</p>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(setupData.recoveryCodes.join('\n')).catch(() => {});
                        setCopiedRecovery(true);
                        window.setTimeout(() => setCopiedRecovery(false), 1800);
                      }}
                      className="text-[11px] font-semibold text-purple-600 dark:text-pink-400 inline-flex items-center gap-1"
                    >
                      {copiedRecovery ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedRecovery ? 'Copied' : 'Copy All'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {setupData.recoveryCodes.map((c) => (
                      <code
                        key={c}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 font-mono text-[11px] text-center"
                      >
                        {c}
                      </code>
                    ))}
                  </div>
                  <div className="pt-2 space-y-2 border-t border-zinc-200 dark:border-zinc-800">
                    <p className="text-xs font-bold">3. Enter 6-Digit Code to Activate</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={verifyCodeInput}
                        onChange={(e) => setVerifyCodeInput(e.target.value)}
                        placeholder="000000"
                        maxLength={8}
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 font-mono text-sm text-center tracking-widest"
                      />
                      <button
                        type="button"
                        disabled={setupBusy || !verifyCodeInput.trim()}
                        onClick={handleConfirm2faEnable}
                        className="min-h-[38px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-1.5"
                      >
                        {setupBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Enable 2FA
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSetupData(null)}
                className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                Cancel setup
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-bold flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-purple-600" /> Protect Your Account with TOTP 2FA
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Works with Google Authenticator, Authy, 1Password, or Apple Passwords, plus 8 single-use recovery codes.
                </p>
              </div>
              <button
                type="button"
                disabled={setupBusy}
                onClick={handleStart2faSetup}
                className="min-h-[42px] px-5 rounded-2xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm disabled:opacity-60"
              >
                {setupBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                Set Up 2FA
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Login Device Management */}
      {tab === 'devices' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Active browser and PWA sessions signed into your NEXORA account.
            </p>
            {devices.length > 1 && (
              <button
                type="button"
                onClick={handleRevokeAllOtherDevices}
                className="min-h-[34px] px-3 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out Other Devices
              </button>
            )}
          </div>

          {devices.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">Registering current device session…</p>
          ) : (
            <div className="space-y-2">
              {devices.map(({ id, data }) => {
                const isCurrent = data.deviceId === localDeviceId;
                const Icon =
                  data.deviceType === 'Mobile'
                    ? Smartphone
                    : data.deviceType === 'Tablet'
                      ? Tablet
                      : Laptop;
                return (
                  <div
                    key={id}
                    className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-purple-600/10 text-purple-600 dark:text-pink-400 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-zinc-900 dark:text-white flex items-center gap-2 flex-wrap">
                          <span>{data.label}</span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold">
                              This Device
                            </span>
                          )}
                          {data.isPwa && (
                            <span className="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-600 dark:text-purple-300 text-[10px] font-semibold">
                              Installed App
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Network: {data.networkMask || 'Active'} · Last active {formatRelativeTime(data.lastActiveMs)}
                        </p>
                      </div>
                    </div>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeDevice(id, data.label)}
                        className="min-h-[34px] px-3 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-red-500 hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Sign Out
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Account Backup & Recovery */}
      {tab === 'backup' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={handleSaveCloudBackup}
              className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50 text-left space-y-1.5 transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-purple-600 dark:text-pink-400">
                {backupBusy === 'cloud' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                Save Cloud Snapshot
              </div>
              <p className="text-[11px] text-zinc-500">
                Save encrypted-to-owner profile preferences, chat folders, collections, and milestones in your cloud vault.
              </p>
            </button>

            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={handleDownloadJsonBackup}
              className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50 text-left space-y-1.5 transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-white">
                {backupBusy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 text-orange-500" />}
                Download Recovery JSON
              </div>
              <p className="text-[11px] text-zinc-500">
                Export an offline portable recovery file of your NEXORA settings and collections.
              </p>
            </button>

            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => fileInputRef.current?.click()}
              className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50 text-left space-y-1.5 transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-white">
                {backupBusy === 'restore' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-emerald-500" />}
                Restore From JSON File
              </div>
              <p className="text-[11px] text-zinc-500">
                Upload a saved NEXORA recovery JSON file to restore preferences, folders, and milestones.
              </p>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleRestoreFromFile(e.target.files?.[0])}
            className="hidden"
          />

          {cloudBackupItem && (
            <div className="p-4 rounded-2xl bg-purple-600/5 border border-purple-500/20 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-zinc-900 dark:text-white">{cloudBackupItem.title}</p>
                <p className="text-[11px] text-zinc-500">
                  Last saved {formatRelativeTime(cloudBackupItem.updatedAtMs)} ·{' '}
                  {cloudBackupItem.snapshot.chatFolders.length} chat folders ·{' '}
                  {cloudBackupItem.snapshot.savedCollections.length} saved collections ·{' '}
                  {cloudBackupItem.snapshot.lifeMilestones.length} life milestones
                </p>
              </div>
              <button
                type="button"
                disabled={backupBusy !== null}
                onClick={() => void applyBackupSnapshot(cloudBackupItem.snapshot)}
                className="min-h-[36px] px-3.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restore Cloud Snapshot
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: My Moderation Reports */}
      {tab === 'reports' && (
        <div className="space-y-2.5">
          {myReports.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">
              You have not submitted any content or safety reports.
            </p>
          ) : (
            myReports.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                    <span className="capitalize">{r.targetType}</span>
                    {r.category && (
                      <span className="px-2 py-0.5 rounded-md bg-zinc-200 dark:bg-zinc-800 text-[10px] capitalize">
                        {r.category.replace('_', ' ')}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-zinc-500 line-clamp-2">{r.reason}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                    r.status === 'resolved'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : r.status === 'dismissed'
                        ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {r.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
