import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { DEFAULT_SOUND_SETTINGS, UserWorkspaceData } from "../types";
import { createDefaultWorkspace } from "./authStorage";

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: email.slice(0, 320),
        displayName: (displayName || "Student").slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          email: email.slice(0, 320),
          displayName: (displayName || "Student").slice(0, 120),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchFirestoreWorkspace(
  uid: string
): Promise<UserWorkspaceData | null> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return null;
  const path = `workspaces/${uid}`;
  const ref = doc(db, "workspaces", uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const raw = snap.data() as Partial<UserWorkspaceData>;
    const fallback = createDefaultWorkspace(false);
    return {
      activeMode: raw.activeMode || fallback.activeMode,
      brainDump: typeof raw.brainDump === "string" ? raw.brainDump : "",
      soundSettings: {
        ...DEFAULT_SOUND_SETTINGS,
        ...(raw.soundSettings || {}),
        customTracks: Array.isArray(raw.soundSettings?.customTracks)
          ? raw.soundSettings.customTracks.slice(0, 20)
          : [],
      },
      tasks: Array.isArray(raw.tasks) ? raw.tasks.slice(0, 300) : fallback.tasks,
      schoolClasses: Array.isArray(raw.schoolClasses) ? raw.schoolClasses.slice(0, 100) : [],
      exams: Array.isArray(raw.exams) ? raw.exams.slice(0, 100) : [],
      studyPlan: Array.isArray(raw.studyPlan) ? raw.studyPlan.slice(0, 300) : [],
      scheduleBlocks: Array.isArray(raw.scheduleBlocks) ? raw.scheduleBlocks.slice(0, 300) : [],
      alarms: Array.isArray(raw.alarms) ? raw.alarms.slice(0, 50) : [],
      reminders: Array.isArray(raw.reminders) ? raw.reminders.slice(0, 200) : [],
      flashcards: Array.isArray(raw.flashcards) ? raw.flashcards.slice(0, 200) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFirestoreWorkspace(
  uid: string,
  data: UserWorkspaceData
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  const path = `workspaces/${uid}`;
  const ref = doc(db, "workspaces", uid);

  // Enforce blueprint volumetric boundaries before writing
  const sanitizedPayload = {
    ownerId: uid,
    activeMode: data.activeMode,
    brainDump: (data.brainDump || "").slice(0, 50000),
    soundSettings: {
      muted: Boolean(data.soundSettings.muted),
      volume: Math.max(0, Math.min(1, Number(data.soundSettings.volume ?? 0.8))),
      reminderSoundId: (data.soundSettings.reminderSoundId || "soft-chime").slice(0, 128),
      alarmSoundId: (data.soundSettings.alarmSoundId || "urgent-alarm").slice(0, 128),
      focusSoundId: (data.soundSettings.focusSoundId || "upbeat-arpeggio").slice(0, 128),
      customTracks: (data.soundSettings.customTracks || []).slice(0, 20),
    },
    tasks: (data.tasks || []).slice(0, 300),
    schoolClasses: (data.schoolClasses || []).slice(0, 100),
    exams: (data.exams || []).slice(0, 100),
    studyPlan: (data.studyPlan || []).slice(0, 300),
    scheduleBlocks: (data.scheduleBlocks || []).slice(0, 300),
    alarms: (data.alarms || []).slice(0, 50),
    reminders: (data.reminders || []).slice(0, 200),
    flashcards: (data.flashcards || []).slice(0, 200),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, sanitizedPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
