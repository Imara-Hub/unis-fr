"use client";

import { useLazyQuery } from "@apollo/client/react";
import { Badge, Box, Stack, Text } from "@chakra-ui/react";
import { AuthCard } from "@/components/AuthCard";
import { CompetitionBand } from "@/components/brand/CompetitionTitle";
import { LookupCard, NameSearch } from "@/components/NameLookup";
import { RESULT_LOOKUP, type PublicResult } from "@/lib/graphql/participants";
import { useI18n } from "@/lib/i18n";

const banner = <CompetitionBand />;

// Public: a participant (or their parent / school) types the name to see if they passed.
export default function ResultsPage() {
  const { t } = useI18n();
  const tr = t.results;
  const [lookup, { data, loading, error, called }] = useLazyQuery(RESULT_LOOKUP, { fetchPolicy: "network-only" });
  const result = data?.resultLookup;

  return (
    <AuthCard top={banner} eyebrow={tr.eyebrow} title={tr.title} subtitle={tr.subtitle}>
      <Stack gap="5">
        <NameSearch onSearch={(name) => void lookup({ variables: { name } })} loading={loading} error={error} searchLabel={tr.search} />

        {called && !loading && result && (
          <Box animation="fade-in 0.3s ease-out">
            {!result.published ? (
              <Text color="fg.muted" textAlign="center">
                {tr.notPublished}
              </Text>
            ) : result.matches.length === 0 ? (
              <Text color="fg.muted" textAlign="center">
                {tr.noMatch}
              </Text>
            ) : (
              <Stack gap="3">
                {result.matches.map((m, i) => (
                  <ResultCard key={i} result={m} />
                ))}
              </Stack>
            )}
          </Box>
        )}
      </Stack>
    </AuthCard>
  );
}

function ResultCard({ result: r }: { result: PublicResult }) {
  const tr = useI18n().t.results;
  const tone = r.status === "PASSED" ? "green" : r.status === "FAILED" ? "red" : "gray";
  return (
    <LookupCard
      tone={tone}
      fullName={r.fullName}
      institution={r.institution}
      aside={
          <Stack gap="1" align="flex-end">
            <Badge colorPalette={tone} size="lg">
              {r.status === "PASSED" ? tr.passed : r.status === "FAILED" ? tr.failed : tr.pending}
            </Badge>
            {r.finalist && (
              <Badge bg="gold.400" color="brand.900" size="lg">
                {tr.finalist}
              </Badge>
            )}
            {r.score !== null && (
              <Text fontSize="sm" color="fg.muted">
                {tr.score(r.score)}
              </Text>
            )}
          </Stack>
      }
    />
  );
}
