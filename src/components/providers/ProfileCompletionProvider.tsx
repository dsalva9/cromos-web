'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useSupabaseClient,
  useUser,
} from '@/components/providers/SupabaseProvider';
import { logger } from '@/lib/logger';
import { safeStorage } from '@/lib/safeStorage';
import { isProfileComplete } from '@/lib/profile/isProfileComplete';
import { isPreferredWorld, type PreferredWorld } from '@/types/templates';

/**
 * localStorage key used to persist the "profile completed" flag across
 * full-page navigations (window.location.href).  Without this, the
 * in-memory React state resets on every hard nav, creating a race window
 * where `isComplete` reads `false` before the DB query returns.
 */
const COMPLETED_LOCK_KEY = 'profile_completed';

/**
 * Extended profile type - now includes is_admin to eliminate
 * the separate admin check query in SiteHeader
 */
type UserProfile = {
  nickname: string | null;
  postcode: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  is_patron: boolean;
  is_pro: boolean;
  pro_expires_at: string | null;
  suspended_at: string | null;
  deleted_at: string | null;
  country_code: string;
  preferred_world: PreferredWorld | null;
};

interface ProfileCompletionContextValue {
  profile: UserProfile | null;
  isComplete: boolean;
  isAdmin: boolean;
  loading: boolean;
  /** Whether the initial profile fetch has completed at least once */
  initialFetchDone: boolean;
  refresh: () => Promise<void>;
  updateProfile: (changes: Partial<UserProfile>) => void;
  /** Durably lock isComplete=true for this session (prevents race-condition redirects) */
  markComplete: () => void;
}

const ProfileCompletionContext =
  createContext<ProfileCompletionContextValue | null>(null);

function computeIsComplete(profile: UserProfile | null) {
  if (!profile) return false;
  return isProfileComplete(
    profile.nickname,
    profile.postcode,
    profile.avatar_url,
    profile.country_code
  );
}

/** Read the persisted completion lock from localStorage. */
function readCompletedLock(): boolean {
  return safeStorage.getItem(COMPLETED_LOCK_KEY) === 'true';
}

/** Persist the completion lock to localStorage. */
function writeCompletedLock(value: boolean) {
  if (value) {
    safeStorage.setItem(COMPLETED_LOCK_KEY, 'true');
  } else {
    safeStorage.removeItem(COMPLETED_LOCK_KEY);
  }
}

function isAuthOrTransientError(error: unknown): boolean {
  let msg = '';
  if (error instanceof Error) {
    msg = error.message.toLowerCase();
  } else if (error && typeof error === 'object' && 'message' in error) {
    msg = String((error as { message: string }).message).toLowerCase();
  } else {
    msg = String(error).toLowerCase();
  }
  return (
    msg.includes('not authenticated') ||
    msg.includes('jwt') ||
    msg.includes('token') ||
    msg.includes('undefined has no properties') ||
    msg.includes('_getaccesstoken') ||
    msg.includes('callback is no longer runnable') ||
    msg.includes('abort') ||
    msg.includes('failed to fetch')
  );
}

/**
 * ProfileCompletionProvider - Optimized unified profile context
 * 
 * Now fetches ALL profile data in a SINGLE query:
 * - nickname, postcode, avatar_url (for profile completion)
 * - is_admin (for navigation/header - eliminates separate query)
 * 
 * This removes the redundant admin check query from SiteHeader.
 */
