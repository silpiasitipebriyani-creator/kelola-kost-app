import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

export default function RoleSelectScreen() {
  const router = useRouter();

  const goAuth = (role: 'owner' | 'tenant') => {
    router.push({
      pathname: '/(auth)/login',
      params: { role },
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Pilih Peran</Text>
      <Text style={styles.subtitle}>Masuk sesuai kebutuhan akun kamu</Text>

      <Pressable style={styles.button} onPress={() => goAuth('owner')}>
        <Text style={styles.buttonText}>Pemilik Kost (Owner)</Text>
      </Pressable>

      <Pressable style={[styles.button, styles.secondary]} onPress={() => goAuth('tenant')}>
        <Text style={styles.buttonText}>Penyewa Kost (Tenant)</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 14, color: '#666', marginBottom: 12 },
  button: { backgroundColor: '#111', padding: 16, borderRadius: 10, alignItems: 'center' },
  secondary: { backgroundColor: '#333' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});