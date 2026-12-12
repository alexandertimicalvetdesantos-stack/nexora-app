import { useState } from 'react';
import { ShieldCheck, KeyRound, Loader2, LogOut, AlertCircle } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { verifyTwoFactorCode } from '../lib/api';
import { getOrCreateLocalDeviceId, type TwoFactorVaultConfig } from '../lib/security';
import { NexoraLogo } from './NexoraLogo';

interface TwoFactorGateProps {
  uid: string;
  email?: string;
  config: TwoFactorVaultConfig;
  onVerified: () => void;
  onLogout: () => Promise<void>;
}

export function TwoFactorGate({ uid, email, config, onVerified, onLogout }: TwoFactorGateProps) {
  const [code, setCode] = useState('');
  const [trustDevice, setTrustDevice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await verifyTwoFactorCode({
        secret: config.secret,
        code: code.trim(),
        recoveryHashes: config.recoveryHashes,
      });

      const deviceId = getOrCreateLocalDeviceId();
      const nextHashes =
        res.method === 'recovery' && res.matchedHashIndex >= 0
          ? config.recoveryHashes.filter((_, idx) => idx !== res.matchedHashIndex)
          : config.recoveryHashes;
      const nextTrusted = trustDevice
        ? Array.from(new Set([...(config.trustedDeviceIds || []), deviceId])).slice(-20)
        : config.trustedDeviceIds || [];

      const updatedPayload: TwoFactorVaultConfig = {
        ...config,
        recoveryHashes: nextHashes,
        trustedDeviceIds: nextTrusted,
        lastVerifiedAtMs: Date.now(),
      };

      await updateDoc(doc(db, 'userVault', uid, 'items', 'two_factor_config'), {
        title: 'Two-Factor Authentication',
        payloadJson: JSON.stringify(updatedPayload),
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-zinc-50 dark:bg-[#0B0D14] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <NexoraLogo size="sm" />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 dark:text-pink-400">
            <ShieldCheck className="w-4 h-4" /> 2FA Protected
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-bold text-xl text-zinc-950 dark:text-white">
            Two-Factor Verification
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Enter the 6-digit code from your authenticator app or an 8-character backup recovery code
            {email ? ` for ${email}` : ''}.
          </p>
        </div>

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-purple-600" />
              Verification or Recovery Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456 or ABCD-EFGH"
              autoFocus
              maxLength={24}
              className="w-full px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-center font-mono text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
              className="rounded border-zinc-300 text-purple-600 focus:ring-purple-500"
            />
            Trust this browser/device for future logins
          </label>

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !code.trim()}
            className="w-full min-h-[46px] rounded-2xl nexora-gradient text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-purple-600/20"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {busy ? 'Verifying…' : 'Verify & Continue'}
          </button>
        </form>

        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
          <span className="text-zinc-400">Device ID: {getOrCreateLocalDeviceId().slice(0, 10)}</span>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 font-semibold text-zinc-600 dark:text-zinc-300 hover:text-red-500"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
