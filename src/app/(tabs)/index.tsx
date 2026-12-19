import { Link, router, useIsFocused } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';

import { BinIllustration } from '@/components/bin-illustration';
import { PickupCalendar } from '@/components/pickup-calendar';
import { supabase } from '../../../lib/supabase';
import {
  BIN_CATALOG,
  PICKUP_DAYS,
  PICKUP_DAY_LABELS,
  PICKUP_FREQUENCY_LABELS,
  isBinId,
  normalizeBinRules,
  normalizePickupSchedule,
  type BinId,
  type BinRules,
  type PickupScheduleEntry,
} from '../../../lib/profile-options';

type LoadedProfileState = {
  userId: string;
  attempt: number;
  ready: boolean;
  availableBins: BinId[];
  searchRadiusMiles: number | null;
  enabledBins: BinId[];
  binRules: BinRules;
  pickupSchedule: PickupScheduleEntry[];
  error: string;
};

function parseAvailableBins(value: unknown): BinId[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return [...new Set(value.filter(isBinId))];
}

function parseSearchRadius(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') {
    return null;
  }
  const radius = Number(value);
  return Number.isFinite(radius) ? radius : null;
}

export default function HomeTab() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [message, setMessage] = useState('');
  const [profileLoadAttempt, setProfileLoadAttempt] = useState(0);
  const [loadedProfile, setLoadedProfile] =
    useState<LoadedProfileState | null>(null);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const isFocused = useIsFocused();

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

  const userId = session?.user.id;
  const emailConfirmed = Boolean(session?.user.email_confirmed_at);
  const currentProfile =
    loadedProfile !== null &&
    loadedProfile.userId === userId &&
    loadedProfile.attempt === profileLoadAttempt
      ? loadedProfile
      : null;
  const profileLoading =
    isFocused && Boolean(userId && emailConfirmed && !currentProfile);
  const profileForDisplay =
    currentProfile?.ready === true ? currentProfile : null;
  const profileLoadError = currentProfile?.error ?? '';
  const availableBins = currentProfile?.availableBins ?? [];
  const orderedPickupSchedule = currentProfile
    ? PICKUP_DAYS.flatMap((day) => {
        const entry = currentProfile.pickupSchedule.find(
          (item) => item.day === day,
        );
        return entry ? [entry] : [];
      })
    : [];

  useEffect(() => {
    const client = supabase;
    if (!isFocused || !client || !userId || !emailConfirmed) {
      return;
    }

    let active = true;
    const profileClient = client;
    const profileUserId = userId;

    async function loadProfile() {
      try {
        const { data, error } = await profileClient
          .from('neighbor_profiles')
          .select(
            'available_bins, search_radius_miles, enabled_bins, bin_rules, pickup_schedule',
          )
          .maybeSingle();

        if (error) {
          if (
            error.code === 'PGRST205' ||
            error.code === '42P01' ||
            error.code === '42703' ||
            error.code === 'PGRST204'
          ) {
            throw new Error(
                'Per-bin availability storage is not set up yet. Apply the individual bin availability migration in Supabase, then try again.',
            );
          }
          throw new Error(
            `Could not load your profile (${error.code}): ${error.message}`,
          );
        }

        if (active) {
          setLoadedProfile({
            userId: profileUserId,
            attempt: profileLoadAttempt,
            ready: Boolean(data),
            availableBins: parseAvailableBins(data?.available_bins),
            searchRadiusMiles: parseSearchRadius(
              data?.search_radius_miles,
            ),
            enabledBins: parseAvailableBins(data?.enabled_bins),
            binRules: normalizeBinRules(data?.bin_rules),
            pickupSchedule: normalizePickupSchedule(data?.pickup_schedule),
            error: '',
          });
        }
      } catch (error) {
        if (active) {
          setLoadedProfile({
            userId: profileUserId,
            attempt: profileLoadAttempt,
            ready: false,
            availableBins: [],
            searchRadiusMiles: null,
            enabledBins: [],
            binRules: normalizeBinRules(undefined),
            pickupSchedule: [],
            error:
              error instanceof Error
                ? error.message
                : 'Could not load your profile.',
          });
        }
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [emailConfirmed, isFocused, profileLoadAttempt, userId]);

  async function updateBinAvailability(binId: BinId, available: boolean) {
    const client = supabase;
    if (!client || !userId || !currentProfile) {
      return;
    }

    const nextAvailableBins = available
      ? [...currentProfile.availableBins, binId]
      : currentProfile.availableBins.filter((id) => id !== binId);

    setAvailabilitySaving(true);
    setMessage('');
    try {
      const { error } = await client
        .from('neighbor_profiles')
        .update({
          available_bins: nextAvailableBins,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId);

      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.code === '42P01' ||
          error.code === '42703' ||
          error.code === 'PGRST204'
        ) {
          throw new Error(
          'Per-bin availability storage is not set up yet. Apply the individual bin availability migration in Supabase, then try again.',
          );
        }
        throw new Error(
          `Could not update bin availability (${error.code}): ${error.message}`,
        );
      }

      setLoadedProfile((current) =>
        current?.userId === userId &&
        current.attempt === profileLoadAttempt
          ? { ...current, availableBins: nextAvailableBins }
          : current,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not update bin availability.',
      );
    } finally {
      setAvailabilitySaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>TRASHY NEIGHBORS</Text>
        <Text style={styles.title}>Welcome to your neighborhood.</Text>
        {!supabase ? (
          <Text style={styles.body}>Connect Supabase to continue.</Text>
        ) : loading ? (
          <Text style={styles.body}>Loading your account…</Text>
        ) : session ? (
          <>
            {!emailConfirmed ? (
              <>
                <Text style={styles.body}>
                  Confirm your email, then save your current GPS location and
                  set up your profile. Identity verification is planned for a
                  future release.
                </Text>
                <Link href="/verify" asChild>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>
                      Set up your profile
                    </Text>
                  </Pressable>
                </Link>
              </>
            ) : profileLoading ? (
              <Text style={styles.body}>Loading your profile…</Text>
            ) : profileLoadError.length > 0 ? (
              <View style={styles.card}>
                <Text accessibilityRole="alert" style={styles.message}>
                  {profileLoadError}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setProfileLoadAttempt((attempt) => attempt + 1)
                  }
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>Try again</Text>
                </Pressable>
              </View>
            ) : profileForDisplay ? (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Your neighborhood bins</Text>
                  <Text style={styles.body}>
                    Available means the bin has space; unavailable means it
                    needs space. Both toggles stay in sync.
                  </Text>

                  <View style={styles.binRow}>
                    {BIN_CATALOG.map((bin) => {
                      const available = availableBins.includes(bin.id);
                      return (
                        <View key={bin.id} style={styles.binCard}>
                          <BinIllustration bin={bin} />
                          <Text style={styles.binLabel}>{bin.label}</Text>
                          <Switch
                            accessibilityLabel={`Make ${bin.label} bin available`}
                            accessibilityHint={`Controls availability of the ${bin.label.toLowerCase()} bin only. Has space and needs space status are synced with this switch.`}
                            disabled={availabilitySaving}
                            ios_backgroundColor="#AAB6AA"
                            onValueChange={(value) => {
                              void updateBinAvailability(bin.id, value);
                            }}
                            style={styles.binSwitch}
                            thumbColor={available ? '#FFFFFF' : '#F6F7F1'}
                            trackColor={{ false: '#AAB6AA', true: '#315E3C' }}
                            value={available}
                          />
                          <Text style={styles.availabilityStatus}>
                            {availabilitySaving
                              ? 'Saving…'
                              : available
                                ? 'Available'
                                : 'Unavailable'}
                          </Text>
                          <Switch
                            accessibilityLabel={`Set ${bin.label} bin space status`}
                            accessibilityHint="On means Needs space and marks this bin unavailable. Off means Has space and marks it available."
                            disabled={availabilitySaving}
                            ios_backgroundColor="#AAB6AA"
                            onValueChange={(value) => {
                              void updateBinAvailability(bin.id, !value);
                            }}
                            style={styles.binSwitch}
                            thumbColor={available ? '#F6F7F1' : '#FFFFFF'}
                            trackColor={{ false: '#AAB6AA', true: '#315E3C' }}
                            value={!available}
                          />
                          <Text style={styles.availabilityStatus}>
                            {availabilitySaving
                              ? 'Saving…'
                              : available
                                ? 'Has space'
                                : 'Needs space'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>

                <PickupCalendar schedule={profileForDisplay.pickupSchedule} />

                <View style={styles.card}>
                  <View style={styles.preferencesHeader}>
                    <Text style={styles.cardTitle}>
                      Your profile preferences
                    </Text>
                    <Pressable
                      accessibilityHint="Opens your profile preferences so you can edit them."
                      accessibilityLabel="Edit profile preferences"
                      accessibilityRole="button"
                      hitSlop={8}
                      onPress={() => router.push('/profile-details')}
                      style={styles.settingsButton}
                    >
                      <SymbolView
                        name={{
                          ios: 'gearshape.fill',
                          android: 'settings',
                          web: 'settings',
                        }}
                        size={21}
                        tintColor="#315E3C"
                      />
                    </Pressable>
                  </View>

                  <View style={styles.preferenceGroup}>
                    <Text style={styles.preferenceLabel}>Search radius</Text>
                    <Text style={styles.preferenceValue}>
                      {profileForDisplay.searchRadiusMiles === null
                        ? 'Not set'
                        : `${profileForDisplay.searchRadiusMiles.toFixed(2)} miles`}
                    </Text>
                  </View>

                  <View style={styles.preferenceGroup}>
                    <Text style={styles.preferenceLabel}>
                      Bin types and accepted items
                    </Text>
                    {BIN_CATALOG.map((bin) => {
                      const enabledInPreferences =
                        profileForDisplay.enabledBins.includes(bin.id);
                      const available = profileForDisplay.availableBins.includes(
                        bin.id,
                      );
                      const acceptedItems = bin.acceptedItems
                        .filter((item) =>
                          profileForDisplay.binRules[bin.id].accepted.includes(
                            item.id,
                          ),
                        )
                        .map((item) => item.label);
                      return (
                        <View key={bin.id} style={styles.preferenceDetail}>
                          <View style={styles.preferenceBinHeading}>
                            <Text style={styles.preferenceValue}>
                              {bin.label}
                            </Text>
                            <View
                              accessibilityLabel={`${bin.label} bin ${available ? 'available' : 'unavailable'}`}
                              accessibilityRole="image"
                              style={[
                                styles.availabilityIndicator,
                                available
                                  ? styles.availabilityIndicatorOn
                                  : styles.availabilityIndicatorOff,
                              ]}
                            />
                          </View>
                          <Text style={styles.preferenceText}>
                            {!enabledInPreferences
                              ? 'Not enabled in profile preferences.'
                              : acceptedItems.length > 0
                                ? acceptedItems.join(', ')
                                : 'No accepted items selected.'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  <View style={styles.preferenceGroup}>
                    <Text style={styles.preferenceLabel}>
                      Weekly pickup schedule
                    </Text>
                    {orderedPickupSchedule.map((entry) => (
                      <View key={entry.day} style={styles.preferenceDetail}>
                        <Text style={styles.preferenceValue}>
                          {PICKUP_DAY_LABELS[entry.day]} ·{' '}
                          {entry.time || 'Time not set'}
                        </Text>
                        <Text style={styles.preferenceText}>
                          {entry.bins.length > 0
                            ? BIN_CATALOG.filter((bin) =>
                                entry.bins.includes(bin.id),
                              )
                              .map((bin) => {
                                const frequency =
                                  entry.binFrequencies[bin.id];
                                return `${bin.label} — ${
                                  frequency
                                    ? PICKUP_FREQUENCY_LABELS[frequency]
                                    : 'Frequency not set'
                                }`;
                              })
                                .join(', ')
                            : 'No bins selected.'}
                        </Text>
                      </View>
                    ))}
                    {orderedPickupSchedule.length === 0 && (
                      <Text style={styles.preferenceText}>
                        No pickup days set.
                      </Text>
                    )}
                  </View>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.body}>
                  Finish setting up your profile to manage bin availability.
                </Text>
                <Link href="/verify" asChild>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>
                      Continue profile setup
                    </Text>
                  </Pressable>
                </Link>
              </>
            )}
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F7F1',
  },
  content: {
    alignSelf: 'center',
    gap: 18,
    padding: 24,
    width: '100%',
    maxWidth: 560,
    flexGrow: 1,
    justifyContent: 'center',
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
    fontSize: 21,
    fontWeight: '700',
  },
  preferencesHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  settingsButton: {
    alignItems: 'center',
    borderColor: '#D6DED3',
    borderRadius: 10,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  preferenceGroup: {
    gap: 6,
  },
  preferenceDetail: {
    gap: 2,
    paddingLeft: 8,
  },
  preferenceBinHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  availabilityIndicator: {
    borderRadius: 6,
    borderWidth: 1,
    height: 12,
    width: 12,
  },
  availabilityIndicatorOn: {
    backgroundColor: '#35A853',
    borderColor: '#24763A',
    elevation: 3,
    shadowColor: '#35A853',
    shadowOpacity: 0.8,
    shadowRadius: 5,
  },
  availabilityIndicatorOff: {
    backgroundColor: '#AAB6AA',
    borderColor: '#879187',
  },
  preferenceLabel: {
    color: '#536158',
    fontSize: 14,
    fontWeight: '700',
  },
  preferenceValue: {
    color: '#1C2B21',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  preferenceText: {
    color: '#536158',
    fontSize: 13,
    lineHeight: 19,
  },
  binRow: {
    flexDirection: 'row',
    gap: 8,
  },
  binCard: {
    alignItems: 'center',
    backgroundColor: '#F6F7F1',
    borderRadius: 14,
    flex: 1,
    gap: 10,
    justifyContent: 'center',
    minHeight: 174,
    padding: 8,
  },
  binLabel: {
    color: '#1C2B21',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  binSwitch: {
    alignSelf: 'center',
    height: 32,
    width: 52,
  },
  availabilityStatus: {
    color: '#536158',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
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
