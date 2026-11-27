import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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

type LoginRole = 'tenant' | 'owner';



export default function LoginScreen() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<LoginRole>('tenant');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);

  const handleSendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert('Validasi Email', 'Masukkan alamat email aktif yang valid.');
      return;
    }

    setSending(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        data: {
          role: selectedRole,
        },
      },
    });
    setSending(false);

    if (error) {
      Alert.alert('Gagal Mengirim OTP', error.message);
      return;
    }

    Alert.alert(
      'Kode OTP Terkirim',
      `Silakan cek kotak masuk email ${cleanEmail} untuk memasukkan kode verifikasi.`
    );

    router.push({
      pathname: '/(auth)/otp',
      params: {
        email: cleanEmail,
        role: selectedRole,
      },
    } as never);
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container}>
        {/* Header Nuansa Biru Langit Lembut */}
        <View style={styles.heroCard}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoMark}>KK</Text>
          </View>
          <Text style={styles.brandTag}>KELOLA KOST • SKY EDITION</Text>
          <Text style={styles.title}>Masuk atau Daftar</Text>
          <Text style={styles.subtitle}>
            Pilih peran kamu lalu masuk menggunakan kode OTP yang dikirim ke email.
          </Text>
        </View>

        {/* Kartu Pilihan Peran & Form Email */}
        <View style={styles.formCard}>
          <Text style={styles.label}>Masuk Sebagai</Text>
          <View style={styles.rolePillRow}>
            <Pressable
              style={[
                styles.rolePill,
                selectedRole === 'tenant' && styles.rolePillActive,
              ]}
              onPress={() => setSelectedRole('tenant')}
              disabled={sending}
            >
              <Text
                style={[
                  styles.rolePillText,
                  selectedRole === 'tenant' && styles.rolePillTextActive,
                ]}
              >
                Penyewa
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.rolePill,
                selectedRole === 'owner' && styles.rolePillActive,
              ]}
              onPress={() => setSelectedRole('owner')}
              disabled={sending}
            >
              <Text
                style={[
                  styles.rolePillText,
                  selectedRole === 'owner' && styles.rolePillTextActive,
                ]}
              >
                Pemilik Kost
              </Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Alamat Email</Text>
          <TextInput
            style={styles.input}
            placeholder="contoh@email.com"
            placeholderTextColor={SKY_THEME.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
            editable={!sending}
          />

          <Pressable
            style={[styles.primaryBtn, sending && styles.btnDisabled]}
            onPress={handleSendOtp}
            disabled={sending}
          >
            <Text style={styles.primaryBtnText}>
              {sending ? 'Mengirim Kode OTP...' : 'Kirim Kode OTP'}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.footerNote}>
          Akun dengan peran Admin di database akan otomatis diarahkan ke Panel Admin setelah verifikasi.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: SKY_THEME.bgMid,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 40,
    gap: 16,
    backgroundColor: SKY_THEME.bgMid,
  },
  heroCard: {
    backgroundColor: SKY_THEME.bgTop,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    alignItems: 'center',
    gap: 6,
  },
  logoCircle: {
    width: 54,
    height: 54,
    borderRadius: 999,
    backgroundColor: SKY_THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    shadowColor: SKY_THEME.primary,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  logoMark: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  brandTag: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: SKY_THEME.primary,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: SKY_THEME.textMain,
  },
  subtitle: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  formCard: {
    backgroundColor: SKY_THEME.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: SKY_THEME.textMain,
  },
  rolePillRow: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: SKY_THEME.surfaceTint,
    padding: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
  },
  rolePill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
  },
  rolePillActive: {
    backgroundColor: SKY_THEME.primary,
  },
  rolePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: SKY_THEME.textMain,
  },
  rolePillTextActive: {
    color: '#FFFFFF',
  },
  input: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 15,
    color: SKY_THEME.textMain,
  },
  primaryBtn: {
    backgroundColor: SKY_THEME.primary,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 4,
    shadowColor: SKY_THEME.primary,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  footerNote: {
    fontSize: 12,
    color: SKY_THEME.textMuted,
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: 8,
  },
});