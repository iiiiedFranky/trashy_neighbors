import Slider from '@react-native-community/slider';
import type { Session } from '@supabase/supabase-js';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BinSettings } from '@/components/bin-settings';
import { PickupSchedule } from '@/components/pickup-schedule';
import { RadiusNeighborhoodMap } from '@/components/radius-neighborhood-map';
import {
  BIN_CATALOG,
  DEFAULT_DROPOFF_SCHEDULE,
  DEFAULT_SEARCH_RADIUS_MILES,
  filterDropoffScheduleForPickupSchedule,
  filterPickupFrequencies,
  filterPickupFrequencyStartWeeks,
  getDropoffDaysForPickupSchedule,
  isBinId,
  isValidDropoffSchedule,
  isValidPickupTime,
  MAX_SEARCH_RADIUS_MILES,
  MIN_SEARCH_RADIUS_MILES,
  normalizeBinColors,
  normalizeBinRules,
  normalizeDropoffSchedule,
  normalizePickupSchedule,
  SEARCH_RADIUS_STEP_MILES,
  type BinColor,
  type BinColors,
  type BinId,
  type BinRules,
  type BinRuleSelection,
  type DropoffSchedule,
  type PickupScheduleEntry,
} from '../../lib/profile-options';
import { supabase } from '../../lib/supabase';

function normalizeRadius(value: number) {
  const stepped =
    Math.round(value / SEARCH_RADIUS_STEP_MILES) * SEARCH_RADIUS_STEP_MILES;
  return Number(
    Math.min(
      MAX_SEARCH_RADIUS_MILES,
      Math.max(MIN_SEARCH_RADIUS_MILES, stepped),
    ).toFixed(2),
  );
}

