"use client";

import { Box, Button, Card, Flex, Input, Stack, Text } from "@chakra-ui/react";
import { Search } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { FormField } from "@/components/FormField";
import { readApiError } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

// The public look-ups by name (check a registration, the results): the name box and its button,
// and the error under it (a name problem stays on the box).
export function NameSearch({
  onSearch,
  loading,
  error,
  searchLabel,
}: {
  onSearch: (name: string) => void;
  loading: boolean;
  error: unknown;
  searchLabel: string;
}) {
  const { t, apiError } = useI18n();
  const [name, setName] = useState("");
  const err = error ? apiError(readApiError(error)) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) onSearch(name.trim());
  }

  return (
    <>
      <form onSubmit={submit} noValidate>
        <Stack gap="3">
          <FormField label={t.results.nameLabel} helper={t.results.nameHelp} error={err?.fields?.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Amina Ndayishimiye" />
          </FormField>
          <Button type="submit" colorPalette="brand" size="lg" loading={loading} disabled={!name.trim()}>
            <Search size={18} aria-hidden />
            {searchLabel}
          </Button>
        </Stack>
      </form>
      {err && !err.fields?.name && <ErrorAlert message={err.message} />}
    </>
  );
}

// One person found: name and school on the left, the answer (`aside`) on the right, the colour
// of the answer along the edge.
export function LookupCard({
  tone,
  fullName,
  institution,
  aside,
  children,
}: {
  tone: string;
  fullName: string;
  institution: string;
  aside: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card.Root variant="outline" borderLeftWidth="4px" borderLeftColor={`${tone}.500`}>
      <Card.Body p="4" gap="2">
        <Flex justify="space-between" align="center" gap="3" wrap="wrap">
          <Box minW="0">
            <Text fontWeight="semibold" color="brand.900">
              {fullName}
            </Text>
            <Text fontSize="sm" color="fg.muted">
              {institution}
            </Text>
          </Box>
          {aside}
        </Flex>
        {children}
      </Card.Body>
    </Card.Root>
  );
}
