import { useState } from 'react';
import { View, Text, TextInput, Pressable, Alert, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';

type RoleOption = 'owner' | 'tenant';

export default function OtpScreen() {
  const router = useRouter();
  const { email, role } = useLocalSearchParams<{ email?: string; role?: string }>();
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    const cleanEmail = email?.trim().toLowerCase() ?? '';
    const cleanToken = token.trim();

    if (!cleanEmail) {
      Alert.alert('Email Kosong', 'Alamat email tidak ditemukan. Silakan kembali dan masukkan email.');
      return;
    }

    if (!cleanToken) {
      Alert.alert('Validasi', 'Masukkan kode OTP.');
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'email',
    });

    if (error) {
      setLoading(false);
      Alert.alert('OTP Tidak Valid', error.message);
      return;
    }

    const authUser = data.user ?? data.session?.user;

    if (authUser) {
      const { data: existingProfile } = await supabase
        .from('users')
        .select('role, status')
        .eq('id', authUser.id)
        .maybeSingle();

      const paramRole: RoleOption | undefined =
        role === 'owner' || role === 'tenant' ? role : undefined;

      const emailRole: RoleOption | undefined = cleanEmail.includes('+tenant')
        ? 'tenant'
        : cleanEmail.includes('+owner')
        ? 'owner'
        : undefined;

      const existingRole: RoleOption | undefined =
        existingProfile?.role === 'owner' || existingProfile?.role === 'tenant'
          ? existingProfile.role
          : undefined;

      const effectiveRole: RoleOption | undefined = paramRole ?? emailRole ?? existingRole;

      const payload: { id: string; email: string; role?: RoleOption } = {
        id: authUser.id,
        email: cleanEmail,
        ...(effectiveRole ? { role: effectiveRole } : {}),
      };

      const { data: userRow, error: upsertError } = await supabase
        .from('users')
        .upsert(payload, { onConflict: 'id', ignoreDuplicates: false })
        .select('id, email, role, status')
        .single();

      if (upsertError) {
        setLoading(false);
        Alert.alert('Gagal Menyimpan Profil', upsertError.message);
        return;
      }

      const activeRole: RoleOption | undefined =
        userRow?.role === 'owner' || userRow?.role === 'tenant'
          ? userRow.role
          : effectiveRole;

      setLoading(false);

      if (activeRole === 'owner') {
        router.replace('/(owner)' as never);
        return;
      }

      if (activeRole === 'tenant') {
        router.replace('/(tenant)' as never);
        return;
      }

      Alert.alert(
        'Role Belum Diatur',
        'Akun berhasil diverifikasi tetapi role (owner/tenant) belum ditemukan.'
      );
      return;
    }

    setLoading(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Verifikasi OTP</Text>
      <Text style={styles.subtitle}>Kode dikirim ke {email ?? '-'}</Text>

      <TextInput
        style={styles.input}
        placeholder="6 digit kode OTP"
        keyboardType="number-pad"
        value={token}
        onChangeText={setToken}
      />

      <Pressable style={styles.button} onPress={handleVerify} disabled={loading}>
        <Text style={styles.buttonText}>
          {loading ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  subtitle: { fontSize: 14, color: '#666' },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 10,
    padding: 14,
    fontSize: 18,
    letterSpacing: 4,
  },
  button: {
    backgroundColor: '#111',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});