/**
 * SplitMenuList — a master list's entries on one card (Settings' sections).
 * Beside a detail the chosen entry is marked; on a phone each row is a link
 * to its own screen (chevron). It draws no layout: Settings' master/detail is
 * `MasterDetailLayout`'s navigator form (`src/navigation/SettingsStack.tsx`).
 */

import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@sudobility/components-rn';

export interface SplitMenuEntry {
  id: string;
  label: string;
  /** Muted text on the right (the entry's current value). */
  value?: string;
}

/**
 * The master's entries on one card. When split the chosen entry is marked;
 * otherwise each row is a link to its own screen (chevron).
 */
export function SplitMenuList({
  entries,
  selected,
  onSelect,
}: {
  entries: readonly SplitMenuEntry[];
  /** The chosen entry; null when nothing is shown beside the list. */
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <View className='rounded-lg overflow-hidden bg-card'>
      {entries.map((entry, i) => {
        const isSelected = entry.id === selected;
        return (
          <React.Fragment key={entry.id}>
            {i > 0 ? <View className='h-px ml-4 bg-border' /> : null}
            <Pressable
              onPress={() => onSelect(entry.id)}
              accessibilityRole='button'
              accessibilityLabel={entry.label}
              accessibilityState={{ selected: isSelected }}
              testID={`split-entry-${entry.id}`}
              className={
                isSelected
                  ? 'flex-row items-center py-3 px-4 min-h-[48px] bg-primary/10'
                  : 'flex-row items-center py-3 px-4 min-h-[48px]'
              }
            >
              <Text
                size='base'
                weight={isSelected ? 'semibold' : 'normal'}
                className='flex-1'
              >
                {entry.label}
              </Text>
              {entry.value ? (
                <Text size='sm' color='muted' className='ml-2'>
                  {entry.value}
                </Text>
              ) : null}
              <Text size='xl' color='muted' className='ml-2'>
                {'›'}
              </Text>
            </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}
