import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '../../../lib/supabase';

export default function HomeTab() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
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
          setMessage('Could not restore your sign-in. Please try again.');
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

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>TRASHY NEIGHBORS</Text>
        <Text style={styles.title}>Welcome to your neighborhood.</Text>
        {!supabase ? (
          <Text style={styles.body}>Connect Supabase to continue.</Text>
        ) : loading ? (
          <Text style={styles.body}>Loading your account…</Text>
        ) : session ? (
          <>
            <Text style={styles.body}>
              Confirm your email and save your current GPS location to finish
              setting up your profile. Identity verification is planned for a
              future release.
            </Text>
            <Link href="/verify" asChild>
              <Pressable
                accessibilityRole="button"
                style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>
                  Set up your profile
                </Text>
              </Pressable>
            </Link>
            <Pressable
              accessibilityRole="button"
              onPress={async () => {
                if (!supabase) {
                  return;
                }
                const { error } = await supabase.auth.signOut();
                if (error) {
                  setMessage(error.message);
                }
              }}
              style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Sign out</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.body}>Create a profile or sign in to continue.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/create-profile')}
              style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Create a profile</Text>
            </Pressable>
          </>
        )}
        {message.length > 0 && (
          <Text accessibilityRole="alert" style={styles.message}>
            {message}
          </Text>
        )}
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
    gap: 18,
    padding: 24,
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
    fontSize: 30,
    fontWeight: '800',
  },
  body: {
    color: '#536158',
    fontSize: 16,
    lineHeight: 24,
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
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: '#315E3C',
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 48,
  },
  secondaryButtonText: {
    color: '#315E3C',
    fontSize: 14,
    fontWeight: '700',
  },
  message: {
    color: '#9A3328',
    fontSize: 14,
    lineHeight: 20,
  },
});
