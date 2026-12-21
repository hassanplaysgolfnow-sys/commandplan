import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Crown,
  Gift,
  Lock,
  Mail,
  MailCheck,
  Palette,
  RefreshCw,
  Shield,
  User,
  UserPlus,
  Zap,
} from "lucide-react";
import React, { useState } from "react";
import { auth, FIREBASE_PROJECT_ID, googleProvider } from "../firebase";
import { ActiveSession, ThemePreference } from "../types";
import { createGuestSession } from "../utils/authStorage";
import { ThemeToggle } from "./ThemeToggle";

export const EMAIL_SIGNIN_STORAGE_KEY = "cp_email_signin_pending";

interface AuthScreenProps {
  onGuestContinue: (session: ActiveSession) => void;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  systemThemeLabel: string;
  needsEmailLinkConfirm?: boolean;
  emailLinkError?: string | null;
  onClearEmailLinkPrompt?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onGuestContinue,
  themePreference,
  onChangeTheme,
  systemThemeLabel,
  needsEmailLinkConfirm = false,
  emailLinkError = null,
  onClearEmailLinkPrompt,
}) => {
  const [mode, setMode] = useState<"email-link" | "signin" | "signup">("email-link");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(emailLinkError);
  const [needsConsoleEmailSetup, setNeedsConsoleEmailSetup] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setNeedsConsoleEmailSetup(false);
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/popup-closed-by-user") {
        setErrorMsg("Google sign-in popup was closed before completing.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Google sign-in failed.");
      }
      setSubmitting(false);
    }
  };

  const handleSendEmailLink = async (targetEmail: string) => {
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail) return;
    setErrorMsg(null);
    setNeedsConsoleEmailSetup(false);
    setSubmitting(true);

    try {
      const actionCodeSettings = {
        url: window.location.origin + window.location.pathname,
        handleCodeInApp: true,
      };
      await sendSignInLinkToEmail(auth, cleanEmail, actionCodeSettings);
      window.localStorage.setItem(EMAIL_SIGNIN_STORAGE_KEY, cleanEmail);
      setLinkSentTo(cleanEmail);
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/operation-not-allowed") {
        setNeedsConsoleEmailSetup(true);
        setErrorMsg(
          "Email Link (passwordless) sign-in is not enabled in Firebase Console yet. Enable Email/Password and turn on 'Email link (passwordless sign-in)' below, or continue with Google."
        );
      } else if (code === "auth/invalid-email") {
        setErrorMsg("Please enter a valid Gmail or email address.");
      } else if (code === "auth/unauthorized-continue-uri") {
        setErrorMsg(
          "This app domain isn't listed in Firebase Authorized Domains yet. Add this host under Authentication > Settings > Authorized domains."
        );
      } else if (code === "auth/quota-exceeded") {
        setErrorMsg("Too many sign-in emails sent recently. Wait a few minutes and try again.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Could not send verification email.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteEmailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await signInWithEmailLink(auth, cleanEmail, window.location.href);
      window.localStorage.removeItem(EMAIL_SIGNIN_STORAGE_KEY);
      window.history.replaceState({}, document.title, window.location.pathname);
      onClearEmailLinkPrompt?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not verify the sign-in link. Request a fresh email and try again."
      );
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "email-link") {
      await handleSendEmailLink(email);
      return;
    }

    setErrorMsg(null);
    setNeedsConsoleEmailSetup(false);
    setSubmitting(true);

    try {
      if (mode === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Ignore throttling
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/operation-not-allowed") {
        setNeedsConsoleEmailSetup(true);
        setErrorMsg(
          "Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication > Sign-in method, or sign in with Google below."
        );
      } else if (
        code === "auth/invalid-credential" ||
        code === "auth/wrong-password" ||
        code === "auth/user-not-found"
      ) {
        setErrorMsg(
          "Invalid email or password. Double-check your credentials or switch to Email Verification."
        );
      } else if (code === "auth/email-already-in-use") {
        setErrorMsg("An account with this email already exists. Switch to Email Verification or Password.");
      } else if (code === "auth/weak-password") {
        setErrorMsg("Password must be at least 6 characters.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
      }
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100 flex flex-col px-4 py-6 relative overflow-x-hidden">
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[380px] -z-0"
        style={{
          background:
            "radial-gradient(ellipse 65% 55% at 50% 0%, rgba(56, 189, 248, 0.14), transparent 72%)",
        }}
        aria-hidden="true"
      />
      <div className="w-full max-w-4xl mx-auto flex justify-end relative z-10">
        <ThemeToggle
          preference={themePreference}
          onChange={onChangeTheme}
          systemLabel={systemThemeLabel}
        />
      </div>

      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-center py-6 relative z-10">
        <div className="mb-8 text-center">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            CommandPlan
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            AI student organizer for schedules, exam countdowns, checklists, alarms, and focus sprints
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.08] rounded-xl p-6 sm:p-7 space-y-5 shadow-xs dark:shadow-none">
          {needsEmailLinkConfirm ? (
            <form onSubmit={handleCompleteEmailLink} className="space-y-4">
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-500/30">
                <MailCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1">
                  <p className="font-semibold">Confirm your email to finish signing in</p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Re-enter the Gmail address you sent the verification link to.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-email-link"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="confirm-email-link"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium" role="alert">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#38bdf8] text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Verify &amp; Sign In</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  window.history.replaceState({}, document.title, window.location.pathname);
                  onClearEmailLinkPrompt?.();
                }}
                className="w-full text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                Back to sign-in options
              </button>
            </form>
          ) : (
            <>
              <div className="grid grid-cols-3 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode("email-link");
                    setErrorMsg(null);
                    setNeedsConsoleEmailSetup(false);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === "email-link"
                      ? "bg-[#38bdf8] text-slate-950"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Gmail Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setErrorMsg(null);
                    setNeedsConsoleEmailSetup(false);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === "signin"
                      ? "bg-[#38bdf8] text-slate-950"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setErrorMsg(null);
                    setNeedsConsoleEmailSetup(false);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === "signup"
                      ? "bg-[#38bdf8] text-slate-950"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {mode === "email-link" && linkSentTo ? (
                <div className="p-4 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <MailCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Verification email sent to your Gmail
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">
                        Open <span className="font-mono-tabular font-semibold">{linkSentTo}</span>{" "}
                        and click the CommandPlan sign-in link — no phone tapping or password needed.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setLinkSentTo(null)}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    >
                      Change email
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSendEmailLink(linkSentTo)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Resend email</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEmailSubmit} className="space-y-4">
                  {mode === "email-link" && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Enter your Gmail address and we&apos;ll send a one-click verification link directly to your inbox — skip phone tapping prompts.
                    </p>
                  )}

                  {mode === "signup" && (
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Name
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-name"
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {mode === "email-link" ? "Gmail / Email" : "Email"}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@gmail.com"
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {mode !== "email-link" && (
                    <div>
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-password"
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                        />
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="text-xs text-rose-600 dark:text-rose-400 space-y-1.5" role="alert">
                      <p className="font-medium">{errorMsg}</p>
                      {needsConsoleEmailSetup && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Firebase Console path:{" "}
                          <span className="font-mono-tabular text-sky-700 dark:text-sky-300">
                            console.firebase.google.com/project/{FIREBASE_PROJECT_ID}/authentication/providers
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#38bdf8] text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-60"
                  >
                    {mode === "email-link" ? (
                      <MailCheck className="w-4 h-4" />
                    ) : mode === "signup" ? (
                      <UserPlus className="w-4 h-4" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    <span>
                      {mode === "email-link"
                        ? submitting
                          ? "Sending verification..."
                          : "Send Verification to Gmail"
                        : mode === "signup"
                          ? "Create Account"
                          : "Sign In with Password"}
                    </span>
                  </button>
                </form>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                <span className="shrink mx-3 text-xs text-slate-500 dark:text-slate-400">
                  or continue with Google
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleSignIn}
                className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#090d16]/75 border border-slate-200 dark:border-white/[0.08] space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-900 dark:text-white">
                <Crown className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400 shrink-0" />
                <span>Free perks when you sign in</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-1.5">
                  <Cloud className="w-3 h-3 text-sky-500 shrink-0" />
                  <span>Cloud sync across devices</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Zap className="w-3 h-3 text-amber-500 shrink-0" />
                  <span>1.25× XP boost + goal XP</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Shield className="w-3 h-3 text-emerald-500 shrink-0" />
                  <span>1 monthly streak freeze</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Gift className="w-3 h-3 text-rose-500 shrink-0" />
                  <span>+100 welcome bonus XP</span>
                </li>
                <li className="flex items-center gap-1.5 sm:col-span-2">
                  <Palette className="w-3 h-3 text-violet-500 shrink-0" />
                  <span>9 exclusive accent themes (Aurora, Coral, Mint, Gold &amp; more)</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onGuestContinue(createGuestSession())}
              className="w-full py-2.5 px-4 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Continue as Guest
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed">
              Guest mode saves locally on this browser without member perks or cloud sync.
            </p>
          </div>
        </div>

        <section
          aria-label="About CommandPlan"
          className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left border-t border-slate-200 dark:border-slate-800 pt-6"
        >
          <div>
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white">School &amp; Exam Importer</h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Scan timetable screenshots or PDFs to build weekly classes, exam countdowns, and study plans.
            </p>
          </div>
          <div>
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white">Multi-Mode &amp; Focus Timer</h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Switch between Daily Reset, School, Fitness, Projects, and distraction-free Focus Sprints.
            </p>
          </div>
          <div>
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white">Alarms &amp; PDF Export</h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Custom alert sounds, laptop notifications, and printable PDF or calendar schedule exports.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
