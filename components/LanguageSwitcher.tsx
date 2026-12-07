"use client";

import { Box, Flex, Menu, Portal, Text } from "@chakra-ui/react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { DropdownCard, dropdownItemStyle, ItemBadge } from "@/components/Dropdown";
import { LANGUAGES, useI18n, type Lang } from "@/lib/i18n";

// The language picker, in the dashboard's top bar and on the public pages.
// A small pill (icon + "FR") opens the app's dropdown card listing each language named in its own
// language, so people find theirs whatever is shown now.
export function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  return (
    <Menu.Root
      positioning={{ placement: "bottom-end", gutter: 10 }}
      onSelect={({ value }) => setLang(value as Lang)}
    >
      <Menu.Trigger asChild>
        <Flex
          as="button"
          aria-label={t.language}
          align="center"
          gap="1.5"
          h="9"
          ps="2.5"
          pe="2"
          rounded="full"
          borderWidth="1px"
          borderColor="blackAlpha.200"
          bg="white"
          color="brand.900"
          fontSize="sm"
          fontWeight="semibold"
          letterSpacing="0.06em"
          cursor="pointer"
          transition="background 0.15s, border-color 0.15s, box-shadow 0.15s"
          _hover={{ bg: "brand.50", borderColor: "brand.200" }}
          _expanded={{ bg: "brand.50", borderColor: "brand.300", boxShadow: "0 0 0 3px rgba(52,67,127,0.12)" }}
          _focusVisible={{ outline: "2px solid", outlineColor: "brand.400", outlineOffset: "2px" }}
        >
          <Box as="span" display="inline-flex" color="gold.600" aria-hidden>
            <Languages size={16} strokeWidth={2} />
          </Box>
          <Text as="span" textTransform="uppercase">
            {lang}
          </Text>
          <Box as="span" display="inline-flex" color="fg.muted" aria-hidden>
            <ChevronDown size={14} />
          </Box>
        </Flex>
      </Menu.Trigger>
      <Portal>
        <Menu.Positioner>
          <DropdownCard title={t.language} icon={<Languages />}>
            {LANGUAGES.map((l) => {
              const current = l.code === lang;
              return (
                <Menu.Item key={l.code} value={l.code} lang={l.code} aria-current={current ? "true" : undefined} {...dropdownItemStyle(current)}>
                  <ItemBadge current={current}>{l.code}</ItemBadge>
                  <Text flex="1" fontWeight={current ? "semibold" : "medium"} color="brand.900">
                    {l.name}
                  </Text>
                  <Box as="span" display="inline-flex" color="brand.600" visibility={current ? "visible" : "hidden"} aria-hidden>
                    <Check size={16} strokeWidth={2.5} />
                  </Box>
                </Menu.Item>
              );
            })}
          </DropdownCard>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  );
}
