import { UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { clearAllCaches } from '../lib/dataSafety';
import { clearAppLocalData } from '../lib/userStorage';
import { clearSearchIndex } from './searchService';
import { Session } from '@supabase/supabase-js';

const LAST_ACTIVE_KEY = 'auth_last_active';
const LEGACY_LOGIN_KEY = 'auth_login_timestamp';
const INACTIVITY_LIMIT_MS = 30 * 24 * 60 * 60 * 1000; // 30 days without using AWY on this device

export const authService = {
  /** Records that this device is in use; called on load and whenever Supabase refreshes the session. */
  markActive() {
    localStorage.setItem(LAST_ACTIVE_KEY, Date.now().toString());
    localStorage.removeItem(LEGACY_LOGIN_KEY);
  },

  mapSessionToUser(session: Session | null): UserProfile | null {
    if (!session || !session.user) return null;
    const metadata = session.user.user_metadata || {};
    return {
      uid: session.user.id,
      displayName: metadata.full_name || session.user.email || 'User',
      email: session.user.email || null,
      photoURL: metadata.avatar_url || null,
      isAnonymous: session.user.is_anonymous || false,
    };
  },

  async getCurrentUser(): Promise<UserProfile | null> {
    console.log('authService: Getting current user...');

    // safe-session-policy: Get session directly to inspect details
    const { data: { session }, error } = await supabase.auth.getSession();

    if (error) {
      console.error('authService: Error getting session:', error);
      return null;
    }

    if (!session) return null;

    // safe-session-policy: 1. Check if Supabase thinks it's expired (though getSession usually handles refresh)
    if (session.expires_at && session.expires_at * 1000 < Date.now()) {
      console.warn('authService: Session expired according to expires_at. Signing out.');
      await this.signOut();
      return null;
    }

    // safe-session-policy: 2. Inactivity limit. Signed-in devices stay signed in while they are
    // used; a device that hasn't opened AWY for INACTIVITY_LIMIT is signed out. (This replaced a
    // hard 72-hour limit from first sign-in, which logged phones out every few days.)
    const lastActive = Number(localStorage.getItem(LAST_ACTIVE_KEY) || localStorage.getItem(LEGACY_LOGIN_KEY) || 0);
    if (lastActive && Date.now() - lastActive > INACTIVITY_LIMIT_MS) {
      console.warn('authService: Device inactive for too long. Enforcing fresh login.');
      localStorage.setItem('auth_session_expired', 'true');
      await this.signOut();
      return null;
    }
    this.markActive();

    return this.mapSessionToUser(session);
  },

  async signInGoogle(): Promise<UserProfile> {
    this.markActive();

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
    });
    if (error) throw error;
    // Note: OAuth sign in redirects...
    return {
      uid: 'pending',
      displayName: 'Signing in...',
      email: null,
      photoURL: null,
      isAnonymous: false
    };
  },

  async signInWithEmail(email: string, pass: string): Promise<UserProfile> {
    console.log('Attempting sign in with:', email);

    this.markActive();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: pass
    });

    if (error) {
      if (error.name === 'AuthRetryableFetchError' || error.message.includes('Load failed') || error.message.includes('network')) {
        console.warn('Supabase auth network error (retrying possible):', error.message);
      } else {
        console.error('Supabase auth error:', error);
      }
      throw error;
    }

    if (!data.user) {
      console.error('No user returned from Supabase');
      throw new Error('No user returned');
    }

    const metadata = data.user.user_metadata || {};

    return {
      uid: data.user.id,
      displayName: metadata.full_name || data.user.email || 'User',
      email: data.user.email || null,
      photoURL: metadata.avatar_url || null,
      isAnonymous: false
    };
  },

  async signUpWithEmail(email: string, pass: string): Promise<UserProfile> {
    this.markActive();

    const { data, error } = await supabase.auth.signUp({
      email,
      password: pass
    });
    if (error) throw error;
    if (!data.user) throw new Error('Sign up failed');

    return {
      uid: data.user.id,
      displayName: 'New User',
      email: data.user.email || email,
      photoURL: null,
      isAnonymous: false
    };
  },

  async updateProfile(updates: { displayName?: string; password?: string }): Promise<void> {
    const { displayName, password } = updates;
    const attrs: any = {};
    if (displayName) attrs.data = { full_name: displayName };
    if (password) attrs.password = password;

    const { error } = await supabase.auth.updateUser(attrs);
    if (error) throw error;
  },

  async signOut(): Promise<void> {
    // safe-session-policy: Bulletproof logout
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        // Only log warning if it's not a "session missing" error which is expected during cleanup
        if (error.message && !error.message.includes('AuthSessionMissingError')) {
          console.warn('authService: Supabase signOut failed, forcing local cleanup.', error);
        }
      }
    } catch (error: any) {
      // Ignore errors specifically related to missing sessions as we want to clean up anyway
      if (error?.message && !error.message.includes('AuthSessionMissingError')) {
        console.error('authService: Error during sign out:', error);
      }
    } finally {
      // safe-session-policy: Always force wipe local storage keys
      console.log('authService: Performing local session cleanup');
      localStorage.removeItem(LAST_ACTIVE_KEY);
      localStorage.removeItem(LEGACY_LOGIN_KEY);

      // This account's local data (offline copies, Gift Ideas / Whiteboard copies, preferences and
      // tool inputs) shouldn't outlive the session on this device. Everything that matters is in Supabase.
      clearAllCaches();
      clearAppLocalData();
      clearSearchIndex();

      // Wipe all sb- keys
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith('sb-')) {
          localStorage.removeItem(key);
        }
      });
    }
  }
};