export function ProfileCompletionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading: authLoading } = useUser();
  const userId = user?.id ?? null;
  const supabase = useSupabaseClient();
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    if (safeStorage.getItem('cc_is_pro') === 'true') {
      return {
        nickname: null,
        postcode: null,
        avatar_url: null,
        is_admin: false,
        is_patron: false,
        is_pro: true,
        pro_expires_at: null,
        suspended_at: null,
        deleted_at: null,
        country_code: 'ES',
        preferred_world: null,
      };
    }
    return null;
  });
  const [loading, setLoading] = useState(true);
  // Once true, isComplete stays true for the rest of this session.
  // This prevents transient false readings during re-fetch after profile save.
  // Initialise from localStorage so the flag survives full-page navigations.
  const [completedLock, setCompletedLock] = useState(() => readCompletedLock());
  const completedLockRef = useRef(completedLock);
  /** Track whether the first profile fetch has resolved. */
  const [initialFetchDone, setInitialFetchDone] = useState(false);
  /** User ID that the current `profile` / `initialFetchDone` state belongs to. */
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const activeUserIdRef = useRef<string | null>(userId);
  const prevUserIdRef = useRef<string | null>(userId);
  const fetchSeqRef = useRef(0);

  /** Helper to durably set the completed lock (state + localStorage). */
  const lockComplete = useCallback(() => {
    completedLockRef.current = true;
    setCompletedLock(true);
    writeCompletedLock(true);
  }, []);

  /** Helper to clear the completed lock (sign-out / profile genuinely incomplete). */
  const unlockComplete = useCallback(() => {
    completedLockRef.current = false;
    setCompletedLock(false);
    writeCompletedLock(false);
  }, []);

  const fetchProfile = useCallback(async () => {
    const requestedUserId = userId;
    const seq = ++fetchSeqRef.current;

    if (!requestedUserId) {
      setProfile(null);
      setLoadedUserId(null);
      setLoading(false);
      safeStorage.removeItem('cc_is_pro');
      return;
    }

    // If profile is already locked as complete, skip loading=true
    // to avoid a transient isComplete=false flicker while re-fetching.
    if (!completedLockRef.current) {
      setLoading(true);
    }

    try {
      // Single query for ALL profile data - eliminates redundant queries
      const PROFILE_SELECT =
        'nickname, postcode, avatar_url, is_admin, suspended_at, deleted_at, country_code, is_patron, is_pro, pro_expires_at, preferred_world';
      const { data, error } = await supabase
        .from('profiles')
        .select(
          PROFILE_SELECT as 'nickname, postcode, avatar_url, is_admin, suspended_at, deleted_at, country_code, is_patron, is_pro, pro_expires_at'
        )
        .eq('id', requestedUserId)
        .maybeSingle();

      // Ignore stale responses if user signed out, switched accounts, or a newer fetch started
      if (seq !== fetchSeqRef.current || activeUserIdRef.current !== requestedUserId) {
        return;
      }

      if (error) throw error;

      const rawPreferredWorld = (
        data as { preferred_world?: string | null } | null
      )?.preferred_world;
      const parsedPreferredWorld: PreferredWorld | null = isPreferredWorld(
        rawPreferredWorld
      )
        ? rawPreferredWorld
        : null;

      const profileData: UserProfile = data
        ? {
          nickname: data.nickname ?? null,
          postcode: data.postcode ?? null,
          avatar_url: data.avatar_url ?? null,
          is_admin: data.is_admin ?? false,
          is_patron: data.is_patron ?? false,
          is_pro: data.is_pro ?? false,
          pro_expires_at: data.pro_expires_at ?? null,
          suspended_at: data.suspended_at ?? null,
          deleted_at: data.deleted_at ?? null,
          country_code: data.country_code ?? 'ES',
          preferred_world: parsedPreferredWorld,
        }
        : {
          nickname: null,
          postcode: null,
          avatar_url: null,
          is_admin: false,
          is_patron: false,
          is_pro: false,
          pro_expires_at: null,
          suspended_at: null,
          deleted_at: null,
          country_code: 'ES',
          preferred_world: null,
        };

      setProfile(profileData);
      const isLivePro = Boolean(
        profileData.is_pro &&
          (!profileData.pro_expires_at ||
            Number.isNaN(Date.parse(profileData.pro_expires_at)) ||
            Date.parse(profileData.pro_expires_at) > Date.now())
      );
      if (isLivePro) {
        safeStorage.setItem('cc_is_pro', 'true');
      } else {
        safeStorage.removeItem('cc_is_pro');
      }

      // Check suspension/deletion status (merged from SupabaseProvider)
      if (data?.suspended_at || data?.deleted_at) {
        logger.info('User is suspended/deleted, signing out');
        unlockComplete();
        await supabase.auth.signOut();
        return;
      }

      // Auto-lock if fetched data confirms profile is complete
      if (computeIsComplete(profileData)) {
        lockComplete();
      } else {
        // Profile is genuinely incomplete — clear any stale lock
        unlockComplete();
      }
    } catch (error) {
      if (seq !== fetchSeqRef.current || activeUserIdRef.current !== requestedUserId) {
        return;
      }
      if (isAuthOrTransientError(error)) {
        logger.warnLocal('Auth/session transient error fetching profile:', error);
      } else {
        logger.error('Error fetching profile', error);
      }
      // Don't clear profile if locked — preserve optimistic state
      if (!completedLockRef.current) {
        setProfile(null);
      }
    } finally {
      if (seq === fetchSeqRef.current && activeUserIdRef.current === requestedUserId) {
        setLoadedUserId(requestedUserId);
        setLoading(false);
        setInitialFetchDone(true);
      }
    }
  }, [supabase, userId, lockComplete, unlockComplete]);

  useEffect(() => {
    activeUserIdRef.current = userId;

    const loadProfile = async () => {
      if (authLoading) {
        setLoading(true);
        return;
      }

      if (!userId) {
        fetchSeqRef.current += 1;
        prevUserIdRef.current = null;
        setProfile(null);
        setLoadedUserId(null);
        setLoading(false);
        // Clear persisted lock & pro hint when the user signs out
        unlockComplete();
        safeStorage.removeItem('cc_is_pro');
        setInitialFetchDone(false);
        return;
      }

      // Direct account switch (userA -> userB without intermediate null):
      // immediately clear previous user's state, lock, and cached pro flag.
      if (prevUserIdRef.current !== null && prevUserIdRef.current !== userId) {
        fetchSeqRef.current += 1;
        unlockComplete();
        safeStorage.removeItem('cc_is_pro');
        setProfile(null);
        setLoadedUserId(null);
        setInitialFetchDone(false);
      }
      prevUserIdRef.current = userId;

      try {
        await fetchProfile();
      } catch (error) {
        if (isAuthOrTransientError(error)) {
          logger.warnLocal('Auth/session transient error loading profile:', error);
        } else {
          logger.error('Error loading profile', error);
        }
      }
    };

    void loadProfile();
  }, [authLoading, fetchProfile, userId, unlockComplete]);

  const updateProfile = useCallback(
    (changes: Partial<UserProfile>) => {
      setProfile(prev => {
        const next: UserProfile = {
          nickname: changes.nickname ?? prev?.nickname ?? null,
          postcode: changes.postcode ?? prev?.postcode ?? null,
          avatar_url: changes.avatar_url ?? prev?.avatar_url ?? null,
          is_admin: changes.is_admin ?? prev?.is_admin ?? false,
          is_patron: changes.is_patron ?? prev?.is_patron ?? false,
          is_pro: changes.is_pro ?? prev?.is_pro ?? false,
          pro_expires_at: changes.pro_expires_at ?? prev?.pro_expires_at ?? null,
          suspended_at: changes.suspended_at ?? prev?.suspended_at ?? null,
          deleted_at: changes.deleted_at ?? prev?.deleted_at ?? null,
          country_code: changes.country_code ?? prev?.country_code ?? 'ES',
          preferred_world:
            changes.preferred_world !== undefined
              ? changes.preferred_world
              : (prev?.preferred_world ?? null),
        };
        // Auto-lock if the optimistic update makes profile complete
        if (computeIsComplete(next)) {
          lockComplete();
        }
        return next;
      });
    },
    [lockComplete]
  );

  const markComplete = useCallback(() => {
    lockComplete();
  }, [lockComplete]);

  // When the authenticated user changes (sign-out or account switch), immediately
  // hide the previous user's profile/completion state before child effects run,
  // while preserving cold-start cc_is_pro / completedLock when loadedUserId is null.
  const isStaleUser = loadedUserId !== null && loadedUserId !== userId;
  const exposedProfile = isStaleUser ? null : profile;
  const exposedInitialFetchDone = isStaleUser ? false : initialFetchDone;
  const exposedLoading = isStaleUser ? Boolean(userId) : loading;
  const rawIsComplete = computeIsComplete(exposedProfile);
  // completedLock is sticky: once true, isComplete stays true (for the active user)
  const isComplete = isStaleUser ? false : completedLock || rawIsComplete;

  const contextValue = useMemo<ProfileCompletionContextValue>(
    () => ({
      profile: exposedProfile,
      isComplete,
      isAdmin: exposedProfile?.is_admin ?? false,
      loading: exposedLoading,
      initialFetchDone: exposedInitialFetchDone,
      refresh: fetchProfile,
      updateProfile,
      markComplete,
    }),
    [
      exposedInitialFetchDone,
      exposedLoading,
      exposedProfile,
      fetchProfile,
      isComplete,
      markComplete,
      updateProfile,
    ]
  );

  return (
    <ProfileCompletionContext.Provider value={contextValue}>
      {children}
    </ProfileCompletionContext.Provider>
  );
}

export function useProfileCompletion() {
  const context = useContext(ProfileCompletionContext);
  if (!context) {
    throw new Error(
      'useProfileCompletion must be used within a ProfileCompletionProvider'
    );
  }
  return context;
}

/**
 * Safe optional variant for leaf UI components (e.g. SponsoredBanner) that may
 * occasionally render outside ProfileCompletionProvider (such as unit tests).
 */
export function useOptionalProfileCompletion() {
  return useContext(ProfileCompletionContext);
}
