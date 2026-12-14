import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Location from 'expo-location';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '../../../lib/supabase';

type IdentityStatus = 'not_started' | 'pending' | 'verified' | 'needs_retry';
type ResidenceStatus = 'not_verified' | 'pending' | 'verified';
type LocationStatus = 'not_started' | 'captured';

const STRIPE_IDENTITY_ENABLED = false;

export default function VerifyScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [identityStatus, setIdentityStatus] =
    useState<IdentityStatus>('not_started');
  const [residenceStatus, setResidenceStatus] =
    useState<ResidenceStatus>('not_verified');
  const [locationStatus, setLocationStatus] =
    useState<LocationStatus>('not_started');
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [busy, setBusy] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refreshStatus = useCallback(async () => {
    if (!supabase) {
      return;
    }

    try {
      const [identityResult, locationResult] = await Promise.all([
        supabase
          .from('identity_verifications')
          .select('identity_status, residence_status')
          .maybeSingle(),
        supabase.from('account_locations').select('accuracy_meters').maybeSingle(),
      ]);

      if (identityResult.error) {
        setMessage('Could not load verification status. Please try again.');
        setIdentityStatus('not_started');
        setResidenceStatus('not_verified');
      } else if (identityResult.data) {
        if (
          identityResult.data.identity_status === 'not_started' ||
          identityResult.data.identity_status === 'pending' ||
          identityResult.data.identity_status === 'verified' ||
          identityResult.data.identity_status === 'needs_retry'
        ) {
          setIdentityStatus(identityResult.data.identity_status);
        }
        if (
          identityResult.data.residence_status === 'not_verified' ||
          identityResult.data.residence_status === 'pending' ||
          identityResult.data.residence_status === 'verified'
        ) {
          setResidenceStatus(identityResult.data.residence_status);
        }
      } else {
        setIdentityStatus('not_started');
        setResidenceStatus('not_verified');
      }

      if (locationResult.error) {
        setMessage('Could not load your saved location. Please try again.');
        return;
      }

      if (locationResult.data) {
        setLocationStatus('captured');
        setLocationAccuracy(locationResult.data.accuracy_meters);
      } else {
        setLocationStatus('not_started');
        setLocationAccuracy(null);
      }
    } catch {
      setMessage('Could not load your verification status. Please try again.');
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) {
        return;
      }
      setSession(nextSession);
      setLoading(false);
      if (nextSession) {
        void refreshStatus();
      } else {
        setIdentityStatus('not_started');
        setResidenceStatus('not_verified');
        setLocationStatus('not_started');
        setLocationAccuracy(null);
      }
    });

    supabase.auth.getSession().then(
      async ({ data, error }) => {
        if (!active) {
          return;
        }
        if (error) {
          setMessage('Could not restore your sign-in. Please sign in again.');
          setLoading(false);
          return;
        }

        setSession(data.session);
        setLoading(false);
        if (data.session) void refreshStatus();
      },
      () => {
        if (active) {
          setMessage('Could not restore your sign-in. Please sign in again.');
          setLoading(false);
        }
      },
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [refreshStatus]);

  async function captureLocation() {
    if (!supabase || !session) {
      return;
    }

    setLocationBusy(true);
    setMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setMessage(
          'Location permission is needed to save your current profile location.',
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { error } = await supabase.from('account_locations').upsert(
        {
          user_id: session.user.id,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy_meters: position.coords.accuracy,
          captured_at: new Date(position.timestamp).toISOString(),
        },
        { onConflict: 'user_id' },
      );

      if (error) {
        if (error.code === 'PGRST205' || error.code === '42P01') {
          throw new Error(
            'GPS location storage is not set up yet. Apply the account GPS locations migration in Supabase, then try again.',
          );
        }
        if (error.code === '42501') {
          throw new Error(
            'Supabase blocked this location save. Check the account_locations permissions and row-level security policy.',
          );
        }
        throw new Error(
          `Could not save your location (${error.code}): ${error.message}`,
        );
      }

      setLocationStatus('captured');
      setLocationAccuracy(position.coords.accuracy);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not get your current location. Please try again.',
      );
    } finally {
      setLocationBusy(false);
    }
  }

  async function startVerification() {
    if (!supabase || !session) {
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.functions.invoke(
        'start-stripe-identity',
        {
          method: 'POST',
        },
      );

      if (error) {
        throw new Error(error.message);
      }

      if (data?.identityStatus === 'verified') {
        setIdentityStatus('verified');
        return;
      }

      if (typeof data?.url !== 'string') {
        await refreshStatus();
        setMessage(
          'Verification is processing. Check your status again shortly.',
        );
        return;
      }

      await WebBrowser.openBrowserAsync(data.url);
      await refreshStatus();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not start verification.',
      );
    } finally {
      setBusy(false);
    }
  }

  const identityLabel: Record<IdentityStatus, string> = {
    not_started: 'Not started',
    pending: 'In progress',
    verified: 'Verified',
    needs_retry: 'Action required',
  };
  const residenceLabel: Record<ResidenceStatus, string> = {
    not_verified: 'Not verified',
    pending: 'In progress',
    verified: 'Verified',
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>ACCOUNT SAFETY</Text>
        <Text style={styles.title}>Set your profile location</Text>
        <Text style={styles.subtitle}>
          Choose a location check now. You can use GPS to save your current
          device location. Stripe identity verification will be available later.
        </Text>

        {!supabase ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Supabase setup required</Text>
            <Text style={styles.body}>
              Configure the Supabase project in your local .env file.
            </Text>
          </View>
        ) : loading ? (
          <Text style={styles.body}>Loading your verification status…</Text>
        ) : !session ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sign in to continue</Text>
            <Text style={styles.body}>
              Identity checks are linked securely to your account.
            </Text>
            <Pressable
              onPress={() => router.replace('/')}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Go to sign in</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>GPS location check</Text>
              <Text style={styles.body}>
                Save a one-time GPS location to your account. Your precise
                coordinates are private and are not shown to other neighbors.
                GPS only indicates where your device was; it does not prove
                identity or residence.
              </Text>
              <StatusRow
                label="Profile location"
                value={
                  locationStatus === 'captured'
                    ? locationAccuracy === null
                      ? 'Saved'
                      : `Saved (±${Math.round(locationAccuracy)} m)`
                    : 'Not set'
                }
              />
              <Pressable
                accessibilityRole="button"
                disabled={locationBusy}
                onPress={captureLocation}
                style={[
                  styles.primaryButton,
                  locationBusy && styles.disabledButton,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {locationBusy
                    ? 'Getting your location…'
                    : locationStatus === 'captured'
                      ? 'Update GPS location'
                      : 'Use my current location'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Stripe Identity</Text>
              <Text style={styles.body}>
                Government ID and selfie verification is planned for a future
                release. It is not available yet.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: !STRIPE_IDENTITY_ENABLED || busy,
                }}
                disabled={!STRIPE_IDENTITY_ENABLED || busy}
                onPress={startVerification}
                style={[
                  styles.secondaryButton,
                  !STRIPE_IDENTITY_ENABLED && styles.disabledButton,
                ]}
              >
                <Text style={styles.disabledButtonText}>
                  {busy
                    ? 'Opening secure verification…'
                    : 'Verify with Stripe — coming later'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Verification status</Text>
              <StatusRow
                label="Identity check"
                value={identityLabel[identityStatus]}
              />
              <StatusRow
                label="Residence check"
                value={residenceLabel[residenceStatus]}
              />
              <Text style={styles.body}>
                GPS location is separate from identity or residence
                verification. Saving a location does not mark either as
                verified.
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={locationBusy}
                onPress={refreshStatus}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Refresh status</Text>
              </Pressable>
            </View>
            <Text style={styles.privacy}>
              Your exact address and verification documents are not shown to
              other neighbors.
            </Text>
          </>
        )}

        {message.length > 0 && (
          <Text accessibilityRole="alert" style={styles.message}>
            {message}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statusRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Text style={styles.statusValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F7F1',
  },
  content: {
    flexGrow: 1,
    gap: 16,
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
  subtitle: {
    color: '#536158',
    fontSize: 15,
    lineHeight: 23,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E7DD',
    borderRadius: 20,
    borderWidth: 1,
    gap: 16,
    padding: 20,
  },
  cardTitle: {
    color: '#1C2B21',
    fontSize: 20,
    fontWeight: '700',
  },
  body: {
    color: '#536158',
    fontSize: 14,
    lineHeight: 21,
  },
  statusRow: {
    alignItems: 'center',
    borderBottomColor: '#E8ECE5',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 12,
  },
  statusLabel: {
    color: '#536158',
    fontSize: 15,
  },
  statusValue: {
    color: '#1C2B21',
    fontSize: 14,
    fontWeight: '700',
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
  disabledButtonText: {
    color: '#69756C',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  privacy: {
    color: '#69756C',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  message: {
    color: '#9A3328',
    fontSize: 14,
    lineHeight: 20,
  },
});