function parseEnabledBins(value: unknown): BinId[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isBinId);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export default function ProfileDetailsScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [settingsLoading, setSettingsLoading] = useState(Boolean(supabase));
  const [saving, setSaving] = useState(false);
  const [radiusMiles, setRadiusMiles] = useState(DEFAULT_SEARCH_RADIUS_MILES);
  const [enabledBins, setEnabledBins] = useState<BinId[]>([]);
  const [binColors, setBinColors] = useState<BinColors>(
    normalizeBinColors(undefined),
  );
  const [binRules, setBinRules] = useState<BinRules>(
    normalizeBinRules(undefined),
  );
  const [pickupSchedule, setPickupSchedule] = useState<PickupScheduleEntry[]>(
    [],
  );
  const [dropoffSchedule, setDropoffSchedule] = useState<DropoffSchedule>(
    DEFAULT_DROPOFF_SCHEDULE,
  );
  const [displayName, setDisplayName] = useState('');
  const [displayNameSaving, setDisplayNameSaving] = useState(false);
  const [displayNameSaved, setDisplayNameSaved] = useState(false);
  const [message, setMessage] = useState('');
  const [profileLoadError, setProfileLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saved, setSaved] = useState(false);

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
      setAuthLoading(false);
      setSettingsLoading(Boolean(nextSession?.user.email_confirmed_at));
    });

    supabase.auth.getSession().then(
      ({ data, error }) => {
        if (!active) {
          return;
        }
        if (error) {
          setMessage('Could not restore your sign-in. Please sign in again.');
        }
        setSession(data.session);
        setAuthLoading(false);
        setSettingsLoading(Boolean(data.session?.user.email_confirmed_at));
      },
      () => {
        if (active) {
          setMessage('Could not restore your sign-in. Please sign in again.');
          setAuthLoading(false);
          setSettingsLoading(false);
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

  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !emailConfirmed) {
      return;
    }

    let active = true;

    async function loadSettings(
      client: NonNullable<typeof supabase>,
    ) {
      try {
        const [locationResult, profileResult, displayNameResult] = await Promise.all([
          client
            .from('account_locations')
            .select('user_id')
            .maybeSingle(),
          client
            .from('neighbor_profiles')
            .select(
              'search_radius_miles, enabled_bins, bin_rules, pickup_schedule, dropoff_schedule, bin_colors',
            )
            .maybeSingle(),
          client
            .from('neighbor_display_names')
            .select('display_name')
            .maybeSingle(),
        ]);

        if (!active) {
          return;
        }
        if (locationResult.error) {
          throw new Error(
            'Could not verify your saved GPS location. Return to location setup and try again.',
          );
        }
        if (!locationResult.data) {
          router.replace('/verify');
          return;
        }
        if (profileResult.error) {
          if (
            profileResult.error.code === 'PGRST205' ||
            profileResult.error.code === '42P01' ||
            profileResult.error.code === '42703' ||
            profileResult.error.code === 'PGRST204'
          ) {
            throw new Error(
              'Profile preferences storage is not up to date. Apply the profile preference migrations listed in README.md, then try again.',
            );
          }
          throw new Error(
            `Could not load your profile preferences (${profileResult.error.code}): ${profileResult.error.message}`,
          );
        }

        const profile = profileResult.data as unknown;
        if (isRecord(profile)) {
          if (
            typeof profile.search_radius_miles === 'number' ||
            typeof profile.search_radius_miles === 'string'
          ) {
            const storedRadius = Number(profile.search_radius_miles);
            if (Number.isFinite(storedRadius)) {
              setRadiusMiles(normalizeRadius(storedRadius));
            }
          }
          const storedEnabledBins = parseEnabledBins(profile.enabled_bins);
          setEnabledBins(storedEnabledBins);
          setBinColors(normalizeBinColors(profile.bin_colors));
          setBinRules(normalizeBinRules(profile.bin_rules));
          const storedPickupSchedule = normalizePickupSchedule(
            profile.pickup_schedule,
          ).map((entry) => {
            const bins = entry.bins.filter((binId) =>
              storedEnabledBins.includes(binId),
            );
            return {
              ...entry,
              bins,
              binFrequencies: filterPickupFrequencies(
                entry.binFrequencies,
                bins,
              ),
              binFrequencyStartWeeks: filterPickupFrequencyStartWeeks(
                entry.binFrequencyStartWeeks,
                bins,
                entry.binFrequencies,
              ),
            };
          });
          setPickupSchedule(storedPickupSchedule);
          setDropoffSchedule(
            filterDropoffScheduleForPickupSchedule(
              normalizeDropoffSchedule(profile.dropoff_schedule),
              storedPickupSchedule,
            ),
          );
        } else {
          setRadiusMiles(DEFAULT_SEARCH_RADIUS_MILES);
          setEnabledBins([]);
          setBinColors(normalizeBinColors(undefined));
          setBinRules(normalizeBinRules(undefined));
          setPickupSchedule([]);
          setDropoffSchedule([...DEFAULT_DROPOFF_SCHEDULE]);
        }
        if (
          !displayNameResult.error &&
          displayNameResult.data &&
          typeof displayNameResult.data.display_name === 'string'
        ) {
          setDisplayName(displayNameResult.data.display_name);
        }
        setProfileLoadError('');
        setMessage('');
        setSaved(false);
      } catch (error) {
        if (active) {
          setProfileLoadError(
            error instanceof Error
              ? error.message
              : 'Could not load your profile preferences.',
          );
        }
      } finally {
        if (active) {
          setSettingsLoading(false);
        }
      }
    }

    void loadSettings(client);
    return () => {
      active = false;
    };
  }, [emailConfirmed, loadAttempt, userId]);

  function retryProfileLoad() {
    setSettingsLoading(true);
    setProfileLoadError('');
    setLoadAttempt((current) => current + 1);
  }

  function toggleBin(binId: BinId) {
    const disabling = enabledBins.includes(binId);
    setSaved(false);
    setEnabledBins((current) =>
      current.includes(binId)
        ? current.filter((id) => id !== binId)
        : [...current, binId],
    );
    if (disabling) {
      setPickupSchedule((current) =>
        current.map((entry) => {
          const bins = entry.bins.filter((id) => id !== binId);
          const binFrequencies = filterPickupFrequencies(
            entry.binFrequencies,
            bins,
          );
          return {
            ...entry,
            bins,
            binFrequencies,
            binFrequencyStartWeeks: filterPickupFrequencyStartWeeks(
              entry.binFrequencyStartWeeks,
              bins,
              binFrequencies,
            ),
          };
        }),
      );
    }
  }

  function updateBinRules(binId: BinId, selection: BinRuleSelection) {
    setSaved(false);
    setBinRules((current) => ({ ...current, [binId]: selection }));
  }

  function updateBinColor(binId: BinId, color: BinColor) {
    setSaved(false);
    setBinColors((current) => ({ ...current, [binId]: color }));
  }

  function updatePickupSchedule(schedule: PickupScheduleEntry[]) {
    setSaved(false);
    setPickupSchedule(schedule);
    setDropoffSchedule((current) =>
      filterDropoffScheduleForPickupSchedule(current, schedule),
    );
  }

  function updateDropoffSchedule(schedule: DropoffSchedule) {
    setSaved(false);
    setDropoffSchedule(
      filterDropoffScheduleForPickupSchedule(schedule, pickupSchedule),
    );
  }

  const hasCompleteBinSelections =
    enabledBins.length > 0 &&
    enabledBins.every((binId) => binRules[binId].accepted.length > 0);
  const hasCompletePickupSchedule =
    pickupSchedule.length > 0 &&
    pickupSchedule.every(
      (entry) =>
        entry.bins.length > 0 &&
        entry.bins.every((binId) => enabledBins.includes(binId)) &&
        isValidPickupTime(entry.time) &&
        entry.bins.every(
          (binId) => entry.binFrequencies[binId] !== undefined,
        ),
    );
  const eligibleDropoffDays = new Set(
    getDropoffDaysForPickupSchedule(pickupSchedule),
  );
  const hasValidDropoffSchedule =
    dropoffSchedule.every((window) => eligibleDropoffDays.has(window.day)) &&
    isValidDropoffSchedule(dropoffSchedule);
  const canSave =
    hasCompleteBinSelections &&
    hasCompletePickupSchedule &&
    hasValidDropoffSchedule &&
    !saving;

  async function saveDisplayName() {
    if (!supabase || !session) return;
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setMessage('Display name must be at least 2 characters.');
      return;
    }
    if (trimmed.length > 40) {
      setMessage('Display name must be 40 characters or fewer.');
      return;
    }
    setDisplayNameSaving(true);
    setMessage('');
    setDisplayNameSaved(false);
    try {
      const { error } = await supabase
        .from('neighbor_display_names')
        .upsert(
          { user_id: session.user.id, display_name: trimmed, updated_at: new Date().toISOString() },
          { onConflict: 'user_id' },
        );
      if (error) throw new Error(`Could not save display name (${error.code}): ${error.message}`);
      setDisplayName(trimmed);
      setDisplayNameSaved(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save display name.');
    } finally {
      setDisplayNameSaving(false);
    }
  }

  async function saveProfile() {
    if (!supabase || !session) {
      return;
    }
    if (!session.user.email_confirmed_at) {
      setMessage('Confirm your email before saving profile preferences.');
      return;
    }
    if (enabledBins.length === 0) {
      setMessage('Choose at least one bin type available at your location.');
      return;
    }
    const binWithoutAcceptedItems = BIN_CATALOG.find(
      (bin) =>
        enabledBins.includes(bin.id) &&
        binRules[bin.id].accepted.length === 0,
    );
    if (binWithoutAcceptedItems) {
      setMessage(
        `Choose at least one accepted item for your ${binWithoutAcceptedItems.label.toLowerCase()} bin.`,
      );
      return;
    }
    if (!hasCompletePickupSchedule) {
      setMessage(
        'Select a pickup frequency for each selected bin on every pickup day, along with a valid time.',
      );
      return;
    }
    if (!hasValidDropoffSchedule) {
      setMessage("Set each selected drop-off day's end time later than its start time.");
      return;
    }

    setSaving(true);
    setMessage('');
    setSaved(false);
    try {
      const { error } = await supabase.from('neighbor_profiles').upsert(
        {
          user_id: session.user.id,
          search_radius_miles: radiusMiles,
          enabled_bins: enabledBins,
          bin_colors: binColors,
          bin_rules: binRules,
          pickup_schedule: pickupSchedule,
          dropoff_schedule: dropoffSchedule,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.code === '42P01' ||
          error.code === '42703' ||
          error.code === 'PGRST204'
        ) {
          throw new Error(
            'Profile preferences storage is not up to date. Apply the profile preference migrations listed in README.md, then try again.',
          );
        }
        throw new Error(
          `Could not save your profile preferences (${error.code}): ${error.message}`,
        );
      }

      setSaved(true);
      router.replace('/(tabs)');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not save your profile preferences.',
      );
    } finally {
      setSaving(false);
    }
  }

  const ready = !authLoading && !settingsLoading;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>PROFILE SETUP</Text>
        <Text style={styles.title}>Set your neighborhood preferences</Text>
        <Text style={styles.subtitle}>
          Choose how far you want to look and tell neighbors which materials
          your available bins accept.
        </Text>

        {!supabase ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Supabase setup required</Text>
            <Text style={styles.body}>
              Configure the Supabase project in your local .env file.
            </Text>
          </View>
        ) : !ready ? (
          <Text style={styles.body}>Loading your profile settings…</Text>
        ) : !session ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sign in to continue</Text>
            <Text style={styles.body}>
              Sign in with a confirmed email and saved GPS location to set up
              your profile.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/create-profile')}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Go to sign in</Text>
            </Pressable>
          </View>
        ) : !emailConfirmed ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Confirm your email first</Text>
            <Text style={styles.body}>
              Confirm your email, then sign in again before setting profile
              preferences.
            </Text>
          </View>
        ) : profileLoadError.length > 0 ? (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={styles.message}>
              {profileLoadError}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={retryProfileLoad}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Your display name</Text>
              <Text style={styles.body}>
                This name is shown to neighbors you are matched with for bin
                space. It is not visible to anyone else.
              </Text>
              <TextInput
                accessibilityLabel="Display name"
                autoCapitalize="words"
                autoCorrect={false}
                editable={!displayNameSaving}
                maxLength={40}
                onChangeText={(text) => {
                  setDisplayName(text);
                  setDisplayNameSaved(false);
                }}
                placeholder="Your name"
                returnKeyType="done"
                style={styles.textInput}
                value={displayName}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: displayNameSaving || displayName.trim().length < 2 }}
                disabled={displayNameSaving || displayName.trim().length < 2}
                onPress={saveDisplayName}
                style={[
                  styles.secondaryButton,
                  (displayNameSaving || displayName.trim().length < 2) && styles.disabledButton,
                ]}
              >
                <Text style={styles.secondaryButtonText}>
                  {displayNameSaving ? 'Saving…' : 'Save display name'}
                </Text>
              </Pressable>
              {displayNameSaved && (
                <Text style={styles.success}>Display name saved.</Text>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Your search radius</Text>
              <Text style={styles.radiusValue}>
                {radiusMiles.toFixed(2)} miles
              </Text>
              <RadiusNeighborhoodMap radiusMiles={radiusMiles} />
              <Slider
                accessibilityLabel="Maximum distance to look for neighbors"
                accessibilityValue={{
                  min: MIN_SEARCH_RADIUS_MILES,
                  max: MAX_SEARCH_RADIUS_MILES,
                  now: radiusMiles,
                }}
                maximumTrackTintColor="#D6DED3"
                maximumValue={MAX_SEARCH_RADIUS_MILES}
                minimumTrackTintColor="#315E3C"
                minimumValue={MIN_SEARCH_RADIUS_MILES}
                onValueChange={(value) => {
                  setRadiusMiles(normalizeRadius(value));
                  setSaved(false);
                }}
                step={SEARCH_RADIUS_STEP_MILES}
                style={styles.slider}
                thumbTintColor="#315E3C"
                value={radiusMiles}
              />
              <View style={styles.radiusLabels}>
                <Text style={styles.radiusLabel}>
                  {MIN_SEARCH_RADIUS_MILES.toFixed(2)} mi
                </Text>
                <Text style={styles.radiusLabel}>
                  {MAX_SEARCH_RADIUS_MILES.toFixed(2)} mi
                </Text>
              </View>
              <Text style={styles.helper}>
                The house markers are illustrative and do not show actual
                neighbors.
              </Text>
            </View>

            <View style={styles.sectionHeading}>
              <Text style={styles.cardTitle}>Bins available at your location</Text>
              <Text style={styles.body}>
                Select each bin you can share. Choose accepted items for every
                bin you enable.
              </Text>
            </View>

            {BIN_CATALOG.map((bin) => (
              <BinSettings
                key={bin.id}
                bin={bin}
                enabled={enabledBins.includes(bin.id)}
                selection={binRules[bin.id]}
                onToggleEnabled={() => toggleBin(bin.id)}
                onSelectionChange={(selection) =>
                  updateBinRules(bin.id, selection)
                }
              />
            ))}

            <PickupSchedule
              binColors={binColors}
              dropoffSchedule={dropoffSchedule}
              enabledBins={enabledBins}
              onChange={updatePickupSchedule}
              onBinColorChange={updateBinColor}
              onDropoffScheduleChange={updateDropoffSchedule}
              schedule={pickupSchedule}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSave }}
              disabled={!canSave}
              onPress={saveProfile}
              style={[
                styles.primaryButton,
                !canSave && styles.disabledButton,
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {saving ? 'Saving profile…' : 'Save profile preferences'}
              </Text>
            </Pressable>
            {!canSave && !saving && (
              <Text style={styles.helper}>
                Choose at least one bin and an accepted item for each selected
                bin, then choose at least one pickup bin, a time, and a
                frequency for each selected bin on every pickup day. Each
                selected drop-off day also needs an end time after its start.
              </Text>
            )}
            {saved && (
              <Text style={styles.success}>
                Your profile preferences have been saved.
              </Text>
            )}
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
    backgroundColor: '#F6F7F1',
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 16,
    maxWidth: 600,
    padding: 24,
    width: '100%',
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
    gap: 14,
    padding: 20,
  },
  cardTitle: {
    color: '#1C2B21',
    fontSize: 19,
    fontWeight: '700',
  },
  body: {
    color: '#536158',
    fontSize: 14,
    lineHeight: 21,
  },
  radiusValue: {
    color: '#315E3C',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  slider: {
    height: 40,
    width: '100%',
  },
  radiusLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  radiusLabel: {
    color: '#69756C',
    fontSize: 12,
  },
  helper: {
    color: '#69756C',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  sectionHeading: {
    gap: 6,
    paddingTop: 8,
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
  success: {
    color: '#315E3C',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    textAlign: 'center',
  },
  message: {
    color: '#9A3328',
    fontSize: 14,
    lineHeight: 20,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderColor: '#C9D3C8',
    borderRadius: 10,
    borderWidth: 1,
    color: '#1C2B21',
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 14,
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
});
