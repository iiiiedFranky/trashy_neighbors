import { Pressable, StyleSheet, Text, View } from 'react-native';

import type {
  BinCatalogItem,
  BinDefinition,
  BinRuleSelection,
} from '../../lib/profile-options';

type BinSettingsProps = {
  bin: BinDefinition;
  enabled: boolean;
  selection: BinRuleSelection;
  onToggleEnabled: () => void;
  onSelectionChange: (selection: BinRuleSelection) => void;
};

export function BinSettings({
  bin,
  enabled,
  selection,
  onToggleEnabled,
  onSelectionChange,
}: BinSettingsProps) {
  function updateSelectedItems(
    key: keyof BinRuleSelection,
    itemIds: string[],
  ) {
    onSelectionChange({ ...selection, [key]: itemIds });
  }

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: enabled }}
        onPress={onToggleEnabled}
        style={styles.binToggle}
      >
        <Checkbox checked={enabled} />
        <Text style={styles.binTitle}>{bin.label}</Text>
      </Pressable>

      {enabled && (
        <View style={styles.rules}>
          <ItemChecklist
            title="Accepted items"
            items={bin.acceptedItems}
            selected={selection.accepted}
            onChange={(ids) => updateSelectedItems('accepted', ids)}
          />
          <ItemChecklist
            title="Not accepted"
            items={bin.prohibitedItems}
            selected={selection.prohibited}
            onChange={(ids) => updateSelectedItems('prohibited', ids)}
          />
        </View>
      )}
    </View>
  );
}

function ItemChecklist({
  title,
  items,
  selected,
  onChange,
}: {
  title: string;
  items: readonly BinCatalogItem[];
  selected: string[];
  onChange: (itemIds: string[]) => void;
}) {
  const allSelected = items.every((item) => selected.includes(item.id));

  function toggleItem(itemId: string) {
    onChange(
      selected.includes(itemId)
        ? selected.filter((id) => id !== itemId)
        : [...selected, itemId],
    );
  }

  return (
    <View style={styles.checklist}>
      <View style={styles.checklistHeader}>
        <Text style={styles.checklistTitle}>{title}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            onChange(allSelected ? [] : items.map((item) => item.id))
          }
          style={styles.selectAllButton}
        >
          <Text style={styles.selectAllText}>
            {allSelected ? 'Clear all' : 'Select all'}
          </Text>
        </Pressable>
      </View>

      {items.map((item) => {
        const checked = selected.includes(item.id);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="checkbox"
            accessibilityLabel={item.label}
            accessibilityState={{ checked }}
            onPress={() => toggleItem(item.id)}
            style={styles.itemRow}
          >
            <Checkbox checked={checked} />
            <Text style={styles.itemLabel}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Checkbox({ checked }: { checked: boolean }) {
  return (
    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
      {checked && <Text style={styles.checkmark}>✓</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E7DD',
    borderRadius: 16,
    borderWidth: 1,
    gap: 16,
    padding: 16,
  },
  binToggle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 40,
  },
  binTitle: {
    color: '#1C2B21',
    fontSize: 18,
    fontWeight: '700',
  },
  rules: {
    gap: 20,
  },
  checklist: {
    gap: 8,
  },
  checklistHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  checklistTitle: {
    color: '#315E3C',
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  selectAllButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  selectAllText: {
    color: '#315E3C',
    fontSize: 13,
    fontWeight: '700',
  },
  itemRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    minHeight: 40,
    paddingVertical: 4,
  },
  itemLabel: {
    color: '#536158',
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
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
  checkboxChecked: {
    backgroundColor: '#315E3C',
    borderColor: '#315E3C',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 18,
  },
});
