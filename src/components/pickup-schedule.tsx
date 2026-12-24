import Slider from '@react-native-community/slider';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BinIllustration } from '@/components/bin-illustration';
import {
  BIN_COLOR_OPTIONS,
  BIN_CATALOG,
  DEFAULT_DROPOFF_END_MINUTE,
  DEFAULT_DROPOFF_START_MINUTE,
  PICKUP_FREQUENCIES,
  PICKUP_DAYS,
  PICKUP_FREQUENCY_LABELS,
  PICKUP_DAY_LABELS,
  getDropoffDaysForPickupSchedule,
  filterPickupFrequencies,
  filterPickupFrequencyStartWeeks,
  formatDropoffTime,
  isValidDropoffSchedule,
  isValidPickupTime,
  type PickupAlternateWeekStart,
  type BinColor,
  type BinColors,
  type BinId,
  type DropoffSchedule,
  type PickupFrequency,
  type PickupDay,
  type PickupScheduleEntry,
} from '../../lib/profile-options';

type PickupScheduleProps = {
  binColors: BinColors;
  enabledBins: BinId[];
  dropoffSchedule: DropoffSchedule;
  schedule: PickupScheduleEntry[];
  onChange: (schedule: PickupScheduleEntry[]) => void;
  onBinColorChange: (binId: BinId, color: BinColor) => void;
  onDropoffScheduleChange: (schedule: DropoffSchedule) => void;
};

type TimeSelection = {
  hour: number | null;
  period: 'AM' | 'PM' | null;
};

type OpenFrequencyMenu = {
  day: PickupDay;
  binId: BinId;
};

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const PERIODS = ['AM', 'PM'] as const;

