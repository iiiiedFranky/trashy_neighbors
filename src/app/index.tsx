import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function WelcomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <View style={styles.brand}>
          <Text style={styles.title}>Trashy Neighbors</Text>
          <Text style={styles.subtitle}>
            Share a little room. Make the neighborhood a little greener.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/create-profile')}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.buttonPressed,
          ]}>
          <Text style={styles.buttonText}>Create a profile</Text>
        </Pressable>
        <Text style={styles.helper}>
          Already have an account? Choose “Sign in” on the next page.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F7F1',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: 20,
    padding: 24,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  brand: {
    gap: 12,
    marginBottom: 16,
  },
  title: {
    color: '#1C2B21',
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: '#536158',
    fontSize: 17,
    lineHeight: 25,
  },
  button: {
    alignItems: 'center',
    backgroundColor: '#315E3C',
    borderRadius: 14,
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 18,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  helper: {
    color: '#69756C',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});
