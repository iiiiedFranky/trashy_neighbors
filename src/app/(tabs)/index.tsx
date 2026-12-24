import type { Session } from '@supabase/supabase-js';
import { Link, router, useIsFocused } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BinIllustration } from '@/components/bin-illustration';
import { PickupCalendar } from '@/components/pickup-calendar';
import {
  BIN_CATALOG,
  PICKUP_DAYS,
  PICKUP_DAY_LABELS,
  PICKUP_FREQUENCY_LABELS,
  formatDropoffTime,
  isBinId,
  isPickupDay,
  normalizeBinColors,
  normalizeBinRules,
  normalizeDropoffSchedule,
  normalizePickupSchedule,
  type BinColors,
  type BinId,
  type BinRules,
  type DropoffSchedule,
  type PickupDay,
  type PickupScheduleEntry,
} from '../../../lib/profile-options';
import { supabase } from '../../../lib/supabase';

type NearbyDropoffAvailability = {
  day: PickupDay;
  startMinute: number;
  endMinute: number;
  neighborCount: number;
};

type BinSpaceMatch = {
  binId: BinId;
  matchType: 'exact' | 'split';
  neederId: string;
  neederName: string | null;
  neederBagCount: number;
  providerAId: string;
  providerAName: string | null;
  providerABags: number;
  providerADistMiles: number;
  providerBId: string | null;
  providerBName: string | null;
  providerBBags: number | null;
  providerBDistMiles: number | null;
};

type LoadedProfileState = {
  userId: string;
  attempt: number;
  ready: boolean;
  availableBins: BinId[];
  needsSpaceBins: BinId[];
  binColors: BinColors;
  hasSpaceBagCounts: Partial<Record<BinId, number>>;
  needSpaceBagCounts: Partial<Record<BinId, number>>;
  nearbyBagTotals: Record<BinId, number>;
  nearbyAvailableCounts: Record<BinId, number>;
  nearbyTotalsError: string;
  searchRadiusMiles: number | null;
  enabledBins: BinId[];
  binRules: BinRules;
  pickupSchedule: PickupScheduleEntry[];
  dropoffSchedule: DropoffSchedule;
  nearbyDropoffAvailability: NearbyDropoffAvailability[];
  nearbyDropoffError: string;
  binSpaceMatches: BinSpaceMatch[];
  binSpaceMatchError: string;
  error: string;
};

function parseAvailableBins(value: unknown): BinId[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return [...new Set(value.filter(isBinId))];
}

function parseHasSpaceBagCounts(
  value: unknown,
): Partial<Record<BinId, number>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  const storedCounts = value as Record<string, unknown>;
  const counts: Partial<Record<BinId, number>> = {};
  for (const bin of BIN_CATALOG) {
    const count = storedCounts[bin.id];
    if (
      typeof count === 'number' &&
      Number.isSafeInteger(count) &&
      count >= 0
    ) {
      counts[bin.id] = count;
    }
  }
  return counts;
}

function parseNearbyBagTotals(value: unknown): Record<BinId, number> {
  const counts: Record<BinId, number> = {
    trash: 0,
    yard_waste: 0,
    recycling: 0,
  };
  if (!Array.isArray(value)) {
    return counts;
  }

  for (const row of value) {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      continue;
    }
    const item = row as Record<string, unknown>;
    if (
      isBinId(item.bin_id) &&
      (typeof item.total_bags === 'number' ||
        typeof item.total_bags === 'string')
    ) {
      const count = Number(item.total_bags);
      if (Number.isSafeInteger(count) && count >= 0) {
        counts[item.bin_id] = count;
      }
    }
  }
  return counts;
}

function parseNearbyAvailableCounts(value: unknown): Record<BinId, number> {
  const counts: Record<BinId, number> = {
    trash: 0,
    yard_waste: 0,
    recycling: 0,
  };
  if (!Array.isArray(value)) {
    return counts;
  }

  for (const row of value) {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      continue;
    }
    const item = row as Record<string, unknown>;
    if (
      isBinId(item.bin_id) &&
      (typeof item.available_count === 'number' ||
        typeof item.available_count === 'string')
    ) {
      const count = Number(item.available_count);
      if (Number.isSafeInteger(count) && count >= 0) {
        counts[item.bin_id] = count;
      }
    }
  }
  return counts;
}

