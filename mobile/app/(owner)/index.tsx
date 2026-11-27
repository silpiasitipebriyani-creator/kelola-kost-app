import { useCallback, useEffect, useState } from 'react';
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
import { supabase } from '../../lib/supabase';
import { SKY_THEME } from '../../constants/skyTheme';
// (untuk `mobile/app/_layout.tsx`, gunakan `'../constants/skyTheme'`)

type KostItem = {
  id: string;
  owner_id: string;
  name: string;
  address: string;
  description: string | null;
};

type RoomItem = {
  id: string;
  kost_id: string;
  room_number: string;
  monthly_price: number;
  status: 'available' | 'occupied' | 'maintenance';
};

type LeaseRow = {
  id: string;
  room_id: string;
  tenant_id: string;
  start_date: string;
  agreed_price: number;
  status: 'pending' | 'active' | 'ended' | 'rejected';
  room: {
    room_number: string;
    kost_id: string;
    kost: {
      name: string;
    } | null;
  } | null;
  tenant: {
    email: string | null;
  } | null;
};

type PaymentRow = {
  id: string;
  lease_id: string;
  billing_month: string;
  amount: number;
  status: 'unpaid' | 'pending_verification' | 'paid';
  paid_at: string | null;
};



function getDefaultBillingMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

export default function OwnerDashboardScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [kostList, setKostList] = useState<KostItem[]>([]);
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Form tambah kost
  const [kostName, setKostName] = useState('');
  const [kostAddress, setKostAddress] = useState('');
  const [kostDescription, setKostDescription] = useState('');
  const [savingKost, setSavingKost] = useState(false);

  // Form tambah kamar
  const [selectedKostId, setSelectedKostId] = useState<string>('');
  const [roomNumber, setRoomNumber] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);

  // Aksi lease & tagihan
  const [processingLeaseId, setProcessingLeaseId] = useState<string | null>(null);
  const [billingMonthByLease, setBillingMonthByLease] = useState<Record<string, string>>({});
  const [billingAmountByLease, setBillingAmountByLease] = useState<Record<string, string>>({});
  const [creatingBillLeaseId, setCreatingBillLeaseId] = useState<string | null>(null);
  const [updatingPaymentId, setUpdatingPaymentId] = useState<string | null>(null);

  const loadOwnerData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setUserId(user.id);
    setUserEmail(user.email ?? '');

    const { data: kostData, error: kostError } = await supabase
      .from('kost')
      .select('id, owner_id, name, address, description')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (kostError) {
      Alert.alert('Gagal Memuat Kost', kostError.message);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const listKost = (kostData ?? []) as KostItem[];
    setKostList(listKost);

    if (listKost.length > 0) {
      setSelectedKostId((prev) =>
        listKost.some((k) => k.id === prev) ? prev : listKost[0].id
      );

      const kostIds = listKost.map((k) => k.id);
      const { data: roomData, error: roomError } = await supabase
        .from('rooms')
        .select('id, kost_id, room_number, monthly_price, status')
        .in('kost_id', kostIds)
        .order('room_number', { ascending: true });

      if (roomError) {
        Alert.alert('Gagal Memuat Kamar', roomError.message);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const listRooms = (roomData ?? []) as RoomItem[];
      setRooms(listRooms);

      const roomIds = listRooms.map((r) => r.id);
      if (roomIds.length > 0) {
        const { data: leaseData, error: leaseError } = await supabase
          .from('leases')
          .select(
            'id, room_id, tenant_id, start_date, agreed_price, status, room:rooms(room_number, kost_id, kost:kost(name)), tenant:users(email)'
          )
          .in('room_id', roomIds)
          .order('created_at', { ascending: false });

        if (leaseError) {
          Alert.alert('Gagal Memuat Pengajuan Sewa', leaseError.message);
        } else {
          const listLeases = (leaseData ?? []) as unknown as LeaseRow[];
          setLeases(listLeases);

          const defaultMonth = getDefaultBillingMonth();
          setBillingMonthByLease((prev) => {
            const next = { ...prev };
            for (const l of listLeases) {
              if (!next[l.id]) next[l.id] = defaultMonth;
            }
            return next;
          });
          setBillingAmountByLease((prev) => {
            const next = { ...prev };
            for (const l of listLeases) {
              if (!next[l.id]) next[l.id] = String(l.agreed_price);
            }
            return next;
          });

          const leaseIds = listLeases.map((l) => l.id);
          if (leaseIds.length > 0) {
            const { data: paymentData, error: paymentError } = await supabase
              .from('payments')
              .select('id, lease_id, billing_month, amount, status, paid_at')
              .in('lease_id', leaseIds)
              .order('billing_month', { ascending: false });

            if (paymentError) {
              Alert.alert('Gagal Memuat Tagihan', paymentError.message);
            } else {
              setPayments((paymentData ?? []) as PaymentRow[]);
            }
          } else {
            setPayments([]);
          }
        }
      } else {
        setLeases([]);
        setPayments([]);
      }
    } else {
      setSelectedKostId('');
      setRooms([]);
      setLeases([]);
      setPayments([]);
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadOwnerData();
  }, [loadOwnerData]);

  const handleAddKost = async () => {
    if (!userId) return;
    const cleanName = kostName.trim();
    const cleanAddress = kostAddress.trim();

    if (!cleanName || !cleanAddress) {
      Alert.alert('Validasi', 'Nama kost dan alamat wajib diisi.');
      return;
    }

    setSavingKost(true);
    const { error } = await supabase.from('kost').insert({
      owner_id: userId,
      name: cleanName,
      address: cleanAddress,
      description: kostDescription.trim() || null,
    });
    setSavingKost(false);

    if (error) {
      Alert.alert('Gagal Menambah Kost', error.message);
      return;
    }

    setKostName('');
    setKostAddress('');
    setKostDescription('');
    Alert.alert('Berhasil', 'Kost baru berhasil ditambahkan.');
    await loadOwnerData();
  };

  const handleAddRoom = async () => {
    const cleanNumber = roomNumber.trim();
    const parsedPrice = Number(monthlyPrice.replace(/[^\d]/g, ''));

    if (!selectedKostId) {
      Alert.alert('Validasi', 'Pilih kost terlebih dahulu.');
      return;
    }
    if (!cleanNumber) {
      Alert.alert('Validasi', 'Nomor atau nama kamar wajib diisi.');
      return;
    }
    if (!parsedPrice || parsedPrice <= 0) {
      Alert.alert('Validasi', 'Harga sewa bulanan harus lebih dari 0.');
      return;
    }

    setSavingRoom(true);
    const { error } = await supabase.from('rooms').insert({
      kost_id: selectedKostId,
      room_number: cleanNumber,
      monthly_price: parsedPrice,
      status: 'available',
    });
    setSavingRoom(false);

    if (error) {
      Alert.alert('Gagal Menambah Kamar', error.message);
      return;
    }

    setRoomNumber('');
    setMonthlyPrice('');
    Alert.alert('Berhasil', 'Kamar baru berhasil ditambahkan.');
    await loadOwnerData();
  };

  const handleUpdateLeaseStatus = async (
    leaseId: string,
    nextStatus: 'active' | 'rejected'
  ) => {
    setProcessingLeaseId(leaseId);
    const { error } = await supabase
      .from('leases')
      .update({ status: nextStatus })
      .eq('id', leaseId);
    setProcessingLeaseId(null);

    if (error) {
      Alert.alert('Gagal Memperbarui Sewa', error.message);
      return;
    }

    Alert.alert(
      'Berhasil',
      nextStatus === 'active'
        ? 'Pengajuan disetujui. Sewa aktif & status kamar diperbarui otomatis.'
        : 'Pengajuan sewa ditolak.'
    );
    await loadOwnerData();
  };

  const handleCreateBilling = async (lease: LeaseRow) => {
    const monthStr = (billingMonthByLease[lease.id] ?? getDefaultBillingMonth()).trim();
    const rawAmount = billingAmountByLease[lease.id] ?? String(lease.agreed_price);
    const parsedAmount = Number(rawAmount.replace(/[^\d]/g, ''));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(monthStr)) {
      Alert.alert('Validasi', 'Format tanggal tagihan harus YYYY-MM-DD (contoh: 2026-12-01).');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      Alert.alert('Validasi', 'Nominal tagihan harus lebih dari 0.');
      return;
    }

    setCreatingBillLeaseId(lease.id);
    const { error } = await supabase.from('payments').insert({
      lease_id: lease.id,
      billing_month: monthStr,
      amount: parsedAmount,
      status: 'unpaid',
    });
    setCreatingBillLeaseId(null);

    if (error) {
      Alert.alert('Gagal Membuat Tagihan', error.message);
      return;
    }

    Alert.alert('Berhasil', 'Tagihan bulanan berhasil diterbitkan.');
    await loadOwnerData();
  };

  const handleMarkPaymentPaid = async (paymentId: string) => {
    setUpdatingPaymentId(paymentId);
    const { error } = await supabase
      .from('payments')
      .update({
        status: 'paid',
        paid_at: new Date().toISOString(),
      })
      .eq('id', paymentId);
    setUpdatingPaymentId(null);

    if (error) {
      Alert.alert('Gagal Memperbarui Pembayaran', error.message);
      return;
    }

    Alert.alert('Berhasil', 'Tagihan ditandai sudah lunas.');
    await loadOwnerData();
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      Alert.alert('Gagal Logout', error.message);
      return;
    }
    router.replace('/(auth)/login' as never);
  };

  const availableCount = rooms.filter((r) => r.status === 'available').length;
  const occupiedCount = rooms.filter((r) => r.status === 'occupied').length;
  const pendingLeases = leases.filter((l) => l.status === 'pending');
  const activeLeases = leases.filter((l) => l.status === 'active');

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={SKY_THEME.primary} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={SKY_THEME.primary}
            onRefresh={() => {
              setRefreshing(true);
              loadOwnerData();
            }}
          />
        }
      >
        {/* Header Nuansa Biru Langit Lembut */}
        <View style={styles.heroHeader}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTag}>KELOLA KOST • OWNER</Text>
              <Text style={styles.title}>Dashboard Owner</Text>
              <Text style={styles.subtitle}>{userEmail}</Text>
            </View>
            <View style={styles.logoutWrapper}>
              <Pressable style={styles.logoutPill} onPress={handleLogout}>
                <Text style={styles.logoutText}>Logout</Text>
              </Pressable>
              {pendingLeases.length > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{pendingLeases.length}</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Overview Metrik */}
        <Text style={styles.groupHeading}>Overview</Text>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: '#E0F2FE' }]}>
              <Text style={[styles.statIconText, { color: '#0284C7' }]}>K</Text>
            </View>
            <Text style={styles.statNumber}>{kostList.length}</Text>
            <Text style={styles.statLabel}>Kost</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: '#DCFCE7' }]}>
              <Text style={[styles.statIconText, { color: '#15803D' }]}>A</Text>
            </View>
            <Text style={styles.statNumber}>{availableCount}</Text>
            <Text style={styles.statLabel}>Tersedia</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: '#E0E7FF' }]}>
              <Text style={[styles.statIconText, { color: '#4338CA' }]}>T</Text>
            </View>
            <Text style={styles.statNumber}>{occupiedCount}</Text>
            <Text style={styles.statLabel}>Terisi</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: '#FEF3C7' }]}>
              <Text style={[styles.statIconText, { color: '#B45309' }]}>P</Text>
            </View>
            <Text style={styles.statNumber}>{pendingLeases.length}</Text>
            <Text style={styles.statLabel}>Pengajuan</Text>
          </View>
        </View>

        {/* Persetujuan Sewa Masuk */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.sectionTitle}>Persetujuan Sewa</Text>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{pendingLeases.length}</Text>
            </View>
          </View>

          {pendingLeases.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada pengajuan sewa baru.</Text>
          ) : (
            pendingLeases.map((lease) => {
              const busy = processingLeaseId === lease.id;
              return (
                <View key={lease.id} style={styles.leaseBox}>
                  <Text style={styles.kostName}>
                    {lease.tenant?.email ?? lease.tenant_id}
                  </Text>
                  <Text style={styles.metaText}>
                    {lease.room?.kost?.name ?? 'Kost'} • Kamar{' '}
                    {lease.room?.room_number ?? '-'}
                  </Text>
                  <Text style={styles.priceHighlight}>
                    Mulai {lease.start_date} • Rp{' '}
                    {lease.agreed_price.toLocaleString('id-ID')}/bln
                  </Text>
                  <View style={styles.actionRow}>
                    <Pressable
                      style={[styles.approvePill, busy && styles.btnDisabled]}
                      onPress={() => handleUpdateLeaseStatus(lease.id, 'active')}
                      disabled={busy}
                    >
                      <Text style={styles.approvePillText}>
                        {busy ? 'Memproses...' : 'Setujui'}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.rejectPill, busy && styles.btnDisabled]}
                      onPress={() => handleUpdateLeaseStatus(lease.id, 'rejected')}
                      disabled={busy}
                    >
                      <Text style={styles.rejectPillText}>Tolak</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* Sewa Aktif & Tagihan Bulanan */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Sewa Aktif & Tagihan Bulanan</Text>
          {activeLeases.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada penyewa aktif.</Text>
          ) : (
            activeLeases.map((lease) => {
              const leasePayments = payments.filter((p) => p.lease_id === lease.id);
              const creatingBill = creatingBillLeaseId === lease.id;
              return (
                <View key={lease.id} style={styles.leaseBox}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.kostName}>
                      {lease.room?.kost?.name ?? 'Kost'} • Kamar{' '}
                      {lease.room?.room_number ?? '-'}
                    </Text>
                    <View style={styles.statusPillGreen}>
                      <Text style={styles.statusPillGreenText}>Aktif</Text>
                    </View>
                  </View>
                  <Text style={styles.metaText}>
                    Penyewa: {lease.tenant?.email ?? lease.tenant_id}
                  </Text>

                  <Text style={styles.fieldLabel}>Terbitkan Tagihan Baru</Text>
                  <TextInput
                    style={styles.smallInput}
                    placeholder="Bulan Tagihan (YYYY-MM-DD)"
                    placeholderTextColor={SKY_THEME.textMuted}
                    value={billingMonthByLease[lease.id] ?? getDefaultBillingMonth()}
                    onChangeText={(val) =>
                      setBillingMonthByLease((prev) => ({ ...prev, [lease.id]: val }))
                    }
                  />
                  <TextInput
                    style={styles.smallInput}
                    placeholder="Nominal (Rp)"
                    placeholderTextColor={SKY_THEME.textMuted}
                    keyboardType="number-pad"
                    value={billingAmountByLease[lease.id] ?? String(lease.agreed_price)}
                    onChangeText={(val) =>
                      setBillingAmountByLease((prev) => ({ ...prev, [lease.id]: val }))
                    }
                  />
                  <Pressable
                    style={[styles.primaryPillBtn, creatingBill && styles.btnDisabled]}
                    onPress={() => handleCreateBilling(lease)}
                    disabled={creatingBill}
                  >
                    <Text style={styles.primaryPillBtnText}>
                      {creatingBill ? 'Menerbitkan...' : 'Terbitkan Tagihan'}
                    </Text>
                  </Pressable>

                  {leasePayments.length > 0 && (
                    <View style={styles.billList}>
                      {leasePayments.map((pay) => {
                        const updatingPay = updatingPaymentId === pay.id;
                        const isPaid = pay.status === 'paid';
                        return (
                          <View key={pay.id} style={styles.billRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.roomTitle}>
                                {pay.billing_month} • Rp{' '}
                                {pay.amount.toLocaleString('id-ID')}
                              </Text>
                              <Text
                                style={[
                                  styles.payStatusText,
                                  isPaid ? styles.textPaid : styles.textUnpaid,
                                ]}
                              >
                                {isPaid ? 'Lunas' : pay.status}
                              </Text>
                            </View>
                            {!isPaid && (
                              <Pressable
                                style={[
                                  styles.paidPillBtn,
                                  updatingPay && styles.btnDisabled,
                                ]}
                                onPress={() => handleMarkPaymentPaid(pay.id)}
                                disabled={updatingPay}
                              >
                                <Text style={styles.paidPillBtnText}>
                                  {updatingPay ? '...' : 'Tandai Lunas'}
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>

        {/* Form Tambah Kost Baru */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Tambah Kost Baru</Text>
          <TextInput
            style={styles.input}
            placeholder="Nama Kost (misal: Kost Melati)"
            placeholderTextColor={SKY_THEME.textMuted}
            value={kostName}
            onChangeText={setKostName}
          />
          <TextInput
            style={styles.input}
            placeholder="Alamat Lengkap"
            placeholderTextColor={SKY_THEME.textMuted}
            value={kostAddress}
            onChangeText={setKostAddress}
          />
          <TextInput
            style={styles.input}
            placeholder="Deskripsi / Fasilitas (opsional)"
            placeholderTextColor={SKY_THEME.textMuted}
            value={kostDescription}
            onChangeText={setKostDescription}
          />
          <Pressable
            style={[styles.primaryPillBtn, savingKost && styles.btnDisabled]}
            onPress={handleAddKost}
            disabled={savingKost}
          >
            <Text style={styles.primaryPillBtnText}>
              {savingKost ? 'Menyimpan...' : 'Simpan Kost'}
            </Text>
          </Pressable>
        </View>

        {/* Form Tambah Kamar */}
        {kostList.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Tambah Kamar</Text>
            <Text style={styles.fieldLabel}>Pilih Kost</Text>
            <View style={styles.chipRow}>
              {kostList.map((k) => {
                const active = k.id === selectedKostId;
                return (
                  <Pressable
                    key={k.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedKostId(k.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {k.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Nomor Kamar (misal: A01)"
              placeholderTextColor={SKY_THEME.textMuted}
              value={roomNumber}
              onChangeText={setRoomNumber}
            />
            <TextInput
              style={styles.input}
              placeholder="Harga per Bulan (misal: 1200000)"
              placeholderTextColor={SKY_THEME.textMuted}
              keyboardType="number-pad"
              value={monthlyPrice}
              onChangeText={setMonthlyPrice}
            />
            <Pressable
              style={[styles.primaryPillBtn, savingRoom && styles.btnDisabled]}
              onPress={handleAddRoom}
              disabled={savingRoom}
            >
              <Text style={styles.primaryPillBtnText}>
                {savingRoom ? 'Menyimpan...' : 'Simpan Kamar'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Daftar Kost & Kamar */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Daftar Kost & Kamar</Text>
          {kostList.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada kost yang terdaftar.</Text>
          ) : (
            kostList.map((k) => {
              const kostRooms = rooms.filter((r) => r.kost_id === k.id);
              return (
                <View key={k.id} style={styles.kostBox}>
                  <Text style={styles.kostName}>{k.name}</Text>
                  <Text style={styles.kostAddress}>{k.address}</Text>
                  <Text style={styles.roomCountText}>
                    Total Kamar: {kostRooms.length}
                  </Text>
                  {kostRooms.map((r) => (
                    <View key={r.id} style={styles.roomRow}>
                      <Text style={styles.roomTitle}>
                        Kamar {r.room_number} • Rp{' '}
                        {r.monthly_price.toLocaleString('id-ID')}/bln
                      </Text>
                      <View
                        style={[
                          styles.roomStatusPill,
                          r.status === 'available'
                            ? styles.statusPillGreen
                            : styles.statusPillAmber,
                        ]}
                      >
                        <Text
                          style={[
                            styles.roomStatusText,
                            r.status === 'available'
                              ? styles.statusPillGreenText
                              : styles.statusPillAmberText,
                          ]}
                        >
                          {r.status}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Tombol Tambah Cepat Mengambang (+) */}
      <Pressable
        style={styles.fab}
        onPress={() =>
          Alert.alert(
            'Tambah Data Kost',
            'Gunakan form "Tambah Kost Baru" atau "Tambah Kamar" pada halaman ini untuk menambahkan data ke database.'
          )
        }
      >
        <Text style={styles.fabText}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SKY_THEME.bgMid,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SKY_THEME.bgMid,
  },
  container: {
    padding: 18,
    paddingTop: 52,
    gap: 14,
    paddingBottom: 96,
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
  logoutWrapper: {
    position: 'relative',
  },
  logoutPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: SKY_THEME.surface,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  logoutText: {
    fontWeight: '700',
    fontSize: 13,
    color: SKY_THEME.textMain,
  },
  notifBadge: {
    position: 'absolute',
    top: -6,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 999,
    backgroundColor: SKY_THEME.badgeRed,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  groupHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY_THEME.textMain,
    marginTop: 2,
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
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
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
    gap: 10,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  fieldLabel: {
    fontSize: 13,
    color: SKY_THEME.textMain,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
  },
  priceHighlight: {
    fontSize: 13,
    fontWeight: '700',
    color: SKY_THEME.primary,
  },
  input: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 14,
    padding: 12,
    fontSize: 14,
    color: SKY_THEME.textMain,
  },
  smallInput: {
    backgroundColor: SKY_THEME.surface,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 12,
    padding: 10,
    fontSize: 13,
    color: SKY_THEME.textMain,
  },
  primaryPillBtn: {
    backgroundColor: SKY_THEME.primary,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 999,
    alignItems: 'center',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryPillBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  approvePill: {
    flex: 1,
    backgroundColor: SKY_THEME.primary,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
  },
  approvePillText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  rejectPill: {
    flex: 1,
    backgroundColor: SKY_THEME.surface,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
  },
  rejectPillText: {
    color: SKY_THEME.dangerText,
    fontWeight: '700',
    fontSize: 13,
  },
  leaseBox: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  statusPillGreen: {
    backgroundColor: SKY_THEME.successBg,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPillGreenText: {
    fontSize: 11,
    fontWeight: '700',
    color: SKY_THEME.successText,
  },
  statusPillAmber: {
    backgroundColor: SKY_THEME.warningBg,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPillAmberText: {
    fontSize: 11,
    fontWeight: '700',
    color: SKY_THEME.warningText,
  },
  billList: {
    marginTop: 6,
    gap: 8,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 10,
    borderRadius: 14,
    backgroundColor: SKY_THEME.surface,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
  },
  payStatusText: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
    marginTop: 2,
  },
  textPaid: {
    color: SKY_THEME.successText,
  },
  textUnpaid: {
    color: SKY_THEME.warningText,
  },
  paidPillBtn: {
    backgroundColor: SKY_THEME.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  paidPillBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
    fontSize: 13,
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
  kostBox: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: SKY_THEME.border,
    gap: 6,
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
  roomCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: SKY_THEME.primary,
    marginTop: 2,
  },
  roomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: SKY_THEME.surfaceTint,
    borderRadius: 12,
  },
  roomTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: SKY_THEME.textMain,
  },
  roomStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roomStatusText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 999,
    backgroundColor: SKY_THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: SKY_THEME.primary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  fabText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '500',
    lineHeight: 32,
  },
});