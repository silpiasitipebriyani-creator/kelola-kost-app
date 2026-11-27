import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { SKY_THEME } from '../../constants/skyTheme';
// (untuk `mobile/app/_layout.tsx`, gunakan `'../constants/skyTheme'`)



export default function OtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; role?: string }>();

  const targetEmail = (params.email ?? '').trim().toLowerCase();
  const selectedRole = params.role === 'owner' ? 'owner' : 'tenant';

  const [token, setToken] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);

  const handleVerifyOtp = async () => {
    const cleanToken = token.trim();

    if (!targetEmail) {
      Alert.alert(
        'Email Hilang',
        'Silakan kembali ke halaman login dan masukkan email.'
      );
      return;
    }

    if (!cleanToken) {
      Alert.alert('Validasi', 'Masukkan kode OTP dari email kamu.');
      return;
    }

    setVerifying(true);
    const { error } = await supabase.auth.verifyOtp({
      email: targetEmail,
      token: cleanToken,
      type: 'email',
    });
    setVerifying(false);

    if (error) {
      Alert.alert('Verifikasi Gagal', error.message);
      return;
    }

    Alert.alert('Berhasil Masuk', 'Verifikasi OTP berhasil.');
  };

  const handleResendOtp = async () => {
    if (!targetEmail) return;

    setResending(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: targetEmail,
      options: {
        data: {
          role: selectedRole,
        },
      },
    });
    setResending(false);

    if (error) {
      Alert.alert('Gagal Mengirim Ulang', error.message);
      return;
    }

    Alert.alert(
      'OTP Dikirim Ulang',
      `Kode verifikasi baru telah dikirim ke ${targetEmail}.`
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.container}>
        <View style={styles.heroCard}>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>
              {selectedRole === 'owner' ? 'PEMILIK KOST' : 'PENYEWA'}
            </Text>
          </View>
          <Text style={styles.title}>Verifikasi OTP</Text>
          <Text style={styles.subtitle}>
            Masukkan kode keamanan yang dikirim ke{' '}
            <Text style={styles.emailHighlight}>
              {targetEmail || 'email kamu'}
            </Text>
            .
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Kode OTP</Text>
          <TextInput
            style={styles.input}
            placeholder="000000"
            placeholderTextColor={SKY_THEME.textMuted}
            keyboardType="number-pad"
            value={token}
            onChangeText={setToken}
            editable={!verifying}
          />

          <Pressable
            style={[styles.primaryBtn, verifying && styles.btnDisabled]}
            onPress={handleVerifyOtp}
            disabled={verifying}
          >
            <Text style={styles.primaryBtnText}>
              {verifying ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.secondaryPill}
            onPress={handleResendOtp}
            disabled={resending || verifying}
          >
            <Text style={styles.secondaryPillText}>
              {resending ? 'Mengirim Ulang...' : 'Kirim Ulang Kode OTP'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.linkBtn}
            onPress={() => router.replace('/(auth)/login' as never)}
            disabled={verifying}
          >
            <Text style={styles.linkText}>Ganti Email atau Peran</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: SKY_THEME.bgMid,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    paddingTop: 56,
    gap: 16,
    backgroundColor: SKY_THEME.bgMid,
  },
  heroCard: {
    backgroundColor: SKY_THEME.bgTop,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    alignItems: 'center',
    gap: 6,
  },
  roleBadge: {
    backgroundColor: SKY_THEME.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: SKY_THEME.primary,
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 23,
    fontWeight: '800',
    color: SKY_THEME.textMain,
  },
  subtitle: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  emailHighlight: {
    fontWeight: '700',
    color: SKY_THEME.textMain,
  },
  card: {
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
  input: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    borderRadius: 16,
    padding: 14,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 6,
    textAlign: 'center',
    color: SKY_THEME.textMain,
  },
  primaryBtn: {
    backgroundColor: SKY_THEME.primary,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 4,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryPill: {
    backgroundColor: SKY_THEME.surfaceTint,
    borderWidth: 1,
    borderColor: SKY_THEME.border,
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
  secondaryPillText: {
    color: SKY_THEME.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  linkBtn: {
    padding: 6,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 13,
    color: SKY_THEME.textMuted,
    textDecorationLine: 'underline',
  },
});