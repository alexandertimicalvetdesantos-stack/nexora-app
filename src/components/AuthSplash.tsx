import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  Moon,
  Sun,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Users,
  Video,
  Music2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  Lock,
  User as UserIcon,
  AtSign,
  Phone,
  KeyRound,
} from 'lucide-react';
import { auth, FIREBASE_PROJECT_ID, formatAuthError, getAuthErrorCode } from '../lib/firebase';
import { useNexora } from '../context/NexoraContext';
import { APP_ICON_URL, FOUNDER_INFO, SPLASH_BG_URL } from '../types';

type AuthMode = 'login' | 'signup' | 'phone' | 'forgot';

const COUNTRY_CODES = [
  { code: '+977', label: 'NP +977' },
  { code: '+1', label: 'US +1' },
  { code: '+91', label: 'IN +91' },
  { code: '+44', label: 'UK +44' },
  { code: '+61', label: 'AU +61' },
  { code: '+81', label: 'JP +81' },
  { code: '+49', label: 'DE +49' },
  { code: '+971', label: 'AE +971' },
  { code: '', label: 'Custom' },
];

function getPasswordStrength(pw: string): { score: 0 | 1 | 2 | 3; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: 'bg-zinc-200 dark:bg-zinc-800' };
  let points = 0;
  if (pw.length >= 8) points += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) points += 1;
  if (/\d/.test(pw)) points += 1;
  if (/[^a-zA-Z0-9]/.test(pw)) points += 1;
  if (pw.length < 8 || points <= 1) return { score: 1, label: 'Weak', color: 'bg-red-500' };
  if (points <= 2) return { score: 2, label: 'Fair', color: 'bg-orange-500' };
  return { score: 3, label: 'Strong', color: 'bg-emerald-500' };
}

