import { StyleSheet, Text, View } from 'react-native';

import { MAX_SEARCH_RADIUS_MILES } from '../../lib/profile-options';

const EXAMPLE_HOUSES = [
  { x: -0.78, y: -0.12 },
  { x: -0.56, y: 0.46 },
  { x: -0.28, y: -0.62 },
  { x: -0.12, y: 0.22 },
  { x: 0.12, y: -0.36 },
  { x: 0.34, y: 0.56 },
  { x: 0.48, y: -0.12 },
  { x: 0.68, y: 0.32 },
  { x: 0.82, y: -0.5 },
  { x: 0.06, y: 0.82 },
  { x: -0.82, y: -0.52 },
  { x: 0.7, y: 0.7 },
];

const MAX_RADIUS_DIAMETER_PERCENT = 84;

export function RadiusNeighborhoodMap({
  radiusMiles,
}: {
  radiusMiles: number;
}) {
  const radiusRatio = radiusMiles / MAX_SEARCH_RADIUS_MILES;
  const activeDiameter = MAX_RADIUS_DIAMETER_PERCENT * radiusRatio;
  const activeOffset = (100 - activeDiameter) / 2;

  return (
    <View>
      <View
        accessibilityLabel={`Illustrative neighborhood diagram, selected radius ${radiusMiles.toFixed(2)} miles`}
        style={styles.map}
      >
        <View style={styles.maxRadius} />
        <View
          style={[
            styles.selectedRadius,
            {
              height: `${activeDiameter}%`,
              left: `${activeOffset}%`,
              top: `${activeOffset}%`,
              width: `${activeDiameter}%`,
            },
          ]}
        />
        {EXAMPLE_HOUSES.map((house, index) => {
          const withinSelectedRadius = Math.hypot(house.x, house.y) <= radiusRatio;
          return (
            <View
              key={index}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.houseMarker,
                {
                  left: `${50 + house.x * 40}%`,
                  top: `${50 + house.y * 40}%`,
                },
                !withinSelectedRadius && styles.houseOutsideRadius,
              ]}
            >
              <Text style={styles.houseGlyph}>⌂</Text>
            </View>
          );
        })}
        <View style={styles.locationMarker}>
          <View style={styles.locationDot} />
        </View>
        <View style={styles.locationLabel}>
          <Text style={styles.locationLabelText}>Your saved location</Text>
        </View>
        <View style={styles.radiusLabel}>
          <Text style={styles.radiusLabelText}>
            {radiusMiles.toFixed(2)} mi
          </Text>
        </View>
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={styles.legendLocationDot} />
          <Text style={styles.legendText}>Your location</Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={styles.legendHouseGlyph}>⌂</Text>
          <Text style={styles.legendText}>Example home</Text>
        </View>
      </View>
      <Text style={styles.disclaimer}>
        Illustrative only: example homes are not real nearby participants.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    aspectRatio: 1,
    alignSelf: 'center',
    backgroundColor: '#EAF0E6',
    borderColor: '#D5DFD1',
    borderRadius: 20,
    borderWidth: 1,
    maxWidth: 360,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  maxRadius: {
    borderColor: '#8D9A8B',
    borderRadius: 1000,
    borderStyle: 'dashed',
    borderWidth: 1,
    height: `${MAX_RADIUS_DIAMETER_PERCENT}%`,
    left: `${(100 - MAX_RADIUS_DIAMETER_PERCENT) / 2}%`,
    position: 'absolute',
    top: `${(100 - MAX_RADIUS_DIAMETER_PERCENT) / 2}%`,
    width: `${MAX_RADIUS_DIAMETER_PERCENT}%`,
  },
  selectedRadius: {
    backgroundColor: 'rgba(49, 94, 60, 0.12)',
    borderColor: '#315E3C',
    borderRadius: 1000,
    borderWidth: 2,
    position: 'absolute',
  },
  houseMarker: {
    alignItems: 'center',
    backgroundColor: '#FFFDF8',
    borderColor: '#A77B46',
    borderRadius: 12,
    borderWidth: 1,
    height: 24,
    justifyContent: 'center',
    marginLeft: -12,
    marginTop: -12,
    position: 'absolute',
    width: 24,
  },
  houseOutsideRadius: {
    opacity: 0.35,
  },
  houseGlyph: {
    color: '#7A562C',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 21,
  },
  locationMarker: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#315E3C',
    borderRadius: 15,
    borderWidth: 2,
    height: 30,
    justifyContent: 'center',
    left: '50%',
    marginLeft: -15,
    marginTop: -15,
    position: 'absolute',
    top: '50%',
    width: 30,
  },
  locationDot: {
    backgroundColor: '#315E3C',
    borderRadius: 6,
    height: 12,
    width: 12,
  },
  locationLabel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    left: '50%',
    marginLeft: -55,
    paddingHorizontal: 7,
    paddingVertical: 4,
    position: 'absolute',
    top: '53%',
  },
  locationLabelText: {
    color: '#315E3C',
    fontSize: 10,
    fontWeight: '700',
  },
  radiusLabel: {
    backgroundColor: '#315E3C',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    position: 'absolute',
    right: '8%',
    top: '8%',
  },
  radiusLabelText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    justifyContent: 'center',
    paddingTop: 12,
  },
  legendItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  legendLocationDot: {
    backgroundColor: '#315E3C',
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  legendHouseGlyph: {
    color: '#7A562C',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 20,
  },
  legendText: {
    color: '#536158',
    fontSize: 12,
  },
  disclaimer: {
    color: '#69756C',
    fontSize: 12,
    lineHeight: 18,
    paddingTop: 8,
    textAlign: 'center',
  },
});