function parseNearbyDropoffAvailability(
  value: unknown,
): NearbyDropoffAvailability[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const availability = value.flatMap((row) => {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      return [];
    }

    const item = row as Record<string, unknown>;
    const startMinute = Number(item.start_minute);
    const endMinute = Number(item.end_minute);
    const neighborCount = Number(item.neighbor_count);
    if (
      !isPickupDay(item.day) ||
      !Number.isInteger(startMinute) ||
      startMinute < 0 ||
      startMinute > 1425 ||
      startMinute % 15 !== 0 ||
      !Number.isInteger(endMinute) ||
      endMinute <= startMinute ||
      endMinute > 1440 ||
      endMinute % 15 !== 0 ||
      !Number.isSafeInteger(neighborCount) ||
      neighborCount < 1
    ) {
      return [];
    }

    return [{ day: item.day, startMinute, endMinute, neighborCount }];
  });

  return availability.sort(
    (left, right) =>
      PICKUP_DAYS.indexOf(left.day) - PICKUP_DAYS.indexOf(right.day) ||
      left.startMinute - right.startMinute ||
      left.endMinute - right.endMinute,
  );
}

type BinSpaceStatus = 'Need space' | 'Has space' | 'All set';
type BinStatusSelection = {
  binId: BinId;
  status: 'available' | 'needsSpace';
};

function parseBinSpaceMatches(value: unknown): BinSpaceMatch[] {
  if (!Array.isArray(value)) return [];
  const matches: BinSpaceMatch[] = [];
  for (const row of value) {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) continue;
    const r = row as Record<string, unknown>;
    if (
      !isBinId(r.bin_id) ||
      (r.match_type !== 'exact' && r.match_type !== 'split') ||
      typeof r.needer_id !== 'string' ||
      typeof r.needer_bag_count !== 'number' ||
      typeof r.provider_a_id !== 'string' ||
      typeof r.provider_a_bags !== 'number' ||
      typeof r.provider_a_dist_miles !== 'number'
    ) continue;
    matches.push({
      binId: r.bin_id,
      matchType: r.match_type,
      neederId: r.needer_id,
      neederName: typeof r.needer_name === 'string' ? r.needer_name : null,
      neederBagCount: r.needer_bag_count,
      providerAId: r.provider_a_id,
      providerAName: typeof r.provider_a_name === 'string' ? r.provider_a_name : null,
      providerABags: r.provider_a_bags,
      providerADistMiles: r.provider_a_dist_miles,
      providerBId: typeof r.provider_b_id === 'string' ? r.provider_b_id : null,
      providerBName: typeof r.provider_b_name === 'string' ? r.provider_b_name : null,
      providerBBags: typeof r.provider_b_bags === 'number' ? r.provider_b_bags : null,
      providerBDistMiles: typeof r.provider_b_dist_miles === 'number' ? r.provider_b_dist_miles : null,
    });
  }
  return matches;
}

