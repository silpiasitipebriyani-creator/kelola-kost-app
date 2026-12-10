import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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

type AvailableRoomItem = {
  id: string;
  kost_id: string;
  room_number: string;
  monthly_price: number;
  image_url?: string | null;
  status: 'available' | 'occupied' | 'maintenance';
  kost: {
    id: string;
    name: string;
    address: string;
    description: string | null;
  } | null;
};

type LeaseItem = {
  id: string;
  room_id: string;
  start_date: string;
  agreed_price: number;
  status: 'pending' | 'active' | 'ended' | 'rejected';
  room: {
    room_number: string;
    kost_id: string;
    kost: {
      name: string;
      address: string;
    } | null;
  } | null;
};

type PaymentItem = {
  id: string;
  billing_month: string;
  amount: number;
  proof_url?: string | null;
  status: 'unpaid' | 'pending_verification' | 'paid';
};

type ComplaintItem = {
  id: string;
  title: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  owner_note: string | null;
  created_at: string;
};

type PriceFilter = 'all' | 'under_1m' | '1m_to_1_5m' | 'above_1_5m';

export default function TenantHomeScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [activeLease, setActiveLease] = useState<LeaseItem | null>(null);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [availableRooms, setAvailableRooms] = useState<AvailableRoomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bookingRoomId, setBookingRoomId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  // Bukti bayar per ID tagihan
  const [proofInputs, setProofInputs] = useState<Record<string, string>>({});

  // Form keluhan penyewa
  const [complaintTitle, setComplaintTitle] = useState('');
  const [complaintDesc, setComplaintDesc] = useState('');
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  // Pencarian & filter katalog kamar
  const [searchQuery, setSearchQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');

  const loadTenantData = useCallback(async () => {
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

    const { data: leaseData, error: leaseError } = await supabase
      .from('leases')
      .select(
        'id, room_id, start_date, agreed_price, status, room:rooms(room_number, kost_id, kost:kost(name, address))'
      )
      .eq('tenant_id', user.id)
      .in('status', ['pending', 'active'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (leaseError) {
      Alert.alert('Gagal Memuat Data Sewa', leaseError.message);
    }

    const currentLease = (leaseData as unknown as LeaseItem | null) ?? null;
    setActiveLease(currentLease);

    if (currentLease) {
      const [paymentRes, complaintRes] = await Promise.all([
        supabase
          .from('payments')
          .select('id, billing_month, amount, proof_url, status')
          .eq('lease_id', currentLease.id)
          .order('billing_month', { ascending: false }),
        supabase
          .from('complaints')
          .select('id, title, description, status, owner_note, created_at')
          .eq('lease_id', currentLease.id)
          .order('created_at', { ascending: false }),
      ]);

      if (paymentRes.error) {
        Alert.alert('Gagal Memuat Tagihan', paymentRes.error.message);
      } else {
        setPayments((paymentRes.data ?? []) as PaymentItem[]);
      }

      if (!complaintRes.error) {
        setComplaints((complaintRes.data ?? []) as ComplaintItem[]);
      }

      setAvailableRooms([]);
    } else {
      setPayments([]);
      setComplaints([]);
      const { data: roomData, error: roomError } = await supabase
        .from('rooms')
        .select(
          'id, kost_id, room_number, monthly_price, image_url, status, kost:kost(id, name, address, description)'
        )
        .eq('status', 'available')
        .order('monthly_price', { ascending: true });

      if (roomError) {
        Alert.alert('Gagal Memuat Daftar Kamar', roomError.message);
      } else {
        setAvailableRooms((roomData as unknown as AvailableRoomItem[]) ?? []);
      }
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadTenantData();
  }, [loadTenantData]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableRooms.filter((room) => {
      const matchesText =
        !q ||
        room.room_number.toLowerCase().includes(q) ||
        (room.kost?.name ?? '').toLowerCase().includes(q) ||
        (room.kost?.address ?? '').toLowerCase().includes(q);

      if (!matchesText) return false;

      if (priceFilter === 'under_1m') return room.monthly_price < 1000000;
      if (priceFilter === '1m_to_1_5m') {
        return room.monthly_price >= 1000000 && room.monthly_price <= 1500000;
      }
      if (priceFilter === 'above_1_5m') return room.monthly_price > 1500000;
      return true;
    });
  }, [availableRooms, searchQuery, priceFilter]);

  const handleRequestLease = (room: AvailableRoomItem) => {
    if (!userId) return;

    Alert.alert(
      'Ajukan Sewa Kamar',
      `Ajukan sewa Kamar ${room.room_number} (${room.kost?.name ?? 'Kost'}) sebesar Rp ${room.monthly_price.toLocaleString('id-ID')}/bulan?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Ajukan Sekarang',
          onPress: async () => {
            setBookingRoomId(room.id);
            const today = new Date().toISOString().slice(0, 10);

            const { error } = await supabase.from('leases').insert({
              room_id: room.id,
              tenant_id: userId,
              start_date: today,
              agreed_price: room.monthly_price,
              status: 'pending',
            });

            setBookingRoomId(null);

            if (error) {
              Alert.alert('Gagal Mengajukan Sewa', error.message);
              return;
            }

            Alert.alert(
              'Pengajuan Terkirim',
              'Permintaan sewa kamar berhasil dikirim. Menunggu konfirmasi pemilik kost.'
            );
            await loadTenantData();
          },
        },
      ]
    );
  };

  const handleConfirmPayment = async (paymentId: string) => {
    const proofText = (proofInputs[paymentId] ?? '').trim();
    if (!proofText) {
      Alert.alert(
        'Bukti Bayar Diperlukan',
        'Masukkan catatan transfer atau tautan bukti pembayaran terlebih dahulu.'
      );
      return;
    }

    setPayingId(paymentId);
    const { error } = await supabase
      .from('payments')
      .update({
        status: 'pending_verification',
        proof_url: proofText,
      })
      .eq('id', paymentId);
    setPayingId(null);

    if (error) {
      Alert.alert('Gagal Mengirim Konfirmasi', error.message);
      return;
    }

    Alert.alert(
      'Konfirmasi Terkirim',
      'Bukti pembayaran terkirim dan menunggu verifikasi pemilik kost.'
    );
    await loadTenantData();
  };

  const handleCreateComplaint = async () => {
    if (!userId || !activeLease || !activeLease.room?.kost_id) return;

    const cleanTitle = complaintTitle.trim();
    const cleanDesc = complaintDesc.trim();

    if (!cleanTitle || !cleanDesc) {
      Alert.alert('Validasi', 'Judul dan deskripsi keluhan wajib diisi.');
      return;
    }

    setSubmittingComplaint(true);
    const { error } = await supabase.from('complaints').insert({
      lease_id: activeLease.id,
      tenant_id: userId,
      kost_id: activeLease.room.kost_id,
      title: cleanTitle,
      description: cleanDesc,
      status: 'open',
    });
    setSubmittingComplaint(false);

    if (error) {
      Alert.alert('Gagal Mengirim Keluhan', error.message);
      return;
    }

    setComplaintTitle('');
    setComplaintDesc('');
    Alert.alert('Laporan Terkirim', 'Keluhan kamu sudah diteruskan ke pemilik kost.');
    await loadTenantData();
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      Alert.alert('Gagal Logout', error.message);
      return;
    }
    router.replace('/(auth)/login' as never);
  };

  const unpaidCount = payments.filter((p) => p.status === 'unpaid').length;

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
            loadTenantData();
          }}
        />
      }
    >
      {/* Header */}
      <View style={styles.heroHeader}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTag}>KELOLA KOST • PENYEWA</Text>
            <Text style={styles.title}>Beranda Penyewa</Text>
            <Text style={styles.subtitle}>{userEmail}</Text>
          </View>
          <View style={styles.logoutWrapper}>
            <Pressable style={styles.logoutPill} onPress={handleLogout}>
              <Text style={styles.logoutText}>Keluar</Text>
            </Pressable>
            {unpaidCount > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unpaidCount}</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {activeLease ? (
        <>
          {/* Kartu Status Hunian */}
          <View style={styles.card}>
            <View style={styles.badgeRow}>
              <Text style={styles.sectionTitle}>Status Hunian Saya</Text>
              <Text
                style={[
                  styles.statusBadge,
                  activeLease.status === 'active'
                    ? styles.badgeActive
                    : styles.badgePending,
                ]}
              >
                {activeLease.status === 'active'
                  ? 'AKTIF'
                  : 'MENUNGGU KONFIRMASI'}
              </Text>
            </View>

            <View style={styles.highlightBox}>
              <Text style={styles.kostName}>
                {activeLease.room?.kost?.name ?? 'Kost'} — Kamar{' '}
                {activeLease.room?.room_number ?? '-'}
              </Text>
              <Text style={styles.kostAddress}>
                {activeLease.room?.kost?.address ?? '-'}
              </Text>
              <Text style={styles.priceText}>
                Mulai Sewa: {activeLease.start_date} • Rp{' '}
                {activeLease.agreed_price.toLocaleString('id-ID')}/bulan
              </Text>
            </View>
          </View>

          {/* Tagihan & Bukti Pembayaran */}
          <View style={styles.card}>
            <View style={styles.badgeRow}>
              <Text style={styles.sectionTitle}>Tagihan & Pembayaran</Text>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>{payments.length} Tagihan</Text>
              </View>
            </View>

            {payments.length === 0 ? (
              <Text style={styles.emptyText}>
                Belum ada tagihan bulanan yang diterbitkan.
              </Text>
            ) : (
              payments.map((p) => {
                const isPaying = payingId === p.id;
                const isPaid = p.status === 'paid';
                return (
                  <View key={p.id} style={styles.paymentBox}>
                    <View style={styles.badgeRow}>
                      <Text style={styles.paymentMonth}>{p.billing_month}</Text>
                      <Text
                        style={[
                          styles.paymentStatus,
                          isPaid ? styles.textPaid : styles.textPending,
                        ]}
                      >
                        {isPaid
                          ? 'Lunas'
                          : p.status === 'pending_verification'
                            ? 'Menunggu Verifikasi'
                            : 'Belum Dibayar'}
                      </Text>
                    </View>
                    <Text style={styles.paymentAmount}>
                      Rp {p.amount.toLocaleString('id-ID')}
                    </Text>

                    {p.proof_url ? (
                      <Text style={styles.proofSavedText}>
                        Bukti: {p.proof_url}
                      </Text>
                    ) : null}

                    {p.status === 'unpaid' && (
                      <View style={styles.proofForm}>
                        <TextInput
                          style={styles.proofInput}
                          placeholder="Masukkan no. ref transfer / link bukti bayar..."
                          placeholderTextColor={SKY_THEME.textMuted}
                          value={proofInputs[p.id] ?? ''}
                          onChangeText={(val) =>
                            setProofInputs((prev) => ({ ...prev, [p.id]: val }))
                          }
                        />
                        <Pressable
                          style={[
                            styles.payPillBtn,
                            isPaying && styles.btnDisabled,
                          ]}
                          onPress={() => handleConfirmPayment(p.id)}
                          disabled={isPaying}
                        >
                          <Text style={styles.payPillBtnText}>
                            {isPaying
                              ? 'Mengirim...'
                              : 'Kirim Bukti & Konfirmasi Bayar'}
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* Laporan Kerusakan & Keluhan (Khusus Sewa Aktif) */}
          {activeLease.status === 'active' && (
            <View style={styles.card}>
              <View style={styles.badgeRow}>
                <Text style={styles.sectionTitle}>Laporan & Keluhan Kamar</Text>
                <View style={styles.countPill}>
                  <Text style={styles.countPillText}>
                    {complaints.length} Tiket
                  </Text>
                </View>
              </View>

              <TextInput
                style={styles.input}
                placeholder="Judul keluhan (mis. Keran air bocor, Wi-Fi lambat)"
                placeholderTextColor={SKY_THEME.textMuted}
                value={complaintTitle}
                onChangeText={setComplaintTitle}
              />
              <TextInput
                style={[styles.input, { minHeight: 70 }]}
                placeholder="Jelaskan detail kendala di kamar..."
                placeholderTextColor={SKY_THEME.textMuted}
                multiline
                value={complaintDesc}
                onChangeText={setComplaintDesc}
              />
              <Pressable
                style={[
                  styles.primaryPillBtn,
                  submittingComplaint && styles.btnDisabled,
                ]}
                onPress={handleCreateComplaint}
                disabled={submittingComplaint}
              >
                <Text style={styles.primaryPillBtnText}>
                  {submittingComplaint
                    ? 'Mengirim Laporan...'
                    : 'Kirim Laporan ke Pemilik'}
                </Text>
              </Pressable>

              {complaints.map((c) => (
                <View key={c.id} style={styles.complaintItem}>
                  <View style={styles.badgeRow}>
                    <Text style={styles.complaintTitle}>{c.title}</Text>
                    <Text
                      style={[
                        styles.statusBadge,
                        c.status === 'resolved'
                          ? styles.badgeActive
                          : styles.badgePending,
                      ]}
                    >
                      {c.status === 'resolved'
                        ? 'SELESAI'
                        : c.status === 'in_progress'
                          ? 'DIPROSES'
                          : 'TERBUKA'}
                    </Text>
                  </View>
                  <Text style={styles.kostAddress}>{c.description}</Text>
                  {c.owner_note ? (
                    <Text style={styles.ownerReplyText}>
                      Catatan Pemilik: {c.owner_note}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </>
      ) : (
        <>
          {/* Pencarian & Filter Harga */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Cari Kamar Kost</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Cari nama kost, lokasi, atau nomor kamar..."
              placeholderTextColor={SKY_THEME.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {(
                [
                  { key: 'all', label: 'Semua Harga' },
                  { key: 'under_1m', label: '< Rp 1 Juta' },
                  { key: '1m_to_1_5m', label: 'Rp 1 - 1,5 Juta' },
                  { key: 'above_1_5m', label: '> Rp 1,5 Juta' },
                ] as { key: PriceFilter; label: string }[]
              ).map((item) => {
                const active = priceFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setPriceFilter(item.key)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Katalog Kamar Tersedia */}
          <View style={styles.card}>
            <View style={styles.badgeRow}>
              <Text style={styles.sectionTitle}>Kamar Kost Tersedia</Text>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>
                  {filteredRooms.length} Kamar
                </Text>
              </View>
            </View>

            {filteredRooms.length === 0 ? (
              <Text style={styles.emptyText}>
                Belum ada kamar kosong yang cocok dengan filter saat ini.
              </Text>
            ) : (
              filteredRooms.map((item) => {
                const isSubmitting = bookingRoomId === item.id;
                return (
                  <View key={item.id} style={styles.roomCard}>
                    {item.image_url ? (
                      <Image
                        source={{ uri: item.image_url }}
                        style={styles.roomImage}
                        resizeMode="cover"
                      />
                    ) : null}
                    <View style={styles.badgeRow}>
                      <Text style={styles.kostName}>
                        {item.kost?.name ?? 'Kost'} • Kamar {item.room_number}
                      </Text>
                      <View style={styles.availablePill}>
                        <Text style={styles.availablePillText}>Tersedia</Text>
                      </View>
                    </View>
                    <Text style={styles.kostAddress}>
                      {item.kost?.address ?? '-'}
                    </Text>
                    {item.kost?.description ? (
                      <Text style={styles.descText}>{item.kost.description}</Text>
                    ) : null}
                    <Text style={styles.priceText}>
                      Rp {item.monthly_price.toLocaleString('id-ID')} / bulan
                    </Text>
                    <Pressable
                      style={[
                        styles.primaryPillBtn,
                        isSubmitting && styles.btnDisabled,
                      ]}
                      onPress={() => handleRequestLease(item)}
                      disabled={isSubmitting}
                    >
                      <Text style={styles.primaryPillBtnText}>
                        {isSubmitting ? 'Mengajukan...' : 'Ajukan Sewa Kamar'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>
        </>
      )}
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
  card: {
    backgroundColor: SKY_THEME.surface,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 12,
  },
  badgeRow: {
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
  statusBadge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  badgeActive: {
    backgroundColor: SKY_THEME.successBg,
    color: SKY_THEME.successText,
  },
  badgePending: {
    backgroundColor: SKY_THEME.warningBg,
    color: SKY_THEME.warningText,
  },
  highlightBox: {
    backgroundColor: SKY_THEME.surfaceTint,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 4,
  },
  searchInput: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 11,
    fontSize: 14,
    color: SKY_THEME.textMain,
  },
  input: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: SKY_THEME.textMain,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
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
  kostName: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY_THEME.textMain,
    flex: 1,
  },
  kostAddress: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
  },
  descText: {
    fontSize: 13,
    color: '#334155',
  },
  priceText: {
    fontSize: 15,
    fontWeight: '800',
    color: SKY_THEME.primary,
    marginTop: 2,
  },
  emptyText: {
    fontSize: 14,
    color: SKY_THEME.textMuted,
  },
  roomCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 6,
  },
  roomImage: {
    width: '100%',
    height: 140,
    borderRadius: 12,
    marginBottom: 4,
    backgroundColor: SKY_THEME.primarySoft,
  },
  availablePill: {
    backgroundColor: SKY_THEME.successBg,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  availablePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: SKY_THEME.successText,
  },
  primaryPillBtn: {
    backgroundColor: SKY_THEME.primary,
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 4,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryPillBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  paymentBox: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 6,
  },
  paymentMonth: {
    fontSize: 14,
    fontWeight: '700',
    color: SKY_THEME.textMain,
  },
  paymentAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: SKY_THEME.primary,
  },
  paymentStatus: {
    fontSize: 12,
    fontWeight: '700',
  },
  proofSavedText: {
    fontSize: 12,
    color: SKY_THEME.textMuted,
    fontStyle: 'italic',
  },
  proofForm: {
    gap: 8,
    marginTop: 4,
  },
  proofInput: {
    backgroundColor: SKY_THEME.surface,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: SKY_THEME.textMain,
  },
  textPaid: {
    color: SKY_THEME.successText,
  },
  textPending: {
    color: SKY_THEME.warningText,
  },
  payPillBtn: {
    backgroundColor: SKY_THEME.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
  },
  payPillBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  complaintItem: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: SKY_THEME.border,
    gap: 4,
  },
  complaintTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: SKY_THEME.textMain,
    flex: 1,
  },
  ownerReplyText: {
    fontSize: 12,
    fontWeight: '600',
    color: SKY_THEME.primary,
    marginTop: 2,
  },
});