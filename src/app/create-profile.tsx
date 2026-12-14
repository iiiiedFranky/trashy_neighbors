import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '../../lib/supabase';

type AuthMode = 'sign-in' | 'sign-up';

export default function CreateProfileScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<AuthMode>('sign-up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
      }
    });

    supabase.auth.getSession().then(
      ({ data, error }) => {
        if (!active) {
          return;
        }
        if (error) {
          setMessage(error.message);
        }
        setSession(data.session);
        setLoading(false);
      },
      () => {
        if (active) {
          setMessage('Could not restore your sign-in. Please try again.');
          setLoading(false);
        }
      },
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function submitAuth() {
    if (!supabase) {
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const result =
        mode === 'sign-in'
          ? await supabase.auth.signInWithPassword({
              email: email.trim(),
              password,
            })
          : await supabase.auth.signUp({ email: email.trim(), password });

      if (result.error) {
        setMessage(result.error.message);
      } else if (mode === 'sign-up' && !result.data.session) {
        setMessage('Check your email to confirm your account, then sign in.');
      } else if (
        result.data.session &&
        !result.data.session.user.email_confirmed_at
      ) {
        setMessage('Confirm your email before continuing with profile setup.');
      } else if (result.data.session) {
        router.replace('/verify');
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Sign-in failed. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) {
      return;
    }

    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setMessage(error.message);
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Sign-out failed. Please try again.',
      );
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.eyebrow}>TRASHY NEIGHBORS</Text>
          <Text style={styles.title}>Create your profile</Text>
          <Text style={styles.subtitle}>
            Confirm your email and save your current GPS location to set up your
            profile. Identity verification may be added in a future release.
          </Text>

          {!supabase ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Connect Supabase to continue</Text>
              <Text style={styles.body}>
                Add your project URL and publishable/anon key to the local .env
                file, then restart Expo.
              </Text>
            </View>
          ) : loading ? (
            <Text style={styles.body}>Restoring your account…</Text>
          ) : session ? (
            <View style={styles.card}>
              {session.user.email_confirmed_at ? (
                <>
                  <Text style={styles.cardTitle}>Welcome back</Text>
                  <Text style={styles.body}>{session.user.email}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push('/verify')}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>
                      Set up your profile
                    </Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.cardTitle}>Confirm your email</Text>
                  <Text style={styles.body}>
                    Check {session.user.email} for the confirmation link. After
                    confirming, sign in again to continue profile setup.
                  </Text>
                </>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={signOut}
                style={styles.textButton}
              >
                <Text style={styles.textButtonText}>Sign out</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {mode === 'sign-in' ? 'Sign in' : 'Your account credentials'}
              </Text>
              <TextInput
                accessibilityLabel="Email"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onChangeText={setEmail}
                placeholder="Email"
                style={styles.input}
                textContentType="emailAddress"
                value={email}
              />
              <TextInput
                accessibilityLabel="Password"
                autoCapitalize="none"
                autoComplete={
                  mode === 'sign-in' ? 'current-password' : 'new-password'
                }
                onChangeText={setPassword}
                placeholder="Password (at least 8 characters)"
                secureTextEntry
                style={styles.input}
                textContentType={
                  mode === 'sign-in' ? 'password' : 'newPassword'
                }
                value={password}
              />
              <Pressable
                accessibilityRole="button"
                disabled={
                  busy || email.trim().length === 0 || password.length < 8
                }
                onPress={submitAuth}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (pressed ||
                    busy ||
                    email.trim().length === 0 ||
                    password.length < 8) &&
                    styles.disabledButton,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {busy
                    ? 'Please wait…'
                    : mode === 'sign-in'
                      ? 'Sign in'
                      : 'Create account'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
                  setMessage('');
                }}
                style={styles.textButton}
              >
                <Text style={styles.textButtonText}>
                  {mode === 'sign-in'
                    ? 'New here? Create an account'
                    : 'Already registered? Sign in'}
                </Text>
              </Pressable>
            </View>
          )}

          {message.length > 0 && (
            <Text accessibilityRole="alert" style={styles.message}>
              {message}
            </Text>
          )}
          <Text style={styles.privacy}>
            Your precise GPS location is private and is not shown to other
            neighbors.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F7F1',
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 16,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  eyebrow: {
    color: '#48704E',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: '#1C2B21',
    fontSize: 34,
    fontWeight: '800',
    lineHeight: 40,
  },
  subtitle: {
    color: '#536158',
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E7DD',
    borderRadius: 20,
    borderWidth: 1,
    gap: 14,
    padding: 20,
  },
  cardTitle: {
    color: '#1C2B21',
    fontSize: 21,
    fontWeight: '700',
  },
  body: {
    color: '#536158',
    fontSize: 15,
    lineHeight: 22,
  },
  input: {
    backgroundColor: '#FAFBF8',
    borderColor: '#D5DDD3',
    borderRadius: 12,
    borderWidth: 1,
    color: '#1C2B21',
    fontSize: 16,
    minHeight: 50,
    paddingHorizontal: 14,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#315E3C',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  disabledButton: {
    opacity: 0.55,
  },
  textButton: {
    alignItems: 'center',
    padding: 8,
  },
  textButtonText: {
    color: '#315E3C',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  message: {
    color: '#9A3328',
    fontSize: 14,
    lineHeight: 20,
  },
  privacy: {
    color: '#69756C',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});
