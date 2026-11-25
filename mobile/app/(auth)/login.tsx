import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, Alert, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';

type RoleOption = 'owner' | 'tenant';

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();

  const initialRole: RoleOption = params.role === 'tenant' ? 'tenant' : 'owner';
  const [selectedRole, setSelectedRole] = useState<RoleOption>(initialRole);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (params.role === 'owner' || params.role === 'tenant') {
      setSelectedRole(params.role);
    }
  }, [params.role]);

  const handleSendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      Alert.alert('Validasi', 'Masukkan alamat email terlebih dahulu.');
      return;
    }

    const roleToUse: RoleOption = cleanEmail.includes('+tenant')
      ? 'tenant'
      : cleanEmail.includes('+owner')
      ? 'owner'
      : selectedRole;

    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: true,
      },
    });
    setLoading(false);

    if (error) {
      Alert.alert('Gagal Mengirim OTP', error.message);
      return;
    }

    router.push({
      pathname: '/(auth)/otp' as never,
      params: {
        email: cleanEmail,
        role: roleToUse,
      },
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Masuk dengan Email OTP</Text>
      <Text style={styles.subtitle}>Pilih peran lalu masukkan email untuk menerima kode OTP.</Text>

      <View style={styles.roleRow}>
        <Pressable
          style={[styles.roleButton, selectedRole === 'owner' && styles.roleButtonActive]}
          onPress={() => setSelectedRole('owner')}
          disabled={loading}
        >
          <Text style={[styles.roleText, selectedRole === 'owner' && styles.roleTextActive]}>
            Pemilik (Owner)
          </Text>
        </Pressable>

        <Pressable
          style={[styles.roleButton, selectedRole === 'tenant' && styles.roleButtonActive]}
          onPress={() => setSelectedRole('tenant')}
          disabled={loading}
        >
          <Text style={[styles.roleText, selectedRole === 'tenant' && styles.roleTextActive]}>
            Penyewa (Tenant)
          </Text>
        </Pressable>
      </View>

      <TextInput
        style={styles.input}
        placeholder="contoh@gmail.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        value={email}
        onChangeText={setEmail}
      />

      <Pressable style={styles.button} onPress={handleSendOtp} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Mengirim Kode...' : 'Kirim Kode OTP'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  subtitle: { fontSize: 14, color: '#666' },
  roleRow: { flexDirection: 'row', gap: 10, marginVertical: 4 },
  roleButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ccc',
    alignItems: 'center',
  },
  roleButtonActive: {
    backgroundColor: '#111',
    borderColor: '#111',
  },
  roleText: { fontWeight: '600', color: '#222' },
  roleTextActive: { color: '#fff' },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
  },
  button: {
    backgroundColor: '#111',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});