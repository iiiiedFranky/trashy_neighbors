import { StyleSheet, View } from 'react-native';

import type { BinDefinition, BinId } from '../../lib/profile-options';

const BIN_COLORS: Record<BinId, string> = {
  trash: '#59645B',
  yard_waste: '#48704E',
  recycling: '#477DA2',
};

export function BinIllustration({
  bin,
  compact = false,
  tiny = false,
}: {
  bin: BinDefinition;
  compact?: boolean;
  tiny?: boolean;
}) {
  const color = BIN_COLORS[bin.id];

  return (
    <View
      accessible={!compact && !tiny}
      accessibilityLabel={`${bin.label} bin`}
      accessibilityRole="image"
      style={[
        styles.illustration,
        compact && styles.compactIllustration,
        tiny && styles.tinyIllustration,
      ]}
    >
      <View
        style={[
          styles.lid,
          compact && styles.compactLid,
          tiny && styles.tinyLid,
          { backgroundColor: color },
        ]}
      />
      <View
        style={[
          styles.body,
          compact && styles.compactBody,
          tiny && styles.tinyBody,
          { backgroundColor: color },
        ]}
      >
        <View
          style={[
            styles.rib,
            compact && styles.compactRib,
            tiny && styles.tinyRib,
          ]}
        />
        <View
          style={[
            styles.rib,
            compact && styles.compactRib,
            tiny && styles.tinyRib,
          ]}
        />
        <View
          style={[
            styles.rib,
            compact && styles.compactRib,
            tiny && styles.tinyRib,
          ]}
        />
      </View>
      <View
        style={[
          styles.wheels,
          compact && styles.compactWheels,
          tiny && styles.tinyWheels,
        ]}
      >
        <View
          style={[
            styles.wheel,
            compact && styles.compactWheel,
            tiny && styles.tinyWheel,
          ]}
        />
        <View
          style={[
            styles.wheel,
            compact && styles.compactWheel,
            tiny && styles.tinyWheel,
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  illustration: {
    alignItems: 'center',
    height: 72,
    justifyContent: 'flex-start',
    width: 58,
  },
  compactIllustration: {
    height: 36,
    width: 30,
  },
  tinyIllustration: {
    height: 16,
    width: 10,
  },
  lid: {
    borderRadius: 4,
    height: 7,
    width: 48,
  },
  compactLid: {
    borderRadius: 3,
    height: 4,
    width: 25,
  },
  tinyLid: {
    borderRadius: 2,
    height: 2,
    width: 9,
  },
  body: {
    alignItems: 'center',
    borderRadius: 4,
    flexDirection: 'row',
    gap: 5,
    height: 48,
    justifyContent: 'center',
    marginTop: 3,
    width: 40,
  },
  compactBody: {
    borderRadius: 3,
    gap: 3,
    height: 24,
    marginTop: 2,
    width: 22,
  },
  tinyBody: {
    borderRadius: 2,
    gap: 1,
    height: 10,
    marginTop: 1,
    width: 7,
  },
  rib: {
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderRadius: 2,
    height: 32,
    width: 3,
  },
  compactRib: {
    borderRadius: 1,
    height: 16,
    width: 2,
  },
  tinyRib: {
    borderRadius: 1,
    height: 7,
    width: 1,
  },
  wheels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    width: 40,
  },
  compactWheels: {
    paddingHorizontal: 6,
    width: 22,
  },
  tinyWheels: {
    paddingHorizontal: 2,
    width: 7,
  },
  wheel: {
    backgroundColor: '#26332A',
    borderRadius: 4,
    height: 8,
    width: 6,
  },
  compactWheel: {
    borderRadius: 3,
    height: 5,
    width: 4,
  },
  tinyWheel: {
    borderRadius: 2,
    height: 2,
    width: 1.5,
  },
});