export function AuthSplash() {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    checkUsernameAvailable,
    setPendingSignupProfile,
    darkMode,
    toggleDarkMode,
    showToast,
  } = useNexora();

  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerDisabledFor, setProviderDisabledFor] = useState<'email' | 'phone' | 'google' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Login / Forgot fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Sign Up fields
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [usernameState, setUsernameState] = useState<{
    status: 'idle' | 'checking' | 'available' | 'taken' | 'unchecked';
    message?: string;
  }>({ status: 'idle' });

  // Phone OTP fields
  const [countryCode, setCountryCode] = useState('+977');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneDisplayName, setPhoneDisplayName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const clearFeedback = () => {
    setError(null);
    setProviderDisabledFor(null);
    setNotice(null);
  };

  const switchMode = (next: AuthMode) => {
    clearFeedback();
    setMode(next);
  };

  // Live debounced username availability checker
  useEffect(() => {
    if (mode !== 'signup') return;
    const trimmed = username.trim().toLowerCase();
    if (!trimmed) {
      setUsernameState({ status: 'idle' });
      return;
    }
    setUsernameState({ status: 'checking', message: 'Checking availability…' });
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailable(trimmed);
      if (cancelled) return;
      if (!res.available) {
        setUsernameState({ status: 'taken', message: res.reason || 'Unavailable' });
      } else if (res.unchecked) {
        setUsernameState({ status: 'unchecked', message: res.reason || 'Format valid' });
      } else {
        setUsernameState({ status: 'available', message: `@${res.normalized} is available` });
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, mode, checkUsernameAvailable]);

  // Phone OTP resend countdown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  // Cleanup reCAPTCHA on unmount
  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    };
  }, []);

  const resetRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // ignore
      }
      recaptchaRef.current = null;
    }
  };

  const handleGoogleLogin = async () => {
    clearFeedback();
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      if (getAuthErrorCode(err) === 'auth/operation-not-allowed') {
        setProviderDisabledFor('google');
      }
      const msg = formatAuthError(err);
      if (!msg.includes('closed before completing')) {
        setError(msg);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      if (getAuthErrorCode(err) === 'auth/operation-not-allowed') {
        setProviderDisabledFor('email');
      }
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignup = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (displayName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (usernameState.status === 'taken') {
      setError(usernameState.message || 'Please choose a different username.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!ageConfirmed) {
      setError('You must confirm you are at least 13 years old to create a NEXORA account.');
      return;
    }

    setBusy(true);
    try {
      const { verificationSent } = await signUpWithEmail({
        email,
        password,
        displayName,
        username,
      });
      if (verificationSent) {
        showToast('Account created! Please verify your email from your inbox.', 'success');
      } else {
        showToast('Welcome to NEXORA! Your profile is ready.', 'success');
      }
    } catch (err) {
      if (getAuthErrorCode(err) === 'auth/operation-not-allowed') {
        setProviderDisabledFor('email');
      }
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!email.trim()) {
      setError('Please enter the email address associated with your account.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setNotice(
        `Password reset link sent to ${email.trim()}. Check your inbox and spam folder to recover your account.`
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    clearFeedback();
    const digits = phoneInput.replace(/[\s\-()]/g, '');
    const fullPhone = digits.startsWith('+') ? digits : `${countryCode}${digits}`;
    if (!/^\+[1-9]\d{6,14}$/.test(fullPhone)) {
      setError('Enter a valid international phone number (e.g. +97798XXXXXXXX).');
      return;
    }
    setBusy(true);
    try {
      resetRecaptcha();
      const verifier = new RecaptchaVerifier(auth, 'nexora-recaptcha', {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, fullPhone, verifier);
      confirmationRef.current = result;
      setOtpSentTo(fullPhone);
      setOtpCode('');
      setResendCooldown(60);
      setNotice(`A 6-digit SMS verification code was sent to ${fullPhone}.`);
    } catch (err) {
      resetRecaptcha();
      if (getAuthErrorCode(err) === 'auth/operation-not-allowed') {
        setProviderDisabledFor('phone');
      }
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!confirmationRef.current) {
      setError('Please request a verification code first.');
      return;
    }
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (cleanCode.length < 6) {
      setError('Enter the complete 6-digit OTP code sent to your phone.');
      return;
    }
    setBusy(true);
    try {
      if (phoneDisplayName.trim().length >= 2) {
        setPendingSignupProfile({ displayName: phoneDisplayName.trim() });
      }
      await confirmationRef.current.confirm(cleanCode);
      showToast('Phone verified! Welcome to NEXORA.', 'success');
    } catch (err) {
      setPendingSignupProfile(null);
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const pwStrength = getPasswordStrength(password);

  return (
    <div className="min-h-screen w-full bg-white dark:bg-[#0B0D14] text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Compact 3-zone header */}
      <header className="w-full max-w-7xl mx-auto px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-6">
        <span className="font-display font-extrabold text-xl tracking-tight nexora-gradient-text whitespace-nowrap shrink-0">
          NEXORA
        </span>
        <div className="hidden md:flex items-center gap-5 text-sm text-zinc-500 dark:text-zinc-400">
          <span>Mutual Friends</span>
          <span aria-hidden="true">·</span>
          <span>Live Messaging</span>
          <span aria-hidden="true">·</span>
          <span>Reels &amp; Stories</span>
          <span aria-hidden="true">·</span>
          <span>Google Gemini</span>
        </div>
        <button
          onClick={toggleDarkMode}
          aria-label="Toggle theme"
          className="min-h-[40px] min-w-[40px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* Main 2-column full-viewport presence */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-5 sm:px-6 py-4 sm:py-8 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left: Editorial splash card with generated visual */}
        <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative rounded-3xl overflow-hidden bg-[#0F111A] min-h-[560px] flex-col justify-between p-10 xl:p-12">
          <img
            src={SPLASH_BG_URL}
            alt="NEXORA sculpted glass artwork"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D14] via-[#0B0D14]/45 to-transparent" />

          <div className="relative z-10 flex items-center gap-3">
            <img
              src={APP_ICON_URL}
              alt="NEXORA App Icon"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl object-cover shadow-lg ring-1 ring-white/15"
            />
            <div>
              <p className="text-white font-display font-bold text-sm leading-tight">NEXORA</p>
              <p className="text-white/75 text-xs">Global Friend Network</p>
            </div>
          </div>

          <div className="relative z-10 max-w-xl">
            <h1 className="font-display font-extrabold text-4xl xl:text-6xl tracking-tight text-white leading-[1.06] [text-wrap:balance]">
              Connect. Create. Share. Discover.
            </h1>
            <p className="mt-4 text-base xl:text-lg text-zinc-300 leading-relaxed">
              A next-generation social network built around real mutual friendships, Share Notes with music previews, vertical Reels, live messaging, WebRTC calls, and Google Gemini.
            </p>
            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-white/10 text-xs text-zinc-300">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-pink-400 shrink-0" />
                <span>Real Friends</span>
              </div>
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-orange-400 shrink-0" />
                <span>WebRTC Calls</span>
              </div>
              <div className="flex items-center gap-2">
                <Music2 className="w-4 h-4 text-purple-400 shrink-0" />
                <span>Music Notes</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-pink-300 shrink-0" />
                <span>Secure Auth</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Complete Authentication Panel */}
        <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center">
          {/* Compact mobile hero banner */}
          <div className="lg:hidden mb-5 flex items-center gap-3.5">
            <img
              src={APP_ICON_URL}
              alt="NEXORA"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl object-cover shadow-md ring-1 ring-purple-500/20"
            />
            <div>
              <h1 className="font-display font-extrabold text-xl tracking-tight leading-tight">
                Connect. Create. Share. Discover.
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Real mutual friends · Messaging · Reels · Gemini
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 shadow-sm">
            {/* Mode Switcher Tabs */}
            {mode !== 'forgot' ? (
              <div
                role="tablist"
                aria-label="Authentication methods"
                className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-900/90 mb-6"
              >
                {(
                  [
                    { id: 'login', label: 'Log In' },
                    { id: 'signup', label: 'Sign Up' },
                    { id: 'phone', label: 'Phone OTP' },
                  ] as const
                ).map((tab) => {
                  const active = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => switchMode(tab.id)}
                      className={`min-h-[38px] rounded-xl text-xs font-display font-semibold transition-all ${
                        active
                          ? 'bg-white dark:bg-[#1B1F31] text-zinc-950 dark:text-white shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Log In
              </button>
            )}

            <h2 className="font-display font-bold text-2xl tracking-tight text-zinc-950 dark:text-white">
              {mode === 'login' && 'Welcome back'}
              {mode === 'signup' && 'Create your account'}
              {mode === 'phone' && 'Sign in with Phone'}
              {mode === 'forgot' && 'Reset your password'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              {mode === 'login' && 'Sign in to continue to your NEXORA feed, chats, and friends.'}
              {mode === 'signup' && 'Set up your personal profile with a unique @username.'}
              {mode === 'phone' && 'Verify your mobile number via SMS one-time passcode.'}
              {mode === 'forgot' && 'Enter your account email and we will send a secure recovery link.'}
            </p>

            {/* Feedback alerts */}
            {error && (
              <div
                role="alert"
                className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs sm:text-sm text-red-600 dark:text-red-400 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{error}</span>
                </div>
                {providerDisabledFor && (
                  <div className="pl-6 text-[11px] text-zinc-700 dark:text-zinc-300 space-y-1.5">
                    <p>
                      Admin setup required: open Firebase Console for{' '}
                      <code className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</code> →{' '}
                      <strong>Authentication → Sign-in method</strong> and enable{' '}
                      <strong>
                        {providerDisabledFor === 'email'
                          ? 'Email/Password'
                          : providerDisabledFor === 'phone'
                          ? 'Phone'
                          : 'Google'}
                      </strong>
                      .
                    </p>
                    {providerDisabledFor !== 'google' && (
                      <button
                        type="button"
                        onClick={handleGoogleLogin}
                        disabled={googleBusy}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-600 text-white font-semibold hover:bg-purple-700"
                      >
                        Try Continue with Google instead
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {notice && (
              <div
                role="status"
                className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {/* LOGIN FORM */}
            {mode === 'login' && (
              <form onSubmit={handleEmailLogin} className="mt-5 space-y-3.5">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold mb-1.5 text-zinc-700 dark:text-zinc-300">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || googleBusy}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl nexora-gradient text-white font-display font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20 hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{busy ? 'Signing in…' : 'Log In'}</span>
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}

            {/* SIGN UP FORM */}
            {mode === 'signup' && (
              <form onSubmit={handleEmailSignup} className="mt-5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="signup-name" className="block text-xs font-semibold mb-1 text-zinc-700 dark:text-zinc-300">
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="signup-name"
                        type="text"
                        autoComplete="name"
                        required
                        maxLength={80}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Santosh Timilsaina"
                        className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signup-username" className="block text-xs font-semibold mb-1 text-zinc-700 dark:text-zinc-300">
                      Username
                    </label>
                    <div className="relative">
                      <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="signup-username"
                        type="text"
                        autoComplete="username"
                        required
                        maxLength={26}
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                        placeholder="your_handle"
                        className="w-full min-h-[42px] pl-9 pr-8 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                      />
                      {usernameState.status === 'checking' && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-500 absolute right-3 top-1/2 -translate-y-1/2" />
                      )}
                      {usernameState.status === 'available' && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
                      )}
                      {usernameState.status === 'taken' && (
                        <AlertCircle className="w-3.5 h-3.5 text-red-500 absolute right-3 top-1/2 -translate-y-1/2" />
                      )}
                    </div>
                  </div>
                </div>
                {usernameState.status !== 'idle' && usernameState.message && (
                  <p
                    className={`text-[11px] font-medium ${
                      usernameState.status === 'available'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : usernameState.status === 'taken'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {usernameState.message}
                  </p>
                )}

                <div>
                  <label htmlFor="signup-email" className="block text-xs font-semibold mb-1 text-zinc-700 dark:text-zinc-300">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="signup-password" className="block text-xs font-semibold mb-1 text-zinc-700 dark:text-zinc-300">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 chars"
                        className="w-full min-h-[42px] pl-9 pr-9 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signup-confirm" className="block text-xs font-semibold mb-1 text-zinc-700 dark:text-zinc-300">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="signup-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                      />
                    </div>
                  </div>
                </div>

                {password.length > 0 && (
                  <div className="flex items-center gap-2">
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      {[1, 2, 3].map((step) => (
                        <div
                          key={step}
                          className={`h-1 rounded-full transition-colors ${
                            pwStrength.score >= step ? pwStrength.color : 'bg-zinc-200 dark:bg-zinc-800'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      {pwStrength.label}
                    </span>
                  </div>
                )}

                <label className="flex items-start gap-2.5 pt-1 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ageConfirmed}
                    onChange={(e) => setAgeConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-purple-600 rounded shrink-0"
                  />
                  <span>
                    I confirm I am at least 13 years old and agree to NEXORA&apos;s privacy &amp; community safety standards.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || googleBusy || usernameState.status === 'taken'}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl nexora-gradient text-white font-display font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20 hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{busy ? 'Creating account…' : 'Create Account'}</span>
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}

            {/* PHONE OTP FORM */}
            {mode === 'phone' && (
              <div className="mt-5 space-y-3.5">
                {!otpSentTo ? (
                  <form onSubmit={handleSendOtp} className="space-y-3.5">
                    <div>
                      <label htmlFor="phone-name" className="block text-xs font-semibold mb-1 text-zinc-700 dark:text-zinc-300">
                        Display Name <span className="text-zinc-400 font-normal">(for new accounts)</span>
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="phone-name"
                          type="text"
                          maxLength={80}
                          value={phoneDisplayName}
                          onChange={(e) => setPhoneDisplayName(e.target.value)}
                          placeholder="Your name"
                          className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="phone-number" className="block text-xs font-semibold mb-1 text-zinc-700 dark:text-zinc-300">
                        Phone Number
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Country code"
                          value={countryCode}
                          onChange={(e) => setCountryCode(e.target.value)}
                          className="min-h-[44px] px-2.5 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold shrink-0"
                        >
                          {COUNTRY_CODES.map((c) => (
                            <option key={c.label} value={c.code}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <div className="relative flex-1">
                          <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="phone-number"
                            type="tel"
                            autoComplete="tel"
                            required
                            value={phoneInput}
                            onChange={(e) => setPhoneInput(e.target.value)}
                            placeholder={countryCode ? '98XXXXXXXX' : '+97798XXXXXXXX'}
                            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy || googleBusy}
                      className="w-full min-h-[48px] px-5 py-3 rounded-2xl nexora-gradient text-white font-display font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20 hover:opacity-95 transition-all disabled:opacity-60"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>{busy ? 'Sending code…' : 'Send SMS Code'}</span>
                      {!busy && <ArrowRight className="w-4 h-4" />}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="otp-code" className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          6-digit Verification Code
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSentTo(null);
                            confirmationRef.current = null;
                            clearFeedback();
                          }}
                          className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                        >
                          Change number
                        </button>
                      </div>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="otp-code"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className="w-full min-h-[46px] pl-10 pr-3 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-base font-mono tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy || otpCode.length < 6}
                      className="w-full min-h-[48px] px-5 py-3 rounded-2xl nexora-gradient text-white font-display font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20 hover:opacity-95 transition-all disabled:opacity-60"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>{busy ? 'Verifying…' : 'Verify & Continue'}</span>
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={resendCooldown > 0 || busy}
                        onClick={() => handleSendOtp()}
                        className="text-xs font-semibold text-zinc-500 hover:text-purple-600 dark:hover:text-purple-400 disabled:opacity-50"
                      >
                        {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend SMS code'}
                      </button>
                    </div>
                  </form>
                )}
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Protected by Firebase reCAPTCHA. Standard carrier SMS rates may apply.
                </p>
              </div>
            )}

            {/* FORGOT / ACCOUNT RECOVERY FORM */}
            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="mt-5 space-y-3.5">
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-semibold mb-1.5 text-zinc-700 dark:text-zinc-300">
                    Account email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl nexora-gradient text-white font-display font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20 hover:opacity-95 transition-all disabled:opacity-60"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{busy ? 'Sending link…' : 'Send Reset Link'}</span>
                </button>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Signed up with Google or Phone OTP? Use those tabs directly to recover access without a password.
                </p>
              </form>
            )}

            {/* Divider + Google Sign-In */}
            {mode !== 'forgot' && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    or
                  </span>
                  <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={busy || googleBusy}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white font-display font-semibold text-sm flex items-center justify-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>{googleBusy ? 'Connecting to Google…' : 'Continue with Google'}</span>
                </button>
              </>
            )}

            {/* Invisible Firebase reCAPTCHA mount target */}
            <div id="nexora-recaptcha" />
          </div>

          <p className="mt-5 text-center text-xs text-zinc-500 dark:text-zinc-500">
            Founded by {FOUNDER_INFO.name} ({FOUNDER_INFO.born}) · © {new Date().getFullYear()} NEXORA
          </p>
        </div>
      </main>
    </div>
  );
}
