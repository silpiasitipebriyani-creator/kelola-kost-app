import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Slot, useRouter, useSegments } from 'expo-router';
import { supabase } from '../lib/supabase';

type UserProfile = {
  role: 'owner' | 'tenant' | null;
  status: string | null;
};

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();

  const [sessionChecked, setSessionChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const loadProfile = async (userId: string) => {
    setLoadingProfile(true);
    try {
      const { data, error } = await supabase
        .from('users')
        .select('role, status')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.warn('Gagal mengambil profil user:', error.message);
        setProfile(null);
      } else {
        setProfile((data as UserProfile) ?? null);
      }
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!mounted) return;

      const authed = Boolean(session);
      setIsAuthenticated(authed);

      if (session?.user) {
        await loadProfile(session.user.id);
      } else {
        setProfile(null);
      }

      if (mounted) {
        setSessionChecked(true);
      }
    };

    initAuth();

    const { data: subscription } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;

      const authed = Boolean(session);
      setIsAuthenticated(authed);

      if (session?.user) {
        await loadProfile(session.user.id);
      } else {
        setProfile(null);
      }

      if (mounted) {
        setSessionChecked(true);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!sessionChecked || loadingProfile) return;

    const currentGroup = segments[0];

    // 1. Belum login -> hanya boleh di index ('') atau grup '(auth)'
    if (!isAuthenticated) {
      if (currentGroup !== undefined && currentGroup !== '(auth)') {
        router.replace('/' as never);
      }
      return;
    }

    // 2. Sudah login tapi role belum terisi -> arahkan ke login
    if (!profile?.role) {
      if (currentGroup !== '(auth)') {
        router.replace('/(auth)/login' as never);
      }
      return;
    }

    // 3. Role OWNER
    if (profile.role === 'owner') {
      if (currentGroup !== '(owner)') {
        router.replace('/(owner)' as never);
      }
      return;
    }

    // 4. Role TENANT
    if (profile.role === 'tenant') {
      if (currentGroup !== '(tenant)') {
        router.replace('/(tenant)' as never);
      }
    }
  }, [sessionChecked, loadingProfile, isAuthenticated, profile, segments, router]);

  if (!sessionChecked || loadingProfile) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Slot />;
}