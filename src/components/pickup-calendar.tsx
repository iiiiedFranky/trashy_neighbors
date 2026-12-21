import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BinIllustration } from '@/components/bin-illustration';
import {
  BIN_CATALOG,
  PICKUP_DAYS,
  type BinColors,
  type BinId,
  type PickupScheduleEntry,
} from '../../lib/profile-options';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type PickupCalendarProps = {
  binColors: BinColors;
  schedule: PickupScheduleEntry[];
};

function getPickupBins(date: Date, schedule: PickupScheduleEntry[]): BinId[] {
  const weekdayIndex = (date.getDay() + 6) % 7;
  const weekday = PICKUP_DAYS[weekdayIndex];
  const entry = schedule.find((item) => item.day === weekday);
  if (!entry) {
    return [];
  }

  const weekdayOccurrence = Math.floor((date.getDate() - 1) / 7) + 1;
  return BIN_CATALOG.filter((bin) => {
    if (!entry.bins.includes(bin.id)) {
      return false;
    }

    const frequency = entry.binFrequencies[bin.id] ?? 'every_week';
    if (frequency === 'every_other_week') {
      const weekStart = entry.binFrequencyStartWeeks[bin.id] ?? 'first';
      return weekStart === 'first'
        ? weekdayOccurrence % 2 === 1
        : weekdayOccurrence % 2 === 0;
    }
    if (frequency === 'once_a_month') {
      return weekdayOccurrence === 1;
    }
    return true;
  }).map((bin) => bin.id);
}

export function PickupCalendar({ binColors, schedule }: PickupCalendarProps) {
  const [displayMonth, setDisplayMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const year = displayMonth.getFullYear();
  const monthIndex = displayMonth.getMonth();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const weekCount = Math.ceil((firstWeekday + daysInMonth) / 7);
  const weeks = Array.from({ length: weekCount }, (_, weekIndex) =>
    Array.from({ length: 7 }, (_, weekdayIndex) => {
      const dayNumber = weekIndex * 7 + weekdayIndex - firstWeekday + 1;
      return dayNumber >= 1 && dayNumber <= daysInMonth ? dayNumber : null;
    }),
  );
  const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(displayMonth);

  function changeMonth(offset: number) {
    setDisplayMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + offset, 1),
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Monthly pickup calendar</Text>
        <View style={styles.monthControls}>
          <Pressable
            accessibilityLabel="Previous month"
            accessibilityRole="button"
            onPress={() => changeMonth(-1)}
            style={styles.monthButton}
          >
            <Text style={styles.monthButtonText}>‹</Text>
          </Pressable>
          <Text style={styles.monthLabel}>{monthLabel}</Text>
          <Pressable
            accessibilityLabel="Next month"
            accessibilityRole="button"
            onPress={() => changeMonth(1)}
            style={styles.monthButton}
          >
            <Text style={styles.monthButtonText}>›</Text>
          </Pressable>
        </View>
      </View>

      <Text style={styles.description}>
        Bin images mark dates from your saved pickup preferences.
      </Text>

      <View style={styles.weekdayRow}>
        {WEEKDAY_HEADERS.map((weekday) => (
          <Text key={weekday} style={styles.weekdayLabel}>
            {weekday}
          </Text>
        ))}
      </View>

      <View style={styles.calendarGrid}>
        {weeks.map((week, weekIndex) => (
          <View key={weekIndex} style={styles.weekRow}>
            {week.map((dayNumber, weekdayIndex) => {
              if (dayNumber === null) {
                return <View key={weekdayIndex} style={styles.emptyDay} />;
              }

              const date = new Date(year, monthIndex, dayNumber);
              const pickupBins = getPickupBins(date, schedule);
              const pickupLabels = BIN_CATALOG.filter((bin) =>
                pickupBins.includes(bin.id),
              ).map((bin) => bin.label);

              return (
                <View
                  key={weekdayIndex}
                  accessible
                  accessibilityLabel={`${monthLabel} ${dayNumber}: ${
                    pickupLabels.length > 0
                      ? `${pickupLabels.join(', ')} pickup`
                      : 'no pickups'
                  }`}
                  style={styles.dayCell}
                >
                  <Text style={styles.dayNumber}>{dayNumber}</Text>
                  <View style={styles.binIcons}>
                    {pickupBins.map((binId) => {
                      const bin = BIN_CATALOG.find((item) => item.id === binId);
                      return bin ? (
                        <BinIllustration
                          key={binId}
                          bin={bin}
                          color={binColors[binId]}
                          tiny
                        />
                      ) : null;
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        {BIN_CATALOG.map((bin) => (
          <View key={bin.id} style={styles.legendItem}>
            <BinIllustration bin={bin} color={binColors[bin.id]} tiny />
            <Text style={styles.legendText}>{bin.label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.helper}>
        Every other week starts on the selected first or second weekday
        occurrence; monthly pickups use the 1st occurrence.
      </Text>
      {schedule.length === 0 && (
        <Text style={styles.emptyMessage}>
          No pickup preferences are set yet.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E7DD',
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
    padding: 18,
  },
  header: {
    gap: 8,
  },
  title: {
    color: '#1C2B21',
    fontSize: 19,
    fontWeight: '700',
  },
  monthControls: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  monthButton: {
    alignItems: 'center',
    backgroundColor: '#F6F7F1',
    borderColor: '#E1E7DD',
    borderRadius: 8,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 40,
  },
  monthButtonText: {
    color: '#315E3C',
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 26,
  },
  monthLabel: {
    color: '#1C2B21',
    fontSize: 16,
    fontWeight: '700',
  },
  description: {
    color: '#536158',
    fontSize: 13,
    lineHeight: 19,
  },
  weekdayRow: {
    flexDirection: 'row',
    gap: 3,
  },
  weekdayLabel: {
    color: '#536158',
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  calendarGrid: {
    gap: 3,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 3,
  },
  dayCell: {
    alignItems: 'center',
    backgroundColor: '#F6F7F1',
    borderRadius: 7,
    flex: 1,
    gap: 2,
    minHeight: 45,
    paddingTop: 4,
  },
  emptyDay: {
    flex: 1,
  },
  dayNumber: {
    color: '#1C2B21',
    fontSize: 11,
    fontWeight: '600',
  },
  binIcons: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    minHeight: 16,
  },
  legend: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
  },
  legendItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  legendText: {
    color: '#536158',
    fontSize: 11,
  },
  helper: {
    color: '#69756C',
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  emptyMessage: {
    color: '#69756C',
    fontSize: 13,
    textAlign: 'center',
  },
});
