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
import { SKY_THEME } from '../../constants/skyTheme';
import { supabase } from '../../lib/supabase';

type KostItem = {
  id: string;
  name: string;
  address: string;
  description: string | null;
};

type RoomItem = {
  id: string;
  kost_id: string;
  room_number: string;
  monthly_price: number;
  image_url?: string | null;
  status: 'available' | 'occupied' | 'maintenance';
};

type LeaseItem = {
  id: string;
  room_id: string;
  tenant_id: string;
  start_date: string;
  agreed_price: number;
  status: 'pending' | 'active' | 'ended' | 'rejected';
  room: {
    room_number: string;
    kost: {
      name: string;
    } | null;
  } | null;
  tenant: {
    email: string | null;
  } | null;
};

type PaymentItem = {
  id: string;
  lease_id: string;
  billing_month: string;
  amount: number;
  proof_url?: string | null;
  status: 'unpaid' | 'pending_verification' | 'paid';
  lease: {
    room: {
      room_number: string;
    } | null;
    tenant: {
      email: string | null;
    } | null;
  } | null;
};

type OwnerComplaintItem = {
  id: string;
  title: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  owner_note: string | null;
  kost: {
    name: string;
  } | null;
  tenant: {
    email: string | null;
  } | null;
};

export default function OwnerDashboardScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [kostList, setKostList] = useState<KostItem[]>([]);
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [leases, setLeases] = useState<LeaseItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [complaints, setComplaints] = useState<OwnerComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Form Kost
  const [kostName, setKostName] = useState('');
  const [kostAddress, setKostAddress] = useState('');
  const [kostDesc, setKostDesc] = useState('');
  const [savingKost, setSavingKost] = useState(false);

  // Form Kamar
  const [selectedKostId, setSelectedKostId] = useState<string | null>(null);
  const [roomNumber, setRoomNumber] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('');
  const [roomImageUrl, setRoomImageUrl] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);

  // Form Tagihan
  const [selectedLeaseId, setSelectedLeaseId] = useState<string | null>(null);
  const [billingMonth, setBillingMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );
  const [savingPayment, setSavingPayment] = useState(false);

  // Catatan penyelesaian keluhan
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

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
      .select('id, name, address, description')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (kostError) {
      Alert.alert('Gagal Memuat Kost', kostError.message);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const ownedKost = (kostData ?? []) as KostItem[];
    setKostList(ownedKost);

    if (ownedKost.length > 0 && !selectedKostId) {
      setSelectedKostId(ownedKost[0].id);
    }

    const kostIds = ownedKost.map((k) => k.id);

    if (kostIds.length === 0) {
      setRooms([]);
      setLeases([]);
      setPayments([]);
      setComplaints([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const [roomRes, complaintRes] = await Promise.all([
      supabase
        .from('rooms')
        .select('id, kost_id, room_number, monthly_price, image_url, status')
        .in('kost_id', kostIds)
        .order('room_number', { ascending: true }),
      supabase
        .from('complaints')
        .select(
          'id, title, description, status, owner_note, kost:kost(name), tenant:users(email)'
        )
        .in('kost_id', kostIds)
        .order('created_at', { ascending: false }),
    ]);

    const ownedRooms = (roomRes.data ?? []) as RoomItem[];
    setRooms(ownedRooms);

    if (!complaintRes.error) {
      setComplaints((complaintRes.data as unknown as OwnerComplaintItem[]) ?? []);
    }

    const roomIds = ownedRooms.map((r) => r.id);
    if (roomIds.length === 0) {
      setLeases([]);
      setPayments([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const { data: leaseData } = await supabase
      .from('leases')
      .select(
        'id, room_id, tenant_id, start_date, agreed_price, status, room:rooms(room_number, kost:kost(name)), tenant:users(email)'
      )
      .in('room_id', roomIds)
      .order('created_at', { ascending: false });

    const ownedLeases = (leaseData as unknown as LeaseItem[]) ?? [];
    setLeases(ownedLeases);

    const activeLeases = ownedLeases.filter((l) => l.status === 'active');
    if (activeLeases.length > 0 && !selectedLeaseId) {
      setSelectedLeaseId(activeLeases[0].id);
    }

    const leaseIds = ownedLeases.map((l) => l.id);
    if (leaseIds.length > 0) {
      const { data: paymentData } = await supabase
        .from('payments')
        .select(
          'id, lease_id, billing_month, amount, proof_url, status, lease:leases(room:rooms(room_number), tenant:users(email))'
        )
        .in('lease_id', leaseIds)
        .order('billing_month', { ascending: false });

      setPayments((paymentData as unknown as PaymentItem[]) ?? []);
    } else {
      setPayments([]);
    }

    setLoading(false);
    setRefreshing(false);
  }, [selectedKostId, selectedLeaseId]);

  useEffect(() => {
    loadOwnerData();
  }, [loadOwnerData]);

  const handleCreateKost = async () => {
    if (!userId) return;
    if (!kostName.trim() || !kostAddress.trim()) {
      Alert.alert('Validasi', 'Nama kost dan alamat wajib diisi.');
      return;
    }

    setSavingKost(true);
    const { error } = await supabase.from('kost').insert({
      owner_id: userId,
      name: kostName.trim(),
      address: kostAddress.trim(),
      description: kostDesc.trim() || null,
    });
    setSavingKost(false);

    if (error) {
      Alert.alert('Gagal Menyimpan Kost', error.message);
      return;
    }

    setKostName('');
    setKostAddress('');
    setKostDesc('');
    await loadOwnerData();
  };

  const handleCreateRoom = async () => {
    if (!selectedKostId) {
      Alert.alert('Validasi', 'Pilih properti kost terlebih dahulu.');
      return;
    }
    const parsedPrice = Number(monthlyPrice.replace(/[^0-9]/g, ''));
    if (!roomNumber.trim() || !parsedPrice || parsedPrice <= 0) {
      Alert.alert('Validasi', 'Nomor kamar dan harga bulanan harus valid.');
      return;
    }

    setSavingRoom(true);
    const { error } = await supabase.from('rooms').insert({
      kost_id: selectedKostId,
      room_number: roomNumber.trim(),
      monthly_price: parsedPrice,
      image_url: roomImageUrl.trim() || null,
      status: 'available',
    });
    setSavingRoom(false);

    if (error) {
      Alert.alert('Gagal Menambah Kamar', error.message);
      return;
    }

    setRoomNumber('');
    setMonthlyPrice('');
    setRoomImageUrl('');
    await loadOwnerData();
  };

  const handleLeaseDecision = async (
    lease: LeaseItem,
    decision: 'active' | 'rejected'
  ) => {
    const { error: leaseError } = await supabase
      .from('leases')
      .update({ status: decision })
      .eq('id', lease.id);

    if (leaseError) {
      Alert.alert('Gagal Memperbarui Sewa', leaseError.message);
      return;
    }

    if (decision === 'active') {
      await supabase
        .from('rooms')
        .update({ status: 'occupied' })
        .eq('id', lease.room_id);
    }

    await loadOwnerData();
  };

  const handleEndLease = (lease: LeaseItem) => {
    Alert.alert(
      'Akhiri Masa Sewa',
      `Tandai sewa Kamar ${lease.room?.room_number ?? '-'} selesai dan buka kembali kamar sebagai tersedia?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Akhiri Sewa',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('leases')
              .update({ status: 'ended' })
              .eq('id', lease.id);

            if (error) {
              Alert.alert('Gagal Mengakhiri Sewa', error.message);
              return;
            }

            await supabase
              .from('rooms')
              .update({ status: 'available' })
              .eq('id', lease.room_id);

            Alert.alert('Sewa Selesai', 'Kamar kini tersedia kembali untuk disewa.');
            await loadOwnerData();
          },
        },
      ]
    );
  };

  const handleCreatePayment = async () => {
    if (!selectedLeaseId) {
      Alert.alert('Validasi', 'Pilih penyewa aktif terlebih dahulu.');
      return;
    }
    const lease = leases.find((l) => l.id === selectedLeaseId);
    if (!lease) return;

    if (!/^\d{4}-\d{2}$/.test(billingMonth.trim())) {
      Alert.alert('Validasi', 'Format bulan tagihan harus YYYY-MM (contoh: 2026-11).');
      return;
    }

    setSavingPayment(true);
    const { error } = await supabase.from('payments').insert({
      lease_id: lease.id,
      billing_month: billingMonth.trim(),
      amount: lease.agreed_price,
      status: 'unpaid',
    });
    setSavingPayment(false);

    if (error) {
      Alert.alert('Gagal Membuat Tagihan', error.message);
      return;
    }

    Alert.alert('Tagihan Dibuat', 'Tagihan bulanan berhasil diterbitkan.');
    await loadOwnerData();
  };

  const handleMarkPaid = async (paymentId: string) => {
    const { error } = await supabase
      .from('payments')
      .update({ status: 'paid', paid_at: new Date().toISOString() })
      .eq('id', paymentId);

    if (error) {
      Alert.alert('Gagal Verifikasi', error.message);
      return;
    }

    await loadOwnerData();
  };

  const handleResolveComplaint = async (complaintId: string) => {
    const note = (noteInputs[complaintId] ?? '').trim() || 'Sudah ditangani oleh pemilik kost.';
    const { error } = await supabase
      .from('complaints')
      .update({ status: 'resolved', owner_note: note })
      .eq('id', complaintId);

    if (error) {
      Alert.alert('Gagal Memperbarui Keluhan', error.message);
      return;
    }

    Alert.alert('Tiket Selesai', 'Status keluhan diperbarui menjadi selesai.');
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
      {/* Header */}
      <View style={styles.heroHeader}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTag}>KELOLA KOST • OWNER</Text>
            <Text style={styles.title}>Dashboard Pemilik</Text>
            <Text style={styles.subtitle}>{userEmail}</Text>
          </View>
          <Pressable style={styles.logoutPill} onPress={handleLogout}>
            <Text style={styles.logoutText}>Logout</Text>
          </Pressable>
        </View>
      </View>

      {/* Ringkasan */}
      <Text style={styles.groupHeading}>Ringkasan Kost</Text>
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#E0F2FE' }]}>
            <Text style={[styles.statIconText, { color: '#0284C7' }]}>K</Text>
          </View>
          <Text style={styles.statNumber}>{kostList.length}</Text>
          <Text style={styles.statLabel}>Total Kost</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.statIconText, { color: '#15803D' }]}>T</Text>
          </View>
          <Text style={styles.statNumber}>{availableCount}</Text>
          <Text style={styles.statLabel}>Tersedia</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#FEF3C7' }]}>
            <Text style={[styles.statIconText, { color: '#B45309' }]}>H</Text>
          </View>
          <Text style={styles.statNumber}>{occupiedCount}</Text>
          <Text style={styles.statLabel}>Terisi</Text>
        </View>
      </View>

      {/* Form Tambah Kost */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Tambah Properti Kost</Text>
        <TextInput
          style={styles.input}
          placeholder="Nama Kost (mis. Kost Melati Indah)"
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
          value={kostDesc}
          onChangeText={setKostDesc}
        />
        <Pressable
          style={[styles.primaryPillBtn, savingKost && styles.btnDisabled]}
          onPress={handleCreateKost}
          disabled={savingKost}
        >
          <Text style={styles.primaryPillBtnText}>
            {savingKost ? 'Menyimpan...' : 'Simpan Properti Kost'}
          </Text>
        </Pressable>
      </View>

      {/* Form Tambah Kamar */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Tambah Kamar Baru</Text>
        {kostList.length === 0 ? (
          <Text style={styles.emptyText}>Buat properti kost terlebih dahulu.</Text>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {kostList.map((k) => (
                <Pressable
                  key={k.id}
                  style={[
                    styles.chip,
                    selectedKostId === k.id && styles.chipActive,
                  ]}
                  onPress={() => setSelectedKostId(k.id)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selectedKostId === k.id && styles.chipTextActive,
                    ]}
                  >
                    {k.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput
              style={styles.input}
              placeholder="Nomor / Nama Kamar (mis. A-01)"
              placeholderTextColor={SKY_THEME.textMuted}
              value={roomNumber}
              onChangeText={setRoomNumber}
            />
            <TextInput
              style={styles.input}
              placeholder="Harga Sewa / Bulan (mis. 850000)"
              placeholderTextColor={SKY_THEME.textMuted}
              keyboardType="number-pad"
              value={monthlyPrice}
              onChangeText={setMonthlyPrice}
            />
            <TextInput
              style={styles.input}
              placeholder="URL Foto Kamar (opsional)"
              placeholderTextColor={SKY_THEME.textMuted}
              autoCapitalize="none"
              value={roomImageUrl}
              onChangeText={setRoomImageUrl}
            />
            <Pressable
              style={[styles.primaryPillBtn, savingRoom && styles.btnDisabled]}
              onPress={handleCreateRoom}
              disabled={savingRoom}
            >
              <Text style={styles.primaryPillBtnText}>
                {savingRoom ? 'Menambahkan...' : 'Tambah Kamar'}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      {/* Permintaan Sewa Masuk */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Permintaan Sewa Masuk</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{pendingLeases.length}</Text>
          </View>
        </View>
        {pendingLeases.length === 0 ? (
          <Text style={styles.emptyText}>Tidak ada permintaan sewa baru.</Text>
        ) : (
          pendingLeases.map((l) => (
            <View key={l.id} style={styles.itemBox}>
              <Text style={styles.itemTitle}>
                {l.room?.kost?.name ?? 'Kost'} • Kamar {l.room?.room_number ?? '-'}
              </Text>
              <Text style={styles.itemSub}>
                Penyewa: {l.tenant?.email ?? l.tenant_id}
              </Text>
              <Text style={styles.itemSub}>
                Mulai: {l.start_date} • Rp{' '}
                {l.agreed_price.toLocaleString('id-ID')}/bulan
              </Text>
              <View style={styles.actionRow}>
                <Pressable
                  style={[styles.smallPillBtn, styles.approveBtn]}
                  onPress={() => handleLeaseDecision(l, 'active')}
                >
                  <Text style={styles.smallBtnText}>Setujui Sewa</Text>
                </Pressable>
                <Pressable
                  style={[styles.smallPillBtn, styles.rejectBtn]}
                  onPress={() => handleLeaseDecision(l, 'rejected')}
                >
                  <Text style={styles.smallBtnText}>Tolak</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Daftar Sewa Aktif & Akhiri Sewa */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Penyewa Aktif</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{activeLeases.length}</Text>
          </View>
        </View>
        {activeLeases.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada penyewa aktif.</Text>
        ) : (
          activeLeases.map((l) => (
            <View key={l.id} style={styles.itemBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.itemTitle}>
                  Kamar {l.room?.room_number ?? '-'} ({l.room?.kost?.name ?? 'Kost'})
                </Text>
                <Pressable
                  style={styles.endLeasePill}
                  onPress={() => handleEndLease(l)}
                >
                  <Text style={styles.endLeaseText}>Akhiri Sewa</Text>
                </Pressable>
              </View>
              <Text style={styles.itemSub}>
                Penyewa: {l.tenant?.email ?? l.tenant_id}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* Tagihan Bulanan & Verifikasi Pembayaran */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Tagihan & Pembayaran</Text>
        {activeLeases.length > 0 && (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {activeLeases.map((l) => (
                <Pressable
                  key={l.id}
                  style={[
                    styles.chip,
                    selectedLeaseId === l.id && styles.chipActive,
                  ]}
                  onPress={() => setSelectedLeaseId(l.id)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selectedLeaseId === l.id && styles.chipTextActive,
                    ]}
                  >
                    Kamar {l.room?.room_number} ({l.tenant?.email ?? 'Penyewa'})
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput
              style={styles.input}
              placeholder="Bulan Tagihan (YYYY-MM)"
              placeholderTextColor={SKY_THEME.textMuted}
              value={billingMonth}
              onChangeText={setBillingMonth}
            />
            <Pressable
              style={[styles.primaryPillBtn, savingPayment && styles.btnDisabled]}
              onPress={handleCreatePayment}
              disabled={savingPayment}
            >
              <Text style={styles.primaryPillBtnText}>
                {savingPayment ? 'Menerbitkan...' : 'Terbitkan Tagihan Bulanan'}
              </Text>
            </Pressable>
          </>
        )}

        {payments.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada riwayat tagihan.</Text>
        ) : (
          payments.map((p) => (
            <View key={p.id} style={styles.itemBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.itemTitle}>
                  {p.billing_month} • Kamar {p.lease?.room?.room_number ?? '-'}
                </Text>
                <Text
                  style={[
                    styles.statusBadge,
                    p.status === 'paid' ? styles.badgePaid : styles.badgePending,
                  ]}
                >
                  {p.status === 'paid'
                    ? 'LUNAS'
                    : p.status === 'pending_verification'
                      ? 'PERLU VERIFIKASI'
                      : 'BELUM DIBAYAR'}
                </Text>
              </View>
              <Text style={styles.itemSub}>
                {p.lease?.tenant?.email ?? 'Penyewa'} • Rp{' '}
                {p.amount.toLocaleString('id-ID')}
              </Text>
              {p.proof_url ? (
                <Text style={styles.proofText}>Bukti Transfer: {p.proof_url}</Text>
              ) : null}
              {p.status !== 'paid' && (
                <Pressable
                  style={[styles.smallPillBtn, styles.approveBtn]}
                  onPress={() => handleMarkPaid(p.id)}
                >
                  <Text style={styles.smallBtnText}>Verifikasi & Tandai Lunas</Text>
                </Pressable>
              )}
            </View>
          ))
        )}
      </View>

      {/* Keluhan Penyewa */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Keluhan & Perbaikan</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>
              {complaints.filter((c) => c.status !== 'resolved').length} Aktif
            </Text>
          </View>
        </View>
        {complaints.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada laporan keluhan penyewa.</Text>
        ) : (
          complaints.map((c) => (
            <View key={c.id} style={styles.itemBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.itemTitle}>{c.title}</Text>
                <Text
                  style={[
                    styles.statusBadge,
                    c.status === 'resolved'
                      ? styles.badgePaid
                      : styles.badgePending,
                  ]}
                >
                  {c.status === 'resolved' ? 'SELESAI' : 'TERBUKA'}
                </Text>
              </View>
              <Text style={styles.itemSub}>
                {c.kost?.name ?? 'Kost'} • {c.tenant?.email ?? 'Penyewa'}
              </Text>
              <Text style={styles.itemSub}>{c.description}</Text>

              {c.status !== 'resolved' ? (
                <View style={{ gap: 8, marginTop: 4 }}>
                  <TextInput
                    style={styles.input}
                    placeholder="Catatan tindak lanjut pemilik..."
                    placeholderTextColor={SKY_THEME.textMuted}
                    value={noteInputs[c.id] ?? ''}
                    onChangeText={(val) =>
                      setNoteInputs((prev) => ({ ...prev, [c.id]: val }))
                    }
                  />
                  <Pressable
                    style={[styles.smallPillBtn, styles.approveBtn]}
                    onPress={() => handleResolveComplaint(c.id)}
                  >
                    <Text style={styles.smallBtnText}>Tandai Selesai</Text>
                  </Pressable>
                </View>
              ) : c.owner_note ? (
                <Text style={styles.proofText}>Tindak Lanjut: {c.owner_note}</Text>
              ) : null}
            </View>
          ))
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
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: SKY_THEME.surface,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    alignItems: 'center',
  },
  statIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statIconText: {
    fontSize: 14,
    fontWeight: '800',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '800',
    color: SKY_THEME.textMain,
  },
  statLabel: {
    fontSize: 12,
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
  input: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: SKY_THEME.textMain,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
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
  primaryPillBtn: {
    backgroundColor: SKY_THEME.primary,
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 2,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryPillBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  emptyText: {
    fontSize: 14,
    color: SKY_THEME.textMuted,
  },
  itemBox: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: SKY_THEME.border,
    gap: 5,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: SKY_THEME.textMain,
    flex: 1,
  },
  itemSub: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
  },
  proofText: {
    fontSize: 12,
    fontWeight: '600',
    color: SKY_THEME.primary,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  smallPillBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  approveBtn: {
    backgroundColor: SKY_THEME.primary,
  },
  rejectBtn: {
    backgroundColor: SKY_THEME.dangerText,
  },
  smallBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  endLeasePill: {
    backgroundColor: SKY_THEME.dangerBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  endLeaseText: {
    color: SKY_THEME.dangerText,
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  badgePaid: {
    backgroundColor: SKY_THEME.successBg,
    color: SKY_THEME.successText,
  },
  badgePending: {
    backgroundColor: SKY_THEME.warningBg,
    color: SKY_THEME.warningText,
  },
});