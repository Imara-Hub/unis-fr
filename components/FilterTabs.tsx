"use client";

import { Box, Flex, Text } from "@chakra-ui/react";

export interface FilterTab<T> {
  value: T;
  label: string;
  /** The coloured dot before the label. */
  dot: string;
  /** How many are in it; null while the numbers load ("·"). */
  count: number | null;
}

// A row of tabs over a list (Participants: by result, Registrations: by review), each with a
// coloured dot and how many it holds. The chosen one is underlined in gold.
export function FilterTabs<T>({
  label,
  tabs,
  value,
  onChange,
}: {
  /** What the tabs filter by, for screen readers. */
  label: string;
  tabs: FilterTab<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <Flex gap="1" overflowX="auto" role="tablist" aria-label={label} px={{ base: "2", md: "4" }} borderBottomWidth="1px">
      {tabs.map((t) => {
        const active = value === t.value;
        return (
          <Flex
            as="button"
            key={t.label}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            align="center"
            gap="2"
            px="3"
            pt="3.5"
            pb="3"
            mb="-1px"
            fontSize="sm"
            whiteSpace="nowrap"
            fontWeight={active ? "semibold" : "medium"}
            color={active ? "brand.900" : "fg.muted"}
            borderBottomWidth="2px"
            borderBottomColor={active ? "gold.400" : "transparent"}
            cursor="pointer"
            transition="color 0.15s, border-color 0.15s"
            _hover={{ color: "brand.900" }}
            _focusVisible={{ outline: "2px solid", outlineColor: "brand.500", outlineOffset: "-2px" }}
          >
            <Box w="2" h="2" rounded="full" bg={t.dot} flexShrink={0} />
            {t.label}
            <Text
              as="span"
              fontSize="xs"
              px="1.5"
              rounded="full"
              minW="6"
              textAlign="center"
              bg={active ? "brand.900" : "bg.muted"}
              color={active ? "white" : "fg.muted"}
            >
              {t.count ?? "·"}
            </Text>
          </Flex>
        );
      })}
    </Flex>
  );
}
