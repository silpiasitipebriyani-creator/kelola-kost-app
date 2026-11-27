import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SKY_THEME } from '../../constants/skyTheme';
import { supabase } from '../../lib/supabase';

type UserRole = 'owner' | 'tenant' | 'admin';

type UserRow = {
  id: string;
  email: string | null;
  role: UserRole;
  created_at?: string;
};

type KostOverviewRow = {
  id: string;
  owner_id: string;
  name: string;
  address: string;
};

type RoomOverviewRow = {
  id: string;
  kost_id: string;
  room_number: string;
  monthly_price: number;
  status: 'available' | 'occupied' | 'maintenance';
};

type LeaseOverviewRow = {
  id: string;
  status: 'pending' | 'active' | 'ended' | 'rejected';
};

const ROLES: UserRole[] = ['tenant', 'owner', 'admin'];

export default function SuperadminDashboardScreen() {
  const router = useRouter();
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [kostList, setKostList] = useState<KostOverviewRow[]>([]);
  const [rooms, setRooms] = useState<RoomOverviewRow[]>([]);
  const [leases, setLeases] = useState<LeaseOverviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchUser, setSearchUser] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const loadSuperadminData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setAdminEmail(user.email ?? '');

    const [usersRes, kostRes, roomsRes, leasesRes] = await Promise.all([
      supabase
        .from('users')
        .select('id, email, role, created_at')
        .order('email', { ascending: true }),
      supabase
        .from('kost')
        .select('id, owner_id, name, address')
        .order('name', { ascending: true }),
      supabase.from('rooms').select('id, kost_id, room_number, monthly_price, status'),
      supabase.from('leases').select('id, status'),
    ]);

    if (usersRes.error) {
      Alert.alert('Gagal Memuat Pengguna', usersRes.error.message);
    } else {
      setUsers((usersRes.data ?? []) as UserRow[]);
    }

    if (kostRes.error) {
      Alert.alert('Gagal Memuat Kost', kostRes.error.message);
    } else {
      setKostList((kostRes.data ?? []) as KostOverviewRow[]);
    }

    if (!roomsRes.error) {
      setRooms((roomsRes.data ?? []) as RoomOverviewRow[]);
    }

    if (!leasesRes.error) {
      setLeases((leasesRes.data ?? []) as LeaseOverviewRow[]);
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadSuperadminData();
  }, [loadSuperadminData]);

  const filteredUsers = useMemo(() => {
    const q = searchUser.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      const matchesQuery =
        !q ||
        (u.email ?? '').toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [users, searchUser, roleFilter]);

  const handleChangeRole = async (targetUser: UserRow, nextRole: UserRole) => {
    if (targetUser.role === nextRole) return;

    setUpdatingUserId(targetUser.id);
    const { error } = await supabase
      .from('users')
      .update({ role: nextRole })
      .eq('id', targetUser.id);
    setUpdatingUserId(null);

    if (error) {
      Alert.alert('Gagal Mengubah Peran', error.message);
      return;
    }

    Alert.alert(
      'Peran Diperbarui',
      `Peran ${targetUser.email ?? targetUser.id} diubah menjadi ${nextRole}.`
    );
    await loadSuperadminData();
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      Alert.alert('Gagal Logout', error.message);
      return;
    }
    router.replace('/(auth)/login' as never);
  };

  const activeLeaseCount = leases.filter((l) => l.status === 'active').length;

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={SKY_THEME.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={SKY_THEME.primary}
          onRefresh={() => {
            setRefreshing(true);
            loadSuperadminData();
          }}
        />
      }
    >
      {/* Header Nuansa Biru Langit Lembut */}
      <View style={styles.heroHeader}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTag}>KELOLA KOST • ADMIN</Text>
            <Text style={styles.title}>Panel Admin</Text>
            <Text style={styles.subtitle}>{adminEmail}</Text>
          </View>
          <Pressable style={styles.logoutPill} onPress={handleLogout}>
            <Text style={styles.logoutText}>Logout</Text>
          </Pressable>
        </View>
      </View>

      {/* Ringkasan Sistem */}
      <Text style={styles.groupHeading}>Ringkasan Sistem</Text>
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#E0E7FF' }]}>
            <Text style={[styles.statIconText, { color: '#4338CA' }]}>U</Text>
          </View>
          <Text style={styles.statNumber}>{users.length}</Text>
          <Text style={styles.statLabel}>Pengguna</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#E0F2FE' }]}>
            <Text style={[styles.statIconText, { color: '#0284C7' }]}>K</Text>
          </View>
          <Text style={styles.statNumber}>{kostList.length}</Text>
          <Text style={styles.statLabel}>Kost</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.statIconText, { color: '#15803D' }]}>R</Text>
          </View>
          <Text style={styles.statNumber}>{rooms.length}</Text>
          <Text style={styles.statLabel}>Kamar</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#FEF3C7' }]}>
            <Text style={[styles.statIconText, { color: '#B45309' }]}>S</Text>
          </View>
          <Text style={styles.statNumber}>{activeLeaseCount}</Text>
          <Text style={styles.statLabel}>Sewa Aktif</Text>
        </View>
      </View>

      {/* Manajemen Pengguna & Peran */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Manajemen Pengguna</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{filteredUsers.length} Akun</Text>
          </View>
        </View>

        <TextInput
          style={styles.searchInput}
          placeholder="Cari email atau ID pengguna..."
          placeholderTextColor={SKY_THEME.textMuted}
          value={searchUser}
          onChangeText={setSearchUser}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {(
            [
              { key: 'all', label: 'Semua Peran' },
              { key: 'tenant', label: 'Tenant' },
              { key: 'owner', label: 'Owner' },
              { key: 'admin', label: 'Admin' },
            ] as { key: 'all' | UserRole; label: string }[]
          ).map((item) => {
            const active = roleFilter === item.key;
            return (
              <Pressable
                key={item.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setRoleFilter(item.key)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filteredUsers.length === 0 ? (
          <Text style={styles.emptyText}>Tidak ada pengguna yang sesuai.</Text>
        ) : (
          filteredUsers.map((u) => {
            const busy = updatingUserId === u.id;
            return (
              <View key={u.id} style={styles.userBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.userEmail} numberOfLines={1}>
                    {u.email ?? u.id}
                  </Text>
                  <View
                    style={[
                      styles.roleBadge,
                      u.role === 'admin'
                        ? styles.roleAdmin
                        : u.role === 'owner'
                          ? styles.roleOwner
                          : styles.roleTenant,
                    ]}
                  >
                    <Text
                      style={[
                        styles.roleBadgeText,
                        u.role === 'admin'
                          ? styles.roleAdminText
                          : u.role === 'owner'
                            ? styles.roleOwnerText
                            : styles.roleTenantText,
                      ]}
                    >
                      {u.role}
                    </Text>
                  </View>
                </View>

                <View style={styles.roleSwitchRow}>
                  {ROLES.map((r) => {
                    const isCurrent = u.role === r;
                    return (
                      <Pressable
                        key={r}
                        style={[
                          styles.roleOptionPill,
                          isCurrent && styles.roleOptionActive,
                          busy && styles.btnDisabled,
                        ]}
                        disabled={busy || isCurrent}
                        onPress={() => handleChangeRole(u, r)}
                      >
                        <Text
                          style={[
                            styles.roleOptionText,
                            isCurrent && styles.roleOptionTextActive,
                          ]}
                        >
                          {r}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Daftar Seluruh Kost */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Daftar Seluruh Kost</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{kostList.length}</Text>
          </View>
        </View>
        {kostList.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada kost terdaftar.</Text>
        ) : (
          kostList.map((k) => {
            const kostRoomCount = rooms.filter((r) => r.kost_id === k.id).length;
            return (
              <View key={k.id} style={styles.kostItem}>
                <Text style={styles.kostName}>{k.name}</Text>
                <Text style={styles.kostAddress}>{k.address}</Text>
                <Text style={styles.kostMeta}>Total Kamar: {kostRoomCount}</Text>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SKY_THEME.bgMid,
  },
  container: {
    flexGrow: 1,
    backgroundColor: SKY_THEME.bgMid,
    padding: 18,
    paddingTop: 52,
    gap: 14,
    paddingBottom: 48,
  },
  heroHeader: {
    backgroundColor: SKY_THEME.bgTop,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandTag: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: SKY_THEME.primary,
    marginBottom: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: SKY_THEME.textMain,
  },
  subtitle: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
    marginTop: 2,
  },
  logoutPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: SKY_THEME.surface,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
  },
  logoutText: {
    fontWeight: '700',
    fontSize: 13,
    color: SKY_THEME.textMain,
  },
  groupHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY_THEME.textMain,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: SKY_THEME.surface,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    alignItems: 'center',
  },
  statIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  statIconText: {
    fontSize: 13,
    fontWeight: '800',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '800',
    color: SKY_THEME.textMain,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: SKY_THEME.textMuted,
    marginTop: 2,
  },
  card: {
    backgroundColor: SKY_THEME.surface,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY_THEME.textMain,
  },
  countPill: {
    backgroundColor: SKY_THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  countPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: SKY_THEME.primary,
  },
  searchInput: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: SKY_THEME.textMain,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
  },
  chipActive: {
    backgroundColor: SKY_THEME.primary,
    borderColor: SKY_THEME.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: SKY_THEME.textMain,
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 14,
    color: SKY_THEME.textMuted,
  },
  userBox: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 8,
  },
  userEmail: {
    fontSize: 14,
    fontWeight: '700',
    color: SKY_THEME.textMain,
    flex: 1,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  roleAdmin: {
    backgroundColor: SKY_THEME.purpleBg,
  },
  roleAdminText: {
    color: SKY_THEME.purpleText,
  },
  roleOwner: {
    backgroundColor: SKY_THEME.primarySoft,
  },
  roleOwnerText: {
    color: SKY_THEME.primary,
  },
  roleTenant: {
    backgroundColor: SKY_THEME.successBg,
  },
  roleTenantText: {
    color: SKY_THEME.successText,
  },
  roleSwitchRow: {
    flexDirection: 'row',
    gap: 6,
  },
  roleOptionPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: SKY_THEME.surface,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
  },
  roleOptionActive: {
    backgroundColor: SKY_THEME.primary,
    borderColor: SKY_THEME.primary,
  },
  roleOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: SKY_THEME.textMain,
    textTransform: 'capitalize',
  },
  roleOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  kostItem: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: SKY_THEME.border,
    gap: 3,
  },
  kostName: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY_THEME.textMain,
  },
  kostAddress: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
  },
  kostMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: SKY_THEME.primary,
    marginTop: 2,
  },
});