export function PickupSchedule({
  binColors,
  enabledBins,
  dropoffSchedule,
  schedule,
  onChange,
  onBinColorChange,
  onDropoffScheduleChange,
}: PickupScheduleProps) {
  const dropoffDays = getDropoffDaysForPickupSchedule(schedule);
  const [openDay, setOpenDay] = useState<PickupDay | null>(null);
  const [openFrequency, setOpenFrequency] = useState<OpenFrequencyMenu | null>(
    null,
  );
  const frequencyCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [draftSelections, setDraftSelections] = useState<
    Partial<Record<PickupDay, TimeSelection>>
  >({});

  useEffect(
    () => () => {
      if (frequencyCloseTimer.current !== null) {
        clearTimeout(frequencyCloseTimer.current);
      }
    },
    [],
  );

  function cancelFrequencyClose() {
    if (frequencyCloseTimer.current !== null) {
      clearTimeout(frequencyCloseTimer.current);
      frequencyCloseTimer.current = null;
    }
  }

  function toggleDay(day: PickupDay) {
    const existing = schedule.find((entry) => entry.day === day);
    cancelFrequencyClose();
    setOpenDay((current) => (current === day ? null : current));
    setOpenFrequency(null);
    onChange(
      existing
        ? schedule.filter((entry) => entry.day !== day)
        : [
            ...schedule,
            {
              day,
              time: '',
              binFrequencies: {},
              binFrequencyStartWeeks: {},
              bins: [],
            },
          ],
    );
    if (existing) {
      setDraftSelections((current) => {
        const next = { ...current };
        delete next[day];
        return next;
      });
    } else {
      setDraftSelections((current) => ({
        ...current,
        [day]: { hour: null, period: null },
      }));
    }
  }

  function getSelection(day: PickupDay, time: string): TimeSelection {
    const draft = draftSelections[day];
    if (draft) {
      return draft;
    }

    const twelveHourTime = time.match(
      /^(0?[1-9]|1[0-2])(?::[0-5]\d)?\s?(AM|PM)$/i,
    );
    if (twelveHourTime) {
      const period = twelveHourTime[2].toUpperCase();
      return {
        hour: Number(twelveHourTime[1]),
        period: period === 'AM' ? 'AM' : 'PM',
      };
    }

    const twentyFourHourTime = time.match(/^([01]?\d|2[0-3]):[0-5]\d$/);
    if (twentyFourHourTime) {
      const hour = Number(twentyFourHourTime[1]);
      return {
        hour: hour % 12 || 12,
        period: hour < 12 ? 'AM' : 'PM',
      };
    }

    return { hour: null, period: null };
  }

  function selectTimePart(
    day: PickupDay,
    time: string,
    update: Partial<TimeSelection>,
  ) {
    const selection = { ...getSelection(day, time), ...update };
    setDraftSelections((current) => ({ ...current, [day]: selection }));
    if (selection.hour !== null && selection.period !== null) {
      updateTime(day, `${selection.hour}:00 ${selection.period}`);
      setOpenDay(null);
    }
  }

  function updateTime(day: PickupDay, time: string) {
    onChange(
      schedule.map((entry) => (entry.day === day ? { ...entry, time } : entry)),
    );
  }

  function updateFrequency(
    day: PickupDay,
    binId: BinId,
    frequency: PickupFrequency,
  ) {
    cancelFrequencyClose();
    onChange(
      schedule.map((entry) => {
        if (entry.day !== day) {
          return entry;
        }

        const binFrequencyStartWeeks = {
          ...entry.binFrequencyStartWeeks,
        };
        if (frequency === 'every_other_week') {
          binFrequencyStartWeeks[binId] =
            binFrequencyStartWeeks[binId] ?? 'first';
        } else {
          delete binFrequencyStartWeeks[binId];
        }
        return {
          ...entry,
          binFrequencies: {
            ...entry.binFrequencies,
            [binId]: frequency,
          },
          binFrequencyStartWeeks,
        };
      }),
    );
    frequencyCloseTimer.current = setTimeout(() => {
      setOpenFrequency((current) =>
        current?.day === day && current.binId === binId ? null : current,
      );
      frequencyCloseTimer.current = null;
    }, 250);
  }

  function toggleFrequencyWeekStart(day: PickupDay, binId: BinId) {
    onChange(
      schedule.map((entry) => {
        if (
          entry.day !== day ||
          entry.binFrequencies[binId] !== 'every_other_week'
        ) {
          return entry;
        }

        const currentStart = entry.binFrequencyStartWeeks[binId] ?? 'first';
        const nextStart: PickupAlternateWeekStart =
          currentStart === 'first' ? 'second' : 'first';
        return {
          ...entry,
          binFrequencyStartWeeks: {
            ...entry.binFrequencyStartWeeks,
            [binId]: nextStart,
          },
        };
      }),
    );
  }

  function toggleBin(day: PickupDay, binId: BinId) {
    cancelFrequencyClose();
    setOpenFrequency(null);
    onChange(
      schedule.map((entry) => {
        if (entry.day !== day) {
          return entry;
        }

        const isSelected = entry.bins.includes(binId);
        const binFrequencies = { ...entry.binFrequencies };
        const binFrequencyStartWeeks = {
          ...entry.binFrequencyStartWeeks,
        };
        if (isSelected) {
          delete binFrequencies[binId];
          delete binFrequencyStartWeeks[binId];
        }
        return {
          ...entry,
          bins: isSelected
            ? entry.bins.filter((id) => id !== binId)
            : [...entry.bins, binId],
          binFrequencies,
          binFrequencyStartWeeks,
        };
      }),
    );
  }

  function toggleAllBins(day: PickupDay) {
    const entry = schedule.find((item) => item.day === day);
    if (!entry) {
      return;
    }

    const selectableBins = BIN_CATALOG.filter((bin) =>
      enabledBins.includes(bin.id),
    );
    const allSelected = selectableBins.every((bin) =>
      entry.bins.includes(bin.id),
    );
    const bins = allSelected ? [] : selectableBins.map((bin) => bin.id);
    cancelFrequencyClose();
    setOpenFrequency(null);
    onChange(
      schedule.map((item) =>
        item.day === day
          ? {
              ...item,
              bins,
              binFrequencies: filterPickupFrequencies(
                item.binFrequencies,
                bins,
              ),
              binFrequencyStartWeeks: filterPickupFrequencyStartWeeks(
                item.binFrequencyStartWeeks,
                bins,
                item.binFrequencies,
              ),
            }
          : item,
      ),
    );
  }

  function toggleDropoffDay(day: PickupDay) {
    const existing = dropoffSchedule.find((window) => window.day === day);
    onDropoffScheduleChange(
      existing
        ? dropoffSchedule.filter((window) => window.day !== day)
        : [
            ...dropoffSchedule,
            {
              day,
              startMinute: DEFAULT_DROPOFF_START_MINUTE,
              endMinute: DEFAULT_DROPOFF_END_MINUTE,
            },
          ],
    );
  }

  function updateDropoffTime(
    day: PickupDay,
    field: 'startMinute' | 'endMinute',
    minute: number,
  ) {
    onDropoffScheduleChange(
      dropoffSchedule.map((window) =>
        window.day === day ? { ...window, [field]: minute } : window,
      ),
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text style={styles.title}>Weekly pickup schedule</Text>
        <Text style={styles.description}>
          Select bins for each day, then set the pickup time and frequency for
          each bin.
        </Text>
        <Text style={styles.helper}>
          Select bin types above first to enable them in the schedule.
        </Text>
      </View>

      <View style={styles.legend}>
        {BIN_CATALOG.map((bin) => (
          <View key={bin.id} style={styles.legendItem}>
            <BinIllustration bin={bin} color={binColors[bin.id]} compact />
            <Text style={styles.legendLabel}>{bin.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.binColorSection}>
        <Text style={styles.timeLabel}>Choose bin colors</Text>
        <Text style={styles.colorDescription}>
          Your selections apply to these bins throughout the app.
        </Text>
        {BIN_CATALOG.map((bin) => (
          <View key={bin.id} style={styles.binColorRow}>
            <View style={styles.binColorHeading}>
              <BinIllustration bin={bin} color={binColors[bin.id]} compact />
              <Text style={styles.binColorLabel}>{bin.label}</Text>
            </View>
            <View style={styles.binColorOptions}>
              {BIN_COLOR_OPTIONS.map((option) => {
                const selected = binColors[bin.id] === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityLabel={`Choose ${option.name} for ${bin.label} bin`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => onBinColorChange(bin.id, option.value)}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: option.value },
                      selected && styles.selectedColorSwatch,
                    ]}
                  />
                );
              })}
            </View>
          </View>
        ))}
      </View>

      {PICKUP_DAYS.map((day) => {
        const entry = schedule.find((item) => item.day === day);
        const selection = getSelection(day, entry?.time ?? '');
        const hasInvalidTime =
          entry !== undefined &&
          entry.time.length > 0 &&
          !isValidPickupTime(entry.time);

        return (
          <View key={day} style={styles.dayCard}>
            <View style={styles.dayHeader}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: entry !== undefined }}
                onPress={() => toggleDay(day)}
                style={styles.dayToggle}
              >
                <View
                  style={[
                    styles.checkbox,
                    entry !== undefined && styles.checkedBox,
                  ]}
                >
                  {entry !== undefined && (
                    <Text style={styles.checkmark}>✓</Text>
                  )}
                </View>
                <Text style={styles.dayLabel}>{PICKUP_DAY_LABELS[day]}</Text>
              </Pressable>

              <View style={styles.binChoices}>
                {BIN_CATALOG.map((bin) => {
                  const checked = entry?.bins.includes(bin.id) ?? false;
                  const selectable = enabledBins.includes(bin.id);
                  return (
                    <Pressable
                      key={bin.id}
                      accessibilityLabel={`${PICKUP_DAY_LABELS[day]} ${bin.label} pickup`}
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked,
                        disabled: entry === undefined || !selectable,
                      }}
                      disabled={entry === undefined || !selectable}
                      onPress={() => toggleBin(day, bin.id)}
                      style={[
                        styles.binChoice,
                        !selectable && styles.disabledChoice,
                      ]}
                    >
                      <BinIllustration
                        bin={bin}
                        color={binColors[bin.id]}
                        compact
                      />
                      <View
                        style={[
                          styles.binCheckbox,
                          checked && styles.checkedBox,
                        ]}
                      >
                        {checked && <Text style={styles.checkmark}>✓</Text>}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                accessibilityLabel={
                  entry !== undefined &&
                  entry.bins.length === enabledBins.length &&
                  entry.bins.length > 0
                    ? `Clear all pickup bins for ${PICKUP_DAY_LABELS[day]}`
                    : `Select all pickup bins for ${PICKUP_DAY_LABELS[day]}`
                }
                accessibilityRole="button"
                disabled={entry === undefined || enabledBins.length === 0}
                onPress={() => toggleAllBins(day)}
                style={[
                  styles.selectAllButton,
                  (entry === undefined || enabledBins.length === 0) &&
                    styles.disabledChoice,
                ]}
              >
                <Text style={styles.selectAllText}>
                  {entry !== undefined &&
                  entry.bins.length === enabledBins.length &&
                  entry.bins.length > 0
                    ? 'Clear all'
                    : 'Select all'}
                </Text>
              </Pressable>
            </View>

            {entry !== undefined && (
              <View style={styles.timeField}>
                {entry.bins.length === 0 && (
                  <Text style={styles.error}>
                    Select at least one bin for this pickup day.
                  </Text>
                )}
                <Text style={styles.timeLabel}>
                  {PICKUP_DAY_LABELS[day]} pickup time
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: openDay === day }}
                  onPress={() => {
                    cancelFrequencyClose();
                    setOpenFrequency(null);
                    setOpenDay((current) => (current === day ? null : day));
                  }}
                  style={[
                    styles.timeButton,
                    hasInvalidTime && styles.invalidInput,
                  ]}
                >
                  <Text
                    style={[
                      styles.timeButtonText,
                      entry.time.length === 0 && styles.placeholder,
                    ]}
                  >
                    {entry.time || 'Choose pickup time'}
                  </Text>
                  <Text style={styles.chevron}>
                    {openDay === day ? '▲' : '▼'}
                  </Text>
                </Pressable>

                {openDay === day && (
                  <View style={styles.dropdown}>
                    <View style={styles.optionColumn}>
                      <Text style={styles.columnHeading}>Hour</Text>
                      {HOURS.map((hour) => (
                        <Pressable
                          key={hour}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: selection.hour === hour,
                          }}
                          onPress={() =>
                            selectTimePart(day, entry.time, { hour })
                          }
                          style={[
                            styles.option,
                            selection.hour === hour && styles.selectedOption,
                          ]}
                        >
                          <Text
                            style={[
                              styles.optionText,
                              selection.hour === hour &&
                                styles.selectedOptionText,
                            ]}
                          >
                            {hour}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <View style={styles.optionColumn}>
                      <Text style={styles.columnHeading}>AM / PM</Text>
                      {PERIODS.map((period) => (
                        <Pressable
                          key={period}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: selection.period === period,
                          }}
                          onPress={() =>
                            selectTimePart(day, entry.time, { period })
                          }
                          style={[
                            styles.option,
                            selection.period === period &&
                              styles.selectedOption,
                          ]}
                        >
                          <Text
                            style={[
                              styles.optionText,
                              selection.period === period &&
                                styles.selectedOptionText,
                            ]}
                          >
                            {period}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                {BIN_CATALOG.filter((bin) => entry.bins.includes(bin.id)).map(
                  (bin) => {
                    const frequency = entry.binFrequencies[bin.id];
                    const weekStart =
                      entry.binFrequencyStartWeeks[bin.id] ?? 'first';
                    const menuOpen =
                      openFrequency?.day === day &&
                      openFrequency.binId === bin.id;

                    return (
                      <View key={bin.id} style={styles.frequencyField}>
                        <Text style={styles.timeLabel}>
                          {bin.label} pickup frequency
                        </Text>
                        <View style={styles.frequencyControlRow}>
                          <Pressable
                            accessibilityLabel={`${PICKUP_DAY_LABELS[day]} ${bin.label} pickup frequency`}
                            accessibilityRole="button"
                            accessibilityState={{ expanded: menuOpen }}
                            onPress={() => {
                              cancelFrequencyClose();
                              setOpenDay(null);
                              setOpenFrequency((current) =>
                                current?.day === day && current.binId === bin.id
                                  ? null
                                  : { day, binId: bin.id },
                              );
                            }}
                            style={[styles.timeButton, styles.frequencyButton]}
                          >
                            <Text
                              style={[
                                styles.timeButtonText,
                                frequency === undefined && styles.placeholder,
                              ]}
                            >
                              {frequency === undefined
                                ? 'Choose pickup frequency'
                                : PICKUP_FREQUENCY_LABELS[frequency]}
                            </Text>
                            <Text style={styles.chevron}>
                              {menuOpen ? '▲' : '▼'}
                            </Text>
                          </Pressable>
                          {frequency === 'every_other_week' && (
                            <Pressable
                              accessibilityLabel={`${bin.label} pickup starts on the ${weekStart} week`}
                              accessibilityHint="Switches the first alternating pickup between the first and second week of the month."
                              accessibilityRole="button"
                              onPress={() =>
                                toggleFrequencyWeekStart(day, bin.id)
                              }
                              style={styles.weekStartButton}
                            >
                              <Text style={styles.weekStartButtonText}>
                                {weekStart === 'first'
                                  ? 'First week'
                                  : 'Second week'}
                              </Text>
                            </Pressable>
                          )}
                        </View>

                        {menuOpen && (
                          <View style={styles.frequencyDropdown}>
                            {PICKUP_FREQUENCIES.map((option) => (
                              <Pressable
                                key={option}
                                accessibilityRole="button"
                                accessibilityState={{
                                  selected: frequency === option,
                                }}
                                onPress={() =>
                                  updateFrequency(day, bin.id, option)
                                }
                                style={[
                                  styles.frequencyOption,
                                  frequency === option && styles.selectedOption,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.optionText,
                                    frequency === option &&
                                      styles.selectedOptionText,
                                  ]}
                                >
                                  {PICKUP_FREQUENCY_LABELS[option]}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        )}
                      </View>
                    );
                  },
                )}
              </View>
            )}
          </View>
        );
      })}

      <View style={styles.dropoffCard}>
        <Text style={styles.title}>Drop-off availability</Text>
        <Text style={styles.description}>
          Choose when neighbors may drop off bags on the day before a scheduled
          pickup. Set times from midnight to midnight in 15-minute steps.
        </Text>
        <View style={styles.dropoffDays}>
          {dropoffDays.map((day) => {
            const daySchedule = dropoffSchedule.find(
              (window) => window.day === day,
            );
            const checked = daySchedule !== undefined;
            const invalidWindow =
              daySchedule !== undefined &&
              !isValidDropoffSchedule([daySchedule]);
            return (
              <View key={day} style={styles.dropoffDayCard}>
                <Pressable
                  accessibilityLabel={`Drop-off availability on ${PICKUP_DAY_LABELS[day]}`}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  onPress={() => toggleDropoffDay(day)}
                  style={[
                    styles.dropoffDay,
                    checked && styles.dropoffDaySelected,
                  ]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      styles.dropoffCheckbox,
                      checked && styles.checkedBox,
                    ]}
                  >
                    {checked && <Text style={styles.checkmark}>✓</Text>}
                  </View>
                  <Text
                    style={[
                      styles.dropoffDayText,
                      checked && styles.dropoffDayTextSelected,
                    ]}
                  >
                    {PICKUP_DAY_LABELS[day]}
                  </Text>
                </Pressable>

                {daySchedule !== undefined && (
                  <>
                    <View style={styles.dropoffTimeField}>
                      <Text style={styles.timeLabel}>
                        Drop-off starts at{' '}
                        {formatDropoffTime(daySchedule.startMinute)}
                      </Text>
                      <Slider
                        accessibilityLabel={`${PICKUP_DAY_LABELS[day]} drop-off start time`}
                        accessibilityValue={{
                          min: 0,
                          max: 1425,
                          now: daySchedule.startMinute,
                        }}
                        maximumTrackTintColor="#315E3C"
                        maximumValue={1425}
                        minimumTrackTintColor="#D6DED3"
                        minimumValue={0}
                        onValueChange={(value) =>
                          updateDropoffTime(
                            day,
                            'startMinute',
                            Math.round(value / 15) * 15,
                          )
                        }
                        step={15}
                        style={styles.dropoffSlider}
                        thumbTintColor="#315E3C"
                        value={daySchedule.startMinute}
                      />
                    </View>

                    <View style={styles.dropoffTimeField}>
                      <Text style={styles.timeLabel}>
                        Drop-off ends at{' '}
                        {formatDropoffTime(daySchedule.endMinute)}
                      </Text>
                      <Slider
                        accessibilityLabel={`${PICKUP_DAY_LABELS[day]} drop-off end time`}
                        accessibilityValue={{
                          min: 15,
                          max: 1440,
                          now: daySchedule.endMinute,
                        }}
                        maximumTrackTintColor="#D6DED3"
                        maximumValue={1440}
                        minimumTrackTintColor="#315E3C"
                        minimumValue={15}
                        onValueChange={(value) =>
                          updateDropoffTime(
                            day,
                            'endMinute',
                            Math.round(value / 15) * 15,
                          )
                        }
                        step={15}
                        style={styles.dropoffSlider}
                        thumbTintColor="#315E3C"
                        value={daySchedule.endMinute}
                      />
                    </View>
                    {invalidWindow && (
                      <Text style={styles.error}>
                        End time must be later than start time.
                      </Text>
                    )}
                  </>
                )}
              </View>
            );
          })}
          {dropoffDays.length === 0 && (
            <Text style={styles.helper}>
              Select a pickup day to set its preceding drop-off day.
            </Text>
          )}
        </View>

        <Text style={styles.dropoffPrivacy}>
          Nearby members can see these days and hours when you are offering bin
          space. Your exact location is not shared.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  heading: {
    gap: 6,
    marginBottom: 4,
  },
  title: {
    color: '#1C2B21',
    fontSize: 19,
    fontWeight: '700',
  },
  description: {
    color: '#536158',
    fontSize: 14,
    lineHeight: 21,
  },
  helper: {
    color: '#69756C',
    fontSize: 12,
    lineHeight: 18,
  },
  dropoffCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E7DD',
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  dropoffDays: {
    gap: 10,
  },
  dropoffDayCard: {
    backgroundColor: '#F6F7F1',
    borderRadius: 12,
    gap: 8,
    padding: 12,
  },
  dropoffDay: {
    alignItems: 'center',
    borderColor: '#D6DED3',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 8,
    alignSelf: 'flex-start',
  },
  dropoffDaySelected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#315E3C',
  },
  dropoffCheckbox: {
    height: 18,
    width: 18,
  },
  dropoffDayText: {
    color: '#536158',
    fontSize: 13,
    fontWeight: '600',
  },
  dropoffDayTextSelected: {
    color: '#315E3C',
  },
  dropoffTimeField: {
    gap: 2,
  },
  dropoffSlider: {
    height: 40,
    width: '100%',
  },
  dropoffPrivacy: {
    color: '#69756C',
    fontSize: 12,
    lineHeight: 18,
  },
  legend: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 6,
  },
  legendItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  legendLabel: {
    color: '#536158',
    fontSize: 12,
    fontWeight: '600',
  },
  binColorSection: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E7DD',
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  colorDescription: {
    color: '#69756C',
    fontSize: 12,
    lineHeight: 17,
  },
  binColorRow: {
    gap: 5,
    paddingVertical: 3,
  },
  binColorHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  binColorLabel: {
    color: '#1C2B21',
    fontSize: 13,
    fontWeight: '600',
  },
  binColorOptions: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 3,
  },
  colorSwatch: {
    borderColor: '#D5DDD3',
    borderRadius: 14,
    borderWidth: 1,
    height: 26,
    width: 26,
  },
  selectedColorSwatch: {
    borderColor: '#1C2B21',
    borderWidth: 3,
  },
  dayCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E7DD',
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  dayHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'space-between',
  },
  dayToggle: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    gap: 6,
    minHeight: 36,
    width: 102,
  },
  binChoices: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 90,
  },
  binChoice: {
    alignItems: 'center',
    borderRadius: 6,
    gap: 2,
    justifyContent: 'center',
    minHeight: 44,
    width: 30,
  },
  disabledChoice: {
    opacity: 0.4,
  },
  binCheckbox: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#AAB6AA',
    borderRadius: 4,
    borderWidth: 1.5,
    height: 18,
    justifyContent: 'center',
    width: 18,
  },
  selectAllButton: {
    alignItems: 'center',
    borderRadius: 6,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 2,
    flexShrink: 0,
    width: 40,
  },
  selectAllText: {
    color: '#315E3C',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  checkbox: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#AAB6AA',
    borderRadius: 5,
    borderWidth: 1.5,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  checkedBox: {
    backgroundColor: '#315E3C',
    borderColor: '#315E3C',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 18,
  },
  dayLabel: {
    color: '#1C2B21',
    fontSize: 13,
    fontWeight: '600',
  },
  timeField: {
    gap: 6,
  },
  frequencyField: {
    gap: 6,
  },
  frequencyControlRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  frequencyButton: {
    flex: 1,
  },
  weekStartButton: {
    alignItems: 'center',
    backgroundColor: '#F6F7F1',
    borderColor: '#C9D3C8',
    borderRadius: 9,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 46,
    minWidth: 100,
    paddingHorizontal: 10,
  },
  weekStartButtonText: {
    color: '#315E3C',
    fontSize: 13,
    fontWeight: '700',
  },
  timeLabel: {
    color: '#536158',
    fontSize: 13,
    fontWeight: '600',
  },
  timeButton: {
    alignItems: 'center',
    borderColor: '#C9D3C8',
    borderRadius: 9,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 46,
    paddingHorizontal: 12,
  },
  timeButtonText: {
    color: '#1C2B21',
    fontSize: 16,
  },
  placeholder: {
    color: '#879187',
  },
  chevron: {
    color: '#536158',
    fontSize: 12,
  },
  dropdown: {
    backgroundColor: '#FFFFFF',
    borderColor: '#C9D3C8',
    borderRadius: 9,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 10,
  },
  frequencyDropdown: {
    backgroundColor: '#FFFFFF',
    borderColor: '#C9D3C8',
    borderRadius: 9,
    borderWidth: 1,
    gap: 4,
    padding: 8,
  },
  frequencyOption: {
    alignItems: 'center',
    borderRadius: 6,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 10,
  },
  optionColumn: {
    flex: 1,
    gap: 4,
  },
  columnHeading: {
    color: '#536158',
    fontSize: 13,
    fontWeight: '700',
    paddingBottom: 4,
    textAlign: 'center',
  },
  option: {
    alignItems: 'center',
    borderRadius: 6,
    justifyContent: 'center',
    minHeight: 30,
    paddingHorizontal: 8,
  },
  selectedOption: {
    backgroundColor: '#315E3C',
  },
  optionText: {
    color: '#1C2B21',
    fontSize: 15,
    fontWeight: '600',
  },
  selectedOptionText: {
    color: '#FFFFFF',
  },
  invalidInput: {
    borderColor: '#9A3328',
  },
  error: {
    color: '#9A3328',
    fontSize: 12,
    lineHeight: 17,
  },
});