function ProfileBinStatus({ status }: { status: BinSpaceStatus }) {
  return (
    <View
      style={[
        styles.preferenceBinStatus,
        status === 'Need space'
          ? styles.preferenceBinStatusNeedsSpace
          : status === 'Has space'
            ? styles.preferenceBinStatusHasSpace
            : styles.preferenceBinStatusAllSet,
      ]}
    >
      <Text
        style={[
          styles.preferenceBinStatusText,
          status === 'Need space'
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
  const [loadedProfile, setLoadedProfile] = useState<LoadedProfileState | null>(
    null,
  );
  const [binStatusSaving, setBinStatusSaving] = useState(false);
  const [bagCountSaving, setBagCountSaving] = useState(false);
  const [nearbyRefreshing, setNearbyRefreshing] = useState(false);
  const [pendingBinStatus, setPendingBinStatus] =
    useState<BinStatusSelection | null>(null);
  const [bagCountInputs, setBagCountInputs] = useState<Record<BinId, string>>({
    trash: '',
    yard_waste: '',
    recycling: '',
  });
  const [needSpaceBagCountInputs, setNeedSpaceBagCountInputs] = useState<Record<BinId, string>>({
    trash: '',
    yard_waste: '',
    recycling: '',
  });
  const [needSpaceBagCountSaving, setNeedSpaceBagCountSaving] = useState(false);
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
  const pendingBin = pendingBinStatus
    ? BIN_CATALOG.find((bin) => bin.id === pendingBinStatus.binId)
    : undefined;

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
        const [
          profileResult,
          nearbyBinsResult,
          nearbyCountsResult,
          nearbyDropoffResult,
          matchResult,
        ] = await Promise.all([
          profileClient
            .from('neighbor_profiles')
            .select(
              'available_bins, needs_space_bins, has_space_bag_counts, need_space_bag_counts, search_radius_miles, enabled_bins, bin_rules, pickup_schedule, dropoff_schedule, bin_colors',
            )
            .maybeSingle(),
          profileClient.rpc('sum_nearby_bin_bag_totals'),
          profileClient.rpc('count_nearby_available_bins'),
          profileClient.rpc('list_nearby_dropoff_availability'),
          profileClient.rpc('match_bin_space'),
        ]);

        if (profileResult.error) {
          if (
            profileResult.error.code === 'PGRST205' ||
            profileResult.error.code === '42P01' ||
            profileResult.error.code === '42703' ||
            profileResult.error.code === 'PGRST204'
          ) {
            throw new Error(
              'Profile preference storage is not up to date. Apply the migrations listed in README.md, then try again.',
            );
          }
          throw new Error(
            `Could not load your profile (${profileResult.error.code}): ${profileResult.error.message}`,
          );
        }

        if (active) {
          const data = profileResult.data;
          const availableBins = parseAvailableBins(data?.available_bins);
          const needsSpaceBins = parseAvailableBins(
            data?.needs_space_bins,
          ).filter((binId) => !availableBins.includes(binId));
          const hasSpaceBagCounts = parseHasSpaceBagCounts(
            data?.has_space_bag_counts,
          );
          const nearbyTotalsError = nearbyBinsResult.error
            ? nearbyBinsResult.error.code === 'PGRST202' ||
              nearbyBinsResult.error.code === '42883'
              ? 'Nearby bag totals are unavailable. Apply the nearby bin totals migration listed in README.md.'
              : `Could not load nearby bag totals (${nearbyBinsResult.error.code}): ${nearbyBinsResult.error.message}`
            : nearbyCountsResult.error &&
              nearbyCountsResult.error.code !== 'PGRST202' &&
              nearbyCountsResult.error.code !== '42883'
            ? `Could not load nearby availability (${nearbyCountsResult.error.code}): ${nearbyCountsResult.error.message}`
            : '';
          const nearbyDropoffError = nearbyDropoffResult.error
            ? nearbyDropoffResult.error.code === 'PGRST202' ||
              nearbyDropoffResult.error.code === '42883'
              ? 'Nearby drop-off times are unavailable. Apply the drop-off availability migration listed in README.md.'
              : `Could not load nearby drop-off times (${nearbyDropoffResult.error.code}): ${nearbyDropoffResult.error.message}`
            : '';
          const binSpaceMatchError = matchResult.error
            ? matchResult.error.code === 'PGRST202' || matchResult.error.code === '42883'
              ? 'Space matching is unavailable. Apply the bin space matching migration listed in README.md.'
              : `Could not load space matches (${matchResult.error.code}): ${matchResult.error.message}`
            : '';
          const needSpaceBagCounts = parseHasSpaceBagCounts(data?.need_space_bag_counts);
          setBagCountInputs({
            trash: hasSpaceBagCounts.trash?.toString() ?? '',
            yard_waste: hasSpaceBagCounts.yard_waste?.toString() ?? '',
            recycling: hasSpaceBagCounts.recycling?.toString() ?? '',
          });
          setNeedSpaceBagCountInputs({
            trash: needSpaceBagCounts.trash?.toString() ?? '',
            yard_waste: needSpaceBagCounts.yard_waste?.toString() ?? '',
            recycling: needSpaceBagCounts.recycling?.toString() ?? '',
          });
          setLoadedProfile({
            userId: profileUserId,
            attempt: profileLoadAttempt,
            ready: Boolean(data),
            availableBins,
            needsSpaceBins,
            hasSpaceBagCounts,
            needSpaceBagCounts,
            nearbyBagTotals: parseNearbyBagTotals(nearbyBinsResult.data),
            nearbyAvailableCounts: parseNearbyAvailableCounts(nearbyCountsResult.data),
            nearbyTotalsError,
            binColors: normalizeBinColors(data?.bin_colors),
            searchRadiusMiles: parseSearchRadius(data?.search_radius_miles),
            enabledBins: parseAvailableBins(data?.enabled_bins),
            binRules: normalizeBinRules(data?.bin_rules),
            pickupSchedule: normalizePickupSchedule(data?.pickup_schedule),
            dropoffSchedule: normalizeDropoffSchedule(data?.dropoff_schedule),
            nearbyDropoffAvailability: parseNearbyDropoffAvailability(
              nearbyDropoffResult.data,
            ),
            nearbyDropoffError,
            binSpaceMatches: parseBinSpaceMatches(matchResult.data),
            binSpaceMatchError,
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
            hasSpaceBagCounts: {},
            needSpaceBagCounts: {},
            nearbyBagTotals: {
              trash: 0,
              yard_waste: 0,
              recycling: 0,
            },
            nearbyAvailableCounts: {
              trash: 0,
              yard_waste: 0,
              recycling: 0,
            },
            nearbyTotalsError: '',
            searchRadiusMiles: null,
            enabledBins: [],
            binRules: normalizeBinRules(undefined),
            pickupSchedule: [],
            dropoffSchedule: normalizeDropoffSchedule(undefined),
            nearbyDropoffAvailability: [],
            nearbyDropoffError: '',
            binSpaceMatches: [],
            binSpaceMatchError: '',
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

  async function refreshNearbyTotals() {
    const client = supabase;
    if (!client || !userId || !currentProfile) {
      return;
    }

    setNearbyRefreshing(true);
    try {
      const [nearbyBinsResult, nearbyCountsResult, nearbyDropoffResult, matchResult] = await Promise.all([
        client.rpc('sum_nearby_bin_bag_totals'),
        client.rpc('count_nearby_available_bins'),
        client.rpc('list_nearby_dropoff_availability'),
        client.rpc('match_bin_space'),
      ]);

      const nearbyTotalsError = nearbyBinsResult.error
        ? nearbyBinsResult.error.code === 'PGRST202' ||
          nearbyBinsResult.error.code === '42883'
          ? 'Nearby bag totals are unavailable. Apply the nearby bin totals migration listed in README.md.'
          : `Could not load nearby bag totals (${nearbyBinsResult.error.code}): ${nearbyBinsResult.error.message}`
        : nearbyCountsResult.error &&
          nearbyCountsResult.error.code !== 'PGRST202' &&
          nearbyCountsResult.error.code !== '42883'
        ? `Could not load nearby availability (${nearbyCountsResult.error.code}): ${nearbyCountsResult.error.message}`
        : '';
      const nearbyDropoffError = nearbyDropoffResult.error
        ? nearbyDropoffResult.error.code === 'PGRST202' ||
          nearbyDropoffResult.error.code === '42883'
          ? 'Nearby drop-off times are unavailable. Apply the drop-off availability migration listed in README.md.'
          : `Could not load nearby drop-off times (${nearbyDropoffResult.error.code}): ${nearbyDropoffResult.error.message}`
        : '';
      const binSpaceMatchError = matchResult.error
        ? matchResult.error.code === 'PGRST202' || matchResult.error.code === '42883'
          ? 'Space matching is unavailable. Apply the bin space matching migration listed in README.md.'
          : `Could not load space matches (${matchResult.error.code}): ${matchResult.error.message}`
        : '';

      setLoadedProfile((current) =>
        current?.userId === userId && current.attempt === profileLoadAttempt
          ? {
              ...current,
              nearbyBagTotals: parseNearbyBagTotals(nearbyBinsResult.data),
              nearbyAvailableCounts: parseNearbyAvailableCounts(nearbyCountsResult.data),
              nearbyTotalsError,
              nearbyDropoffAvailability: parseNearbyDropoffAvailability(
                nearbyDropoffResult.data,
              ),
              nearbyDropoffError,
              binSpaceMatches: parseBinSpaceMatches(matchResult.data),
              binSpaceMatchError,
            }
          : current,
      );
    } finally {
      setNearbyRefreshing(false);
    }
  }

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
        current?.userId === userId && current.attempt === profileLoadAttempt
          ? {
              ...current,
              availableBins: nextAvailableBins,
              needsSpaceBins: nextNeedsSpaceBins,
            }
          : current,
      );
      void refreshNearbyTotals();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not update bin status.',
      );
    } finally {
      setBinStatusSaving(false);
    }
  }

  function requestBinStatusChange(
    binId: BinId,
    enabled: boolean,
    status: 'available' | 'needsSpace',
  ) {
    if (enabled) {
      setPendingBinStatus({ binId, status });
      return;
    }

    void updateBinStatus(binId, false, status);
  }

  async function saveHasSpaceBagCount(binId: BinId, value: string) {
    const client = supabase;
    if (!client || !userId || !currentProfile) {
      return;
    }

    const trimmedValue = value.trim();
    const count = trimmedValue.length === 0 ? undefined : Number(trimmedValue);
    if (
      trimmedValue.length > 0 &&
      (!/^\d+$/.test(trimmedValue) ||
        count === undefined ||
        !Number.isSafeInteger(count))
    ) {
      setMessage('Enter a whole number of standard kitchen trash bags.');
      setBagCountInputs((current) => ({
        ...current,
        [binId]: currentProfile.hasSpaceBagCounts[binId]?.toString() ?? '',
      }));
      return;
    }

    const nextBagCounts = { ...currentProfile.hasSpaceBagCounts };
    if (count === undefined) {
      delete nextBagCounts[binId];
    } else {
      nextBagCounts[binId] = count;
    }

    setBagCountSaving(true);
    setMessage('');
    try {
      const { error } = await client
        .from('neighbor_profiles')
        .update({
          has_space_bag_counts: nextBagCounts,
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
            'Bag-count storage is not up to date. Apply the neighborhood capacity migration listed in README.md, then try again.',
          );
        }
        throw new Error(
          `Could not save your bag count (${error.code}): ${error.message}`,
        );
      }

      setLoadedProfile((current) =>
        current?.userId === userId && current.attempt === profileLoadAttempt
          ? { ...current, hasSpaceBagCounts: nextBagCounts }
          : current,
      );
      void refreshNearbyTotals();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not save your bag count.',
      );
      setBagCountInputs((current) => ({
        ...current,
        [binId]: currentProfile.hasSpaceBagCounts[binId]?.toString() ?? '',
      }));
    } finally {
      setBagCountSaving(false);
    }
  }

  async function saveNeedSpaceBagCount(binId: BinId, value: string) {
    const client = supabase;
    if (!client || !userId || !currentProfile) return;

    const trimmed = value.trim();
    const count = trimmed.length === 0 ? undefined : Number(trimmed);
    if (trimmed.length > 0 && (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(count as number))) {
      setMessage('Enter a whole number of standard kitchen trash bags.');
      setNeedSpaceBagCountInputs((cur) => ({ ...cur, [binId]: currentProfile.needSpaceBagCounts?.[binId]?.toString() ?? '' }));
      return;
    }

    const nextCounts = { ...(currentProfile.needSpaceBagCounts ?? {}) };
    if (count === undefined) { delete nextCounts[binId]; } else { nextCounts[binId] = count as number; }

    setNeedSpaceBagCountSaving(true);
    setMessage('');
    try {
      const { error } = await client.from('neighbor_profiles')
        .update({ need_space_bag_counts: nextCounts, updated_at: new Date().toISOString() })
        .eq('user_id', userId);
      if (error) throw new Error(`Could not save your bag count (${error.code}): ${error.message}`);
      setLoadedProfile((cur) =>
        cur?.userId === userId && cur.attempt === profileLoadAttempt
          ? { ...cur, needSpaceBagCounts: nextCounts }
          : cur,
      );
      void refreshNearbyTotals();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save your bag count.');
      setNeedSpaceBagCountInputs((cur) => ({ ...cur, [binId]: currentProfile.needSpaceBagCounts?.[binId]?.toString() ?? '' }));
    } finally {
      setNeedSpaceBagCountSaving(false);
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
                              requestBinStatusChange(
                                bin.id,
                                value,
                                'available',
                              );
                            }}
                            style={styles.binSwitch}
                            thumbColor={available ? '#FFFFFF' : '#F6F7F1'}
                            trackColor={{ false: '#AAB6AA', true: '#315E3C' }}
                            value={available}
                          />
                          <Text style={styles.availabilityStatus}>
                            Need space
                          </Text>
                          <Switch
                            accessibilityLabel={`Set ${bin.label} bin space status`}
                            accessibilityHint="Turning this on turns off the availability toggle for this bin."
                            disabled={binStatusSaving}
                            ios_backgroundColor="#AAB6AA"
                            onValueChange={(value) => {
                              requestBinStatusChange(
                                bin.id,
                                value,
                                'needsSpace',
                              );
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

                <View style={styles.card}>
                  <View style={styles.preferencesHeader}>
                    <Text style={styles.cardTitle}>
                      Nearby bin availability and space
                    </Text>
                    <Pressable
                      accessibilityLabel="Refresh nearby availability"
                      accessibilityRole="button"
                      accessibilityState={{ disabled: nearbyRefreshing }}
                      disabled={nearbyRefreshing}
                      hitSlop={8}
                      onPress={() => void refreshNearbyTotals()}
                      style={styles.settingsButton}
                    >
                      <Text style={styles.refreshButtonText}>
                        {nearbyRefreshing ? '…' : '↻'}
                      </Text>
                    </Pressable>
                  </View>
                  {BIN_CATALOG.map((bin) => {
                    const hasSpace = needsSpaceBins.includes(bin.id);

                    return (
                      <View key={bin.id} style={styles.capacityRow}>
                        <Text style={styles.preferenceValue}>{bin.label}</Text>
                        {profileForDisplay.nearbyTotalsError ? (
                          <Text
                            accessibilityRole="alert"
                            style={styles.message}
                          >
                            {profileForDisplay.nearbyTotalsError}
                          </Text>
                        ) : (
                          <>
                            <Text style={styles.body}>
                              Neighbors with space within{' '}
                              {profileForDisplay.searchRadiusMiles?.toFixed(
                                2,
                              ) ?? 'your selected'}{' '}
                              mi:{' '}
                              <Text style={styles.nearbyCount}>
                                {profileForDisplay.nearbyAvailableCounts[bin.id]}
                              </Text>
                            </Text>
                            <Text style={styles.body}>
                              Bags of space available:{' '}
                              <Text style={styles.nearbyCount}>
                                {profileForDisplay.nearbyBagTotals[bin.id]}
                              </Text>
                            </Text>
                          </>
                        )}
                        {hasSpace && (
                          <>
                            <Text style={styles.body}>
                              How many standard kitchen trash bags could fit in
                              your {bin.label.toLowerCase()} bin?
                            </Text>
                            <View style={styles.bagCountEntry}>
                              <TextInput
                                accessibilityLabel={`Standard kitchen trash bag capacity for ${bin.label}`}
                                accessibilityHint="Enter the number, then press Update to save it."
                                editable={!bagCountSaving}
                                keyboardType="number-pad"
                                onChangeText={(text) =>
                                  setBagCountInputs((current) => ({
                                    ...current,
                                    [bin.id]: text.replace(/\D/g, ''),
                                  }))
                                }
                                placeholder="Number of bags"
                                returnKeyType="done"
                                style={[
                                  styles.bagCountInput,
                                  styles.bagCountField,
                                ]}
                                value={bagCountInputs[bin.id]}
                              />
                              <Pressable
                                accessibilityRole="button"
                                accessibilityState={{
                                  disabled: bagCountSaving,
                                }}
                                disabled={bagCountSaving}
                                onPress={() =>
                                  void saveHasSpaceBagCount(
                                    bin.id,
                                    bagCountInputs[bin.id],
                                  )
                                }
                                style={styles.bagCountUpdateButton}
                              >
                                <Text style={styles.bagCountUpdateText}>
                                  Update
                                </Text>
                              </Pressable>
                            </View>
                          </>
                        )}
                        {availableBins.includes(bin.id) && (
                          <>
                            <Text style={styles.body}>
                              How many standard kitchen trash bags do you need to drop off?
                            </Text>
                            <View style={styles.bagCountEntry}>
                              <TextInput
                                accessibilityLabel={`Bags to drop off for ${bin.label}`}
                                editable={!needSpaceBagCountSaving}
                                keyboardType="number-pad"
                                onChangeText={(text) =>
                                  setNeedSpaceBagCountInputs((cur) => ({ ...cur, [bin.id]: text.replace(/\D/g, '') }))
                                }
                                placeholder="Number of bags"
                                returnKeyType="done"
                                style={[styles.bagCountInput, styles.bagCountField]}
                                value={needSpaceBagCountInputs[bin.id]}
                              />
                              <Pressable
                                accessibilityRole="button"
                                disabled={needSpaceBagCountSaving}
                                onPress={() => void saveNeedSpaceBagCount(bin.id, needSpaceBagCountInputs[bin.id])}
                                style={styles.bagCountUpdateButton}
                              >
                                <Text style={styles.bagCountUpdateText}>Update</Text>
                              </Pressable>
                            </View>
                          </>
                        )}
                      </View>
                    );
                  })}
                  <Text style={styles.helper}>
                    Totals sum bag counts from neighbors within your selected
                    radius who marked Has Space, plus your reported capacity
                    when you select Has Space. Only aggregate totals are shown.
                  </Text>
                  {profileForDisplay.binSpaceMatchError ? (
                    <Text accessibilityRole="alert" style={styles.message}>
                      {profileForDisplay.binSpaceMatchError}
                    </Text>
                  ) : profileForDisplay.binSpaceMatches.length > 0 && (
                    <>
                      <Text style={styles.preferenceLabel}>Your matches</Text>
                      {BIN_CATALOG.map((bin) => {
                        const matches = profileForDisplay.binSpaceMatches.filter((m) => m.binId === bin.id);
                        if (matches.length === 0) return null;
                        return (
                          <View key={bin.id} style={styles.matchSection}>
                            <Text style={styles.preferenceValue}>{bin.label}</Text>
                            {matches.map((match, i) => {
                              const iAmNeeder = match.neederId === userId;
                              return (
                                <View key={i} style={styles.matchCard}>
                                  <View style={styles.matchBadgeRow}>
                                    <View style={[styles.matchBadge, match.matchType === 'exact' ? styles.matchBadgeExact : styles.matchBadgeSplit]}>
                                      <Text style={styles.matchBadgeText}>
                                        {match.matchType === 'exact' ? 'Exact match' : 'Split match'}
                                      </Text>
                                    </View>
                                  </View>
                                  <Text style={styles.matchPartner}>
                                    {iAmNeeder ? '📦 You need' : '🗑 You have'}{' '}
                                    {iAmNeeder ? match.neederBagCount : match.providerABags} bag{(iAmNeeder ? match.neederBagCount : match.providerABags) === 1 ? '' : 's'}
                                  </Text>
                                  {iAmNeeder ? (
                                    <>
                                      <Text style={styles.matchPartner}>
                                        🗑 {match.providerAName ?? 'Neighbor'} — {match.providerADistMiles.toFixed(2)} mi · {match.providerABags} bag{match.providerABags === 1 ? '' : 's'} of space
                                      </Text>
                                      {match.providerBId !== null && (
                                        <Text style={styles.matchPartner}>
                                          🗑 {match.providerBName ?? 'Neighbor'} — {match.providerBDistMiles?.toFixed(2)} mi · {match.providerBBags} bag{match.providerBBags === 1 ? '' : 's'} of space
                                        </Text>
                                      )}
                                    </>
                                  ) : (
                                    <Text style={styles.matchPartner}>
                                      📦 {match.neederName ?? 'Neighbor'} — {match.providerADistMiles.toFixed(2)} mi · needs {match.neederBagCount} bag{match.neederBagCount === 1 ? '' : 's'}
                                    </Text>
                                  )}
                                </View>
                              );
                            })}
                          </View>
                        );
                      })}
                    </>
                  )}
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>
                    Nearby drop-off availability
                  </Text>
                  {profileForDisplay.nearbyDropoffError ? (
                    <Text accessibilityRole="alert" style={styles.message}>
                      {profileForDisplay.nearbyDropoffError}
                    </Text>
                  ) : profileForDisplay.nearbyDropoffAvailability.length > 0 ? (
                    profileForDisplay.nearbyDropoffAvailability.map((slot) => (
                      <View
                        key={`${slot.day}-${slot.startMinute}-${slot.endMinute}`}
                        style={styles.dropoffAvailabilityRow}
                      >
                        <Text style={styles.preferenceValue}>
                          {PICKUP_DAY_LABELS[slot.day]} ·{' '}
                          {formatDropoffTime(slot.startMinute)}–
                          {formatDropoffTime(slot.endMinute)}
                        </Text>
                        <Text style={styles.body}>
                          {slot.neighborCount}{' '}
                          {slot.neighborCount === 1 ? 'neighbor' : 'neighbors'}{' '}
                          currently offering bin space
                        </Text>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.body}>
                      No nearby neighbors are currently offering drop-off times
                      within{' '}
                      {profileForDisplay.searchRadiusMiles?.toFixed(2) ??
                        'your selected'}{' '}
                      miles.
                    </Text>
                  )}
                  <Text style={styles.helper}>
                    Times are grouped and shared without names or exact
                    locations. Only neighbors currently offering bin space are
                    included.
                  </Text>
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
                      const available =
                        profileForDisplay.availableBins.includes(bin.id);
                      const needsSpace =
                        profileForDisplay.needsSpaceBins.includes(bin.id);
                      const spaceStatus: BinSpaceStatus = available
                        ? 'Need space'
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
                            <ProfileBinStatus status={spaceStatus} />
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

                  <View style={styles.preferenceGroup}>
                    <Text style={styles.preferenceLabel}>
                      Your drop-off availability
                    </Text>
                    {profileForDisplay.dropoffSchedule.length > 0 ? (
                      profileForDisplay.dropoffSchedule.map((window) => (
                        <Text
                          key={window.day}
                          style={styles.preferenceText}
                        >
                          {PICKUP_DAY_LABELS[window.day]} ·{' '}
                          {formatDropoffTime(window.startMinute)}–
                          {formatDropoffTime(window.endMinute)}
                        </Text>
                      ))
                    ) : (
                      <Text style={styles.preferenceText}>
                        No drop-off days set.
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
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Sign out</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.body}>
              Create a profile or sign in to continue.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/create-profile')}
              style={styles.primaryButton}
            >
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
      <Modal
        animationType="fade"
        onRequestClose={() => setPendingBinStatus(null)}
        transparent
        visible={pendingBinStatus !== null}
      >
        <View style={styles.confirmationBackdrop}>
          <View accessibilityRole="alert" style={styles.confirmationCard}>
            <Text style={styles.confirmationTitle}>Confirm your selection</Text>
            <Text style={styles.body}>
              {pendingBin && pendingBinStatus
                ? `Set ${pendingBin.label} to ${
                    pendingBinStatus.status === 'available'
                      ? 'Need space'
                      : 'Has Space'
                  }? This will turn off the other status for this bin.`
                : ''}
            </Text>
            <View style={styles.confirmationActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPendingBinStatus(null)}
                style={styles.confirmationCancelButton}
              >
                <Text style={styles.confirmationCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (pendingBinStatus) {
                    void updateBinStatus(
                      pendingBinStatus.binId,
                      true,
                      pendingBinStatus.status,
                    );
                  }
                  setPendingBinStatus(null);
                }}
                style={styles.confirmationButton}
              >
                <Text style={styles.confirmationButtonText}>
                  Confirm selection
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  capacityRow: {
    backgroundColor: '#F6F7F1',
    borderRadius: 12,
    gap: 8,
    padding: 14,
  },
  dropoffAvailabilityRow: {
    backgroundColor: '#F6F7F1',
    borderRadius: 12,
    gap: 4,
    padding: 14,
  },
  nearbyCount: {
    color: '#315E3C',
    fontSize: 16,
    fontWeight: '800',
  },
  refreshButtonText: {
    color: '#315E3C',
    fontSize: 20,
    fontWeight: '700',
  },
  bagCountInput: {
    backgroundColor: '#FFFFFF',
    borderColor: '#AAB6AA',
    borderRadius: 8,
    borderWidth: 1,
    color: '#1C2B21',
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  bagCountEntry: {
    alignItems: 'stretch',
    flexDirection: 'row',
    gap: 8,
  },
  bagCountField: {
    flex: 1,
    minWidth: 0,
  },
  bagCountUpdateButton: {
    alignItems: 'center',
    backgroundColor: '#315E3C',
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  bagCountUpdateText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  helper: {
    color: '#69756C',
    fontSize: 12,
    lineHeight: 18,
  },
  confirmationBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  confirmationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    gap: 16,
    maxWidth: 420,
    padding: 22,
    width: '100%',
  },
  confirmationTitle: {
    color: '#1C2B21',
    fontSize: 20,
    fontWeight: '700',
  },
  confirmationActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'flex-end',
  },
  confirmationCancelButton: {
    alignItems: 'center',
    borderColor: '#315E3C',
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  confirmationCancelText: {
    color: '#315E3C',
    fontSize: 14,
    fontWeight: '700',
  },
  confirmationButton: {
    alignItems: 'center',
    backgroundColor: '#315E3C',
    borderRadius: 10,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  confirmationButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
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
  matchSection: { gap: 8, paddingTop: 4 },
  matchCard: { backgroundColor: '#F0F5F1', borderColor: '#C5D4C8', borderRadius: 12, borderWidth: 1, gap: 6, padding: 12 },
  matchBadgeRow: { flexDirection: 'row' },
  matchBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  matchBadgeExact: { backgroundColor: '#166534' },
  matchBadgeSplit: { backgroundColor: '#1E40AF' },
  matchBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  matchPartner: { color: '#1C2B21', fontSize: 13, lineHeight: 19 },
});
