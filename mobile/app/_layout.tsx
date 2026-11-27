import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Session } from '@supabase/supabase-js';
import { Stack, useRouter, useSegments } from 'expo-router';
import { supabase } from '../lib/supabase';
import { SKY_THEME } from '../constants/skyTheme';
// (untuk `mobile/app/_layout.tsx`, gunakan `'../constants/skyTheme'`)

type AppRole = 'owner' | 'tenant' | 'admin' | null;



export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();

  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole>(null);
  const [initializing, setInitializing] = useState(true);
  const [roleLoading, setRoleLoading] = useState(false);

  const fetchUserRole = useCallback(async (userId: string) => {
    setRoleLoading(true);
    const { data, error } = await supabase
      .from('users')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      setRole('tenant');
    } else {
      const rawRole = data?.role;
      if (rawRole === 'admin' || rawRole === 'owner' || rawRole === 'tenant') {
        setRole(rawRole);
      } else {
        setRole('tenant');
      }
    }
    setRoleLoading(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const currentSession = data.session ?? null;
      setSession(currentSession);
      if (currentSession?.user?.id) {
        fetchUserRole(currentSession.user.id);
      } else {
        setRole(null);
      }
      setInitializing(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
        if (nextSession?.user?.id) {
          fetchUserRole(nextSession.user.id);
        } else {
          setRole(null);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [fetchUserRole]);

  useEffect(() => {
    if (initializing || roleLoading) return;

    const firstSegment = segments[0];
    const inAuthGroup = firstSegment === '(auth)';
    const inOwnerGroup = firstSegment === '(owner)';
    const inTenantGroup = firstSegment === '(tenant)';
    const inSuperadminGroup = firstSegment === '(superadmin)';

    if (!session) {
      if (!inAuthGroup) {
        router.replace('/(auth)/login' as never);
      }
      return;
    }

    if (role === 'admin' && !inSuperadminGroup) {
      router.replace('/(superadmin)' as never);
    } else if (role === 'owner' && !inOwnerGroup) {
      router.replace('/(owner)' as never);
    } else if (role === 'tenant' && !inTenantGroup) {
      router.replace('/(tenant)' as never);
    } else if (!inSuperadminGroup && !inOwnerGroup && !inTenantGroup && !inAuthGroup) {
      const targetRoute =
        role === 'admin'
          ? '/(superadmin)'
          : role === 'owner'
            ? '/(owner)'
            : '/(tenant)';
      router.replace(targetRoute as never);
    }
  }, [session, role, initializing, roleLoading, segments, router]);

  if (initializing || (session && roleLoading && !role)) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={SKY_THEME.primary} />
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SKY_THEME.bgMid,
  },
});