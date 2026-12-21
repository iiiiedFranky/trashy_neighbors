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
  normalizeBinColors,
  normalizeBinRules,
  normalizePickupSchedule,
  type BinColors,
  type BinId,
  type BinRules,
  type PickupScheduleEntry,
} from '../../../lib/profile-options';

type LoadedProfileState = {
  userId: string;
  attempt: number;
  ready: boolean;
  availableBins: BinId[];
  needsSpaceBins: BinId[];
  binColors: BinColors;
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

type BinSpaceStatus = 'Needs space' | 'Has space' | 'All set';

function ProfileBinStatus({
  status,
}: {
  status: BinSpaceStatus;
}) {
  return (
    <View
      style={[
        styles.preferenceBinStatus,
        status === 'Needs space'
          ? styles.preferenceBinStatusNeedsSpace
          : status === 'Has space'
            ? styles.preferenceBinStatusHasSpace
            : styles.preferenceBinStatusAllSet,
      ]}
    >
      <Text
        style={[
          styles.preferenceBinStatusText,
          status === 'Needs space'
            ? styles.preferenceBinStatusNeedsSpaceText
            : styles.preferenceBinStatusHasSpaceText,
        ]}
      >
        {status}
      </Text>
    </View>
  );
}

function updateBinList(bins: BinId[], binId: BinId, enabled: boolean) {
  if (enabled) {
    return bins.includes(binId) ? bins : [...bins, binId];
  }
  return bins.filter((id) => id !== binId);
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
  const [binStatusSaving, setBinStatusSaving] = useState(false);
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
  const needsSpaceBins = currentProfile?.needsSpaceBins ?? [];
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
            'available_bins, needs_space_bins, search_radius_miles, enabled_bins, bin_rules, pickup_schedule, bin_colors',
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
              'Profile preference storage is not up to date. Apply the migrations listed in README.md, then try again.',
            );
          }
          throw new Error(
            `Could not load your profile (${error.code}): ${error.message}`,
          );
        }

        if (active) {
          const availableBins = parseAvailableBins(data?.available_bins);
          const needsSpaceBins = parseAvailableBins(
            data?.needs_space_bins,
          ).filter((binId) => !availableBins.includes(binId));
          setLoadedProfile({
            userId: profileUserId,
            attempt: profileLoadAttempt,
            ready: Boolean(data),
            availableBins,
            needsSpaceBins,
            binColors: normalizeBinColors(data?.bin_colors),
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
            needsSpaceBins: [],
            binColors: normalizeBinColors(undefined),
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

  async function updateBinStatus(
    binId: BinId,
    enabled: boolean,
    status: 'available' | 'needsSpace',
  ) {
    const client = supabase;
    if (!client || !userId || !currentProfile) {
      return;
    }

    const nextAvailableBins =
      status === 'available'
        ? updateBinList(currentProfile.availableBins, binId, enabled)
        : enabled
          ? updateBinList(currentProfile.availableBins, binId, false)
          : currentProfile.availableBins;
    const nextNeedsSpaceBins =
      status === 'needsSpace'
        ? updateBinList(currentProfile.needsSpaceBins, binId, enabled)
        : enabled
          ? updateBinList(currentProfile.needsSpaceBins, binId, false)
          : currentProfile.needsSpaceBins;
    const updatedAt = new Date().toISOString();
    const profileUpdate = {
      available_bins: nextAvailableBins,
      needs_space_bins: nextNeedsSpaceBins,
      updated_at: updatedAt,
    };

    setBinStatusSaving(true);
    setMessage('');
    try {
      const { error } = await client
        .from('neighbor_profiles')
        .update(profileUpdate)
        .eq('user_id', userId);

      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.code === '42P01' ||
          error.code === '42703' ||
          error.code === 'PGRST204'
        ) {
          throw new Error(
            'Profile preference storage is not up to date. Apply the migrations listed in README.md, then try again.',
          );
        }
        throw new Error(
          `Could not update bin status (${error.code}): ${error.message}`,
        );
      }

      setLoadedProfile((current) =>
        current?.userId === userId &&
        current.attempt === profileLoadAttempt
          ? {
              ...current,
              availableBins: nextAvailableBins,
              needsSpaceBins: nextNeedsSpaceBins,
            }
          : current,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not update bin status.',
      );
    } finally {
      setBinStatusSaving(false);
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
                    Only one toggle can be on per bin; turning one on turns the
                    other off. Both off shows All set.
                  </Text>

                  <View style={styles.binRow}>
                    {BIN_CATALOG.map((bin) => {
                      const available = availableBins.includes(bin.id);
                      const needsSpace = needsSpaceBins.includes(bin.id);
                      return (
                        <View key={bin.id} style={styles.binCard}>
                          <View style={styles.binCardHeader}>
                            {!available && !needsSpace && (
                              <View style={styles.allSetBadge}>
                                <Text style={styles.allSetCheck}>✓</Text>
                                <Text style={styles.allSetText}>All set</Text>
                              </View>
                            )}
                          </View>
                          <BinIllustration
                            bin={bin}
                            color={profileForDisplay.binColors[bin.id]}
                          />
                          <Text style={styles.binLabel}>{bin.label}</Text>
                          <Switch
                            accessibilityLabel={`Make ${bin.label} bin available`}
                            accessibilityHint="Turning this on turns off the needs-space toggle for this bin."
                            disabled={binStatusSaving}
                            ios_backgroundColor="#AAB6AA"
                            onValueChange={(value) => {
                              void updateBinStatus(bin.id, value, 'available');
                            }}
                            style={styles.binSwitch}
                            thumbColor={available ? '#FFFFFF' : '#F6F7F1'}
                            trackColor={{ false: '#AAB6AA', true: '#315E3C' }}
                            value={available}
                          />
                          <Text style={styles.availabilityStatus}>
                            Needs space
                          </Text>
                          <Switch
                            accessibilityLabel={`Set ${bin.label} bin space status`}
                            accessibilityHint="Turning this on turns off the availability toggle for this bin."
                            disabled={binStatusSaving}
                            ios_backgroundColor="#AAB6AA"
                            onValueChange={(value) => {
                              void updateBinStatus(bin.id, value, 'needsSpace');
                            }}
                            style={styles.binSwitch}
                            thumbColor={needsSpace ? '#FFFFFF' : '#F6F7F1'}
                            trackColor={{ false: '#AAB6AA', true: '#315E3C' }}
                            value={needsSpace}
                          />
                          <Text style={styles.availabilityStatus}>
                            Has Space
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>

                <PickupCalendar
                  binColors={profileForDisplay.binColors}
                  schedule={profileForDisplay.pickupSchedule}
                />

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
                      const needsSpace =
                        profileForDisplay.needsSpaceBins.includes(bin.id);
                      const spaceStatus: BinSpaceStatus = available
                        ? 'Needs space'
                        : needsSpace
                          ? 'Has space'
                          : 'All set';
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
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.preferenceValue,
                                styles.preferenceBinName,
                              ]}
                            >
                              {bin.label}
                            </Text>
                            <ProfileBinStatus
                              status={spaceStatus}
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
  preferenceBinName: {
    flex: 1,
  },
  preferenceBinStatus: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  preferenceBinStatusNeedsSpace: {
    backgroundColor: '#FEF3C7',
  },
  preferenceBinStatusHasSpace: {
    backgroundColor: '#166534',
  },
  preferenceBinStatusAllSet: {
    backgroundColor: '#B42318',
  },
  preferenceBinStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  preferenceBinStatusNeedsSpaceText: {
    color: '#92400E',
  },
  preferenceBinStatusHasSpaceText: {
    color: '#FFFFFF',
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
  binCardHeader: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    height: 16,
    justifyContent: 'flex-end',
  },
  allSetBadge: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  allSetCheck: {
    color: '#315E3C',
    fontSize: 13,
    fontWeight: '800',
  },
  allSetText: {
    color: '#315E3C',
    fontSize: 10,
    fontWeight: '700',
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